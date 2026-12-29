"""Private conversations, voice and reminders."""

from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Request, Response, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .auth import DB, User, household
from .models import Item, Message, Nudge, Reminder, now
from .scheduler import schedule_reminder
from .schemas import Chat, ReminderCreate, ReminderUpdate, Speech

router = APIRouter(tags=["Personal assistant"])


def save_reminder(db: Session, me_id: str, body: ReminderCreate) -> Reminder:
    reminder = Reminder(user_id=me_id, **body.model_dump())
    db.add(reminder)
    db.flush()
    schedule_reminder(db, reminder)
    return reminder


@router.post("/chat")
async def chat(body: Chat, me: User, db: DB, request: Request):
    recent = db.scalars(
        select(Message).where(Message.user_id == me.id).order_by(Message.created_at.desc()).limit(8)
    ).all()
    people = {p.id: p.name for p in household(db, me) if p.id != me.id}
    result = await request.app.state.ai.chat(
        body.text,
        me.language,
        now=now().astimezone(ZoneInfo(me.timezone)),
        history=[{"role": m.role, "content": m.text} for m in reversed(recent)],
        elder=me.elder,
        members=people,
    )
    for role, text in (("user", body.text), ("assistant", result.reply)):
        db.add(Message(user_id=me.id, role=role, text=text, created_at=now()))
    item_id = None
    candidate = result.candidate
    if candidate:
        if candidate.kind == "reminder":
            save_reminder(
                db, me.id, ReminderCreate(text=candidate.summary, due_at=candidate.event_time)
            )
        elif candidate.subject_id is None or candidate.subject_id in people:
            item = Item(
                owner_id=me.id,
                family_id=me.family_id,
                subject_id=candidate.subject_id or me.id,
                kind=candidate.kind,
                summary=candidate.summary,
                event_time=candidate.event_time,
            )
            db.add(item)
            db.flush()
            item_id = item.id
    return {"reply": result.reply, "item_id": item_id}


@router.delete("/messages", status_code=204)
def clear_chat(me: User, db: DB):
    db.execute(delete(Message).where(Message.user_id == me.id))


@router.post("/transcribe")
async def transcribe(file: UploadFile, me: User, request: Request):
    limit = 8 * 1024 * 1024
    audio = await file.read(limit + 1)
    await file.close()
    if len(audio) > limit:
        raise HTTPException(413, "Please use a shorter recording")
    text = await request.app.state.ai.transcribe(audio, file.content_type or "", me.language)
    return {"text": text}


@router.post("/speak")
async def speak(body: Speech, me: User, request: Request):
    audio = await request.app.state.ai.speak(body.text, me.language)
    return Response(content=audio, media_type="audio/wav")


@router.post("/reminders")
def create_reminder(body: ReminderCreate, me: User, db: DB):
    return {"id": save_reminder(db, me.id, body).id}


def own_reminder(db: Session, user_id: str, reminder_id: str):
    reminder = db.get(Reminder, reminder_id)
    if not reminder or reminder.user_id != user_id:
        raise HTTPException(404, "Reminder not found")
    return reminder


@router.patch("/reminders/{reminder_id}", status_code=204)
def mark_done(reminder_id: str, body: ReminderUpdate, me: User, db: DB):
    reminder = own_reminder(db, me.id, reminder_id)
    if reminder.done != body.done:
        reminder.done = body.done
        db.execute(delete(Nudge).where(Nudge.reminder_id == reminder.id))
        schedule_reminder(db, reminder)


@router.delete("/reminders/{reminder_id}", status_code=204)
def delete_reminder(reminder_id: str, me: User, db: DB):
    db.delete(own_reminder(db, me.id, reminder_id))
