"""Private conversations, voice and reminders."""

from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Request, Response, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .auth import DB, User, household
from .guest_limits import reserve
from .languages import Language
from .models import Item, Message, Nudge, Reminder, now
from .scheduler import schedule_reminder
from .schemas import (
    Chat,
    GuestChat,
    GuestSpeech,
    GuestTranslation,
    ReminderCreate,
    ReminderUpdate,
    Speech,
)
from .seed import FAMILY

router = APIRouter(tags=["Personal assistant"])


def save_reminder(db: Session, me_id: str, body: ReminderCreate) -> Reminder:
    reminder = Reminder(user_id=me_id, **body.model_dump())
    db.add(reminder)
    db.flush()
    schedule_reminder(db, reminder)
    return reminder


@router.post("/demo/chat")
async def guest_chat(body: GuestChat, request: Request):
    """Answer one guest turn without access to signed-in profiles or database writes."""
    state = request.app.state
    reserve(request, "chat", state.settings.guest_chat_per_hour if state.ai.enabled else 0)
    return await state.ai.chat(
        body.text,
        body.language,
        now=now().astimezone(ZoneInfo(body.timezone)),
        history=[turn.model_dump() for turn in body.history],
        elder=body.elder,
        members={key: name for key, (name, _) in FAMILY.items()},
    )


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
    return await transcribe_audio(file, me.language, request)


async def transcribe_audio(file: UploadFile, language: str, request: Request):
    limit = 8 * 1024 * 1024
    audio = await file.read(limit + 1)
    await file.close()
    if len(audio) > limit:
        raise HTTPException(413, "Please use a shorter recording")
    text = await request.app.state.ai.transcribe(audio, file.content_type or "", language)
    return {"text": text}


@router.post("/speak")
async def speak(body: Speech, me: User, request: Request):
    audio = await request.app.state.ai.speak(body.text, me.language)
    return Response(content=audio, media_type="audio/wav")


def reserve_media(request: Request):
    state = request.app.state
    reserve(request, "media", state.settings.guest_media_per_hour if state.ai.enabled else 0)


@router.post("/demo/transcribe")
async def guest_transcribe(file: UploadFile, language: Language, request: Request):
    reserve_media(request)
    return await transcribe_audio(file, language, request)


@router.post("/demo/speak")
async def guest_speak(body: GuestSpeech, request: Request):
    reserve_media(request)
    audio = await request.app.state.ai.speak(body.text, body.language)
    return Response(content=audio, media_type="audio/wav")


@router.post("/demo/translate")
async def guest_translate(body: GuestTranslation, request: Request):
    reserve_media(request)
    return {"text": await request.app.state.ai.translate(body.text, body.language)}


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
