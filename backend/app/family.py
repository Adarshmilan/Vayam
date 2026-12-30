"""Identity, invitations and the authenticated app snapshot."""

import secrets
from datetime import timedelta
from hashlib import sha256

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from .auth import DB, User, household
from .models import Family, Invite, Item, Message, Nudge, Profile, Recipient, Reminder, now
from .scheduler import deliver, render
from .schemas import (
    FamilyCreate,
    ItemView,
    Join,
    Me,
    Member,
    MessageView,
    ProfileUpdate,
    PublicConfig,
    ReminderView,
    StateView,
)

router = APIRouter(tags=["Family"])


@router.get("/config", response_model=PublicConfig)
def config(request: Request, db: DB):
    demo = request.app.state.settings.demo_mode
    profiles = (
        db.scalars(select(Profile).where(Profile.demo).order_by(Profile.created_at)) if demo else []
    )
    return {
        "demo": demo,
        "sarvam": request.app.state.ai.enabled,
        "voice_agent": request.app.state.settings.voice_enabled,
        "guest_media": request.app.state.ai.enabled
        and request.app.state.settings.guest_media_per_hour > 0,
        "guest_voice": request.app.state.settings.voice_enabled
        and request.app.state.settings.guest_calls_per_hour > 0,
        "profiles": [Member.model_validate(p) for p in profiles],
    }


@router.get("/state", response_model=StateView)
def state(me: User, db: DB):
    clock = now()
    deliver(db, me, clock)
    family = db.get(Family, me.family_id) if me.family_id else None
    members = {p.id: p for p in household(db, me)}
    messages = db.scalars(
        select(Message)
        .where(Message.user_id == me.id)
        .order_by(Message.created_at.desc())
        .limit(100)
    ).all()
    reminders = {
        r.id: r
        for r in db.scalars(
            select(Reminder).where(Reminder.user_id == me.id).order_by(Reminder.created_at.desc())
        )
    }

    # Read-time checks are independent of the scheduler. A job alone never grants access.
    visible = Item.owner_id == me.id
    if family:
        granted = select(Recipient.item_id).where(Recipient.user_id == me.id)
        concerned = (Item.subject_id == me.id) & Item.status.in_(["pending", "shared"])
        received = (Item.status == "shared") & Item.id.in_(granted)
        visible |= (Item.family_id == me.family_id) & (concerned | received)
    items = {
        item.id: item
        for item in db.scalars(select(Item).where(visible).order_by(Item.created_at.desc()))
    }
    views = {pk: ItemView.model_validate(item) for pk, item in items.items()}
    # Only the author and subject can inspect the complete recipient list.
    reviewed = [x.id for x in items.values() if me.id in (x.owner_id, x.subject_id)]
    for grant in db.scalars(select(Recipient).where(Recipient.item_id.in_(reviewed))):
        views[grant.item_id].recipient_ids.append(grant.user_id)

    jobs = db.scalars(
        select(Nudge)
        .where(
            Nudge.user_id == me.id,
            Nudge.delivered_at.is_not(None),
            ~Nudge.dismissed,
            (Nudge.expires_at.is_(None) | (Nudge.expires_at > clock)),
        )
        .order_by(Nudge.delivered_at.desc())
    )
    inbox = []
    for job in jobs:
        item = items.get(job.item_id)
        if job.item_id and (
            not item
            or item.status != "shared"
            or job.person_id not in members
            or job.person_id in me.muted_ids
        ):
            continue
        if job.reminder_id and job.reminder_id not in reminders:
            continue
        if job.kind == "checkin" and not me.checkins:
            continue
        inbox.append(
            render(job, me, members.get(job.person_id), item, reminders.get(job.reminder_id))
        )
    return {
        "me": Me.model_validate(me),
        "family": {"id": family.id, "name": family.name} if family else None,
        "members": [Member.model_validate(p) for p in members.values()],
        "messages": [MessageView.model_validate(m) for m in reversed(messages)],
        "items": list(views.values()),
        "inbox": inbox,
        "reminders": [ReminderView.model_validate(r) for r in reminders.values()],
    }


@router.patch("/me", status_code=204)
def update_me(body: ProfileUpdate, me: User, db: DB):
    if body.muted_ids is not None and not set(body.muted_ids) <= {
        p.id for p in household(db, me)
    } - {me.id}:
        raise HTTPException(422, "Choose another family member to mute")
    if body.checkins is False or (body.checkin_time and body.checkin_time != me.checkin_time):
        db.execute(delete(Nudge).where(Nudge.user_id == me.id, Nudge.kind == "checkin"))
    for key, value in body.model_dump(exclude_unset=True).items():
        setattr(me, key, value)


def require_unattached(me: Profile):
    if me.family_id is not None:
        raise HTTPException(409, "You already belong to a family")


def attach(db: Session, me: Profile, family_id: str, relation: str) -> None:
    # A concurrent create or join must not silently replace an established membership.
    result = db.execute(
        update(Profile)
        .where(Profile.id == me.id, Profile.family_id.is_(None))
        .values(family_id=family_id, relation=relation)
    )
    if not result.rowcount:
        raise HTTPException(409, "Already in a family")


@router.post("/families")
def create_family(body: FamilyCreate, me: User, db: DB):
    require_unattached(me)
    family = Family(name=body.name)
    db.add(family)
    db.flush()
    attach(db, me, family.id, body.relation)
    return {"id": family.id}


@router.post("/invites")
def invite(me: User, db: DB):
    if me.family_id is None:
        raise HTTPException(422, "Join or create a family first")
    code = secrets.token_hex(6).upper()
    db.add(
        Invite(
            digest=sha256(code.encode()).hexdigest(),
            family_id=me.family_id,
            expires_at=now() + timedelta(days=2),
        )
    )
    return {"code": code}


@router.post("/join", status_code=204)
def join(body: Join, me: User, db: DB):
    require_unattached(me)
    # Atomic delete guards against two people claiming a single-use invitation.
    family_id = db.scalar(
        delete(Invite)
        .where(
            Invite.digest == sha256(body.code.upper().encode()).hexdigest(),
            Invite.expires_at > now(),
        )
        .returning(Invite.family_id)
    )
    if not family_id:
        raise HTTPException(404, "Invite code expired or invalid")
    attach(db, me, family_id, body.relation)
