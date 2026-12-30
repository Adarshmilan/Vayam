"""Explicit consent for each item, subject and list of recipients."""

from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .ai import AIError
from .auth import DB, User, household
from .models import ConsentLog, Item, Nudge, Profile, Recipient, now
from .scheduler import schedule_item
from .schemas import Draft, ItemFields, Share
from .usage import take_slot

router = APIRouter(prefix="/items", tags=["Consent"])


def lookup(db: Session, me: Profile, item_id: str) -> Item:
    item = db.scalar(select(Item).where(Item.id == item_id).with_for_update())
    if not item or not (
        item.owner_id == me.id
        or (
            item.family_id == me.family_id
            and item.subject_id == me.id
            and item.status in ("pending", "shared")
        )
    ):
        raise HTTPException(404, "Item not found")
    return item


def audit(db: Session, item: Item, me: Profile, action: str) -> None:
    targets = list(db.scalars(select(Recipient.user_id).where(Recipient.item_id == item.id)))
    db.add(ConsentLog(item_id=item.id, actor_id=me.id, recipient_ids=targets, action=action))


def withdraw(db: Session, item: Item) -> None:
    db.execute(delete(Nudge).where(Nudge.item_id == item.id))
    db.execute(delete(Recipient).where(Recipient.item_id == item.id))


async def publish(db: Session, item: Item, request: Request) -> None:
    ai = request.app.state.ai
    if item.kind == "event" and (not item.event_time or item.event_time <= now()):
        raise HTTPException(422, "Choose a future event date and time")
    item.status = "shared"
    recipients = db.scalars(
        select(Profile)
        .join(Recipient, Recipient.user_id == Profile.id)
        .where(Recipient.item_id == item.id, Profile.family_id == item.family_id)
    )
    # Only the explicitly approved summary ever crosses the translation boundary.
    source = db.get(Profile, item.owner_id).language
    translations = {source: None}
    for recipient in recipients:
        target = recipient.language
        if target not in translations:
            try:
                # Sharing still works in the original language when the author's budget runs out.
                allowed = not ai.enabled or take_slot(request, "media", item.owner_id)
                translations[target] = await ai.translate(item.summary, target) if allowed else None
            except AIError:
                # Preserve the original rather than guessing at a translation.
                translations[target] = None
        schedule_item(db, item, recipient, translations[target])


@router.post("")
def draft(body: Draft, me: User, db: DB):
    if body.subject_id not in {user.id for user in household(db, me)}:
        raise HTTPException(422, "Choose someone in your family")
    item = Item(owner_id=me.id, family_id=me.family_id, **body.model_dump())
    if body.kind == "memory":
        item.event_time = None
    db.add(item)
    db.flush()
    return {"id": item.id}


@router.post("/{item_id}/share")
async def share(item_id: str, body: Share, me: User, db: DB, request: Request):
    item = lookup(db, me, item_id)
    if item.owner_id != me.id:
        raise HTTPException(403, "Only the author can request sharing")
    if item.status not in {"draft", "private", "revoked"}:
        raise HTTPException(409, "Withdraw the previous request before changing it")
    users = {user.id for user in household(db, me)}
    audience = set(body.recipient_ids)
    if not me.family_id or body.subject_id not in users or not audience <= users - {me.id}:
        raise HTTPException(422, "Choose family members other than yourself as recipients")
    if item.kind == "event" and (not body.event_time or body.event_time <= now()):
        raise HTTPException(422, "Choose a future event date and time")

    item.family_id = me.family_id
    item.subject_id = body.subject_id
    item.event_time = body.event_time if item.kind == "event" else None
    item.summary = body.summary
    item.status = "pending"
    db.add_all(Recipient(item_id=item.id, user_id=user_id) for user_id in audience)
    audit(db, item, me, "share")
    if me.id == item.subject_id:
        await publish(db, item, request)
    return {"status": item.status}


@router.post("/{item_id}/private")
def keep_private(item_id: str, me: User, db: DB, body: ItemFields | None = None):
    item = lookup(db, me, item_id)
    if item.owner_id != me.id:
        raise HTTPException(403, "Only the author can keep a draft private")
    if item.status in {"shared", "pending"}:
        raise HTTPException(409, "Withdraw the previous request before editing")
    if body:
        if body.subject_id not in {user.id for user in household(db, me)}:
            raise HTTPException(422, "Choose someone in your family")
        item.subject_id = body.subject_id
        item.summary = body.summary
        item.event_time = body.event_time if item.kind == "event" else None
    item.status = "private"
    audit(db, item, me, "private")
    return {"status": item.status}


@router.post("/{item_id}/{action}")
async def consent(
    item_id: str,
    action: Literal["revoke", "approve", "decline"],
    me: User,
    db: DB,
    request: Request,
):
    item = lookup(db, me, item_id)
    if action in {"approve", "decline"} and (item.subject_id != me.id or item.status != "pending"):
        raise HTTPException(403, "Only the person concerned can review a pending request")
    if action == "revoke" and item.status not in {"pending", "shared"}:
        raise HTTPException(409, "This item is already private")

    audit(db, item, me, action)
    if action == "approve":
        await publish(db, item, request)
    else:
        withdraw(db, item)
        item.status = "revoked" if action == "revoke" else "private"
    return {"status": item.status}


@router.delete("/{item_id}", status_code=204)
def delete_item(item_id: str, me: User, db: DB):
    item = lookup(db, me, item_id)
    if item.owner_id != me.id:
        raise HTTPException(403, "Only the author can delete this item")
    audit(db, item, me, "delete")
    db.delete(item)
