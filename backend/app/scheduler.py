"""Durable in-app notifications. No AI decisions about timing, permissions or routing."""

import asyncio
import logging
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import delete, func, select
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session

from .ai_assistant import POETRY, phrase
from .database import transaction
from .models import Item, Nudge, Profile, Reminder, now

DAILY_FAMILY_LIMIT = 3
logger = logging.getLogger(__name__)


def in_quiet_hours(me: Profile, time: str) -> bool:
    start, end = me.quiet_start, me.quiet_end
    if start > end:
        return time >= start or time < end
    return start <= time < end


def schedule_item(
    db: Session,
    item: Item,
    recipient: Profile,
    translated_text: str | None = None,
) -> None:
    if item.subject_id in recipient.muted_ids or item.subject_id == recipient.id:
        return
    if item.kind == "event":
        phases = [
            ("before", item.event_time - timedelta(hours=36), item.event_time),
            ("after", item.event_time + timedelta(hours=2), item.event_time + timedelta(days=2)),
        ]
    else:
        phases = [("memory", now(), None)]
    for phase, due, expiry in phases:
        db.add(
            Nudge(
                delivery_key=f"{item.id}:{recipient.id}:{phase}",
                user_id=recipient.id,
                person_id=item.subject_id,
                item_id=item.id,
                kind=item.kind,
                phase=phase,
                translated_language=recipient.language if translated_text else None,
                translated_text=translated_text,
                due_at=due,
                expires_at=expiry,
            )
        )


def schedule_reminder(db: Session, reminder: Reminder) -> None:
    if reminder.due_at is not None and not reminder.done:
        db.add(
            Nudge(
                delivery_key=f"reminder:{reminder.id}",
                user_id=reminder.user_id,
                reminder_id=reminder.id,
                kind="reminder",
                phase="reminder",
                due_at=reminder.due_at,
            )
        )


def deliver(db: Session, me: Profile, clock: datetime) -> None:
    """Run once per minute and on opening the app to catch up after a restart."""
    local = clock.astimezone(ZoneInfo(me.timezone))
    hhmm = local.strftime("%H:%M")
    if in_quiet_hours(me, hhmm):
        return
    midnight = local.replace(hour=0, minute=0, second=0, microsecond=0)
    own = Nudge.user_id == me.id
    # A preferred time inside an overnight quiet period would otherwise never fire.
    checkin = me.quiet_end if in_quiet_hours(me, me.checkin_time) else me.checkin_time
    if me.checkins and hhmm >= checkin:
        key = f"checkin:{me.id}:{local.date()}"
        if not db.scalar(select(Nudge.id).where(Nudge.delivery_key == key)):
            # A second server may have scheduled the same local day concurrently.
            try:
                with db.begin_nested():
                    db.add(
                        Nudge(
                            user_id=me.id,
                            delivery_key=key,
                            kind="checkin",
                            phase="checkin",
                            due_at=clock,
                            expires_at=midnight + timedelta(days=1),
                        )
                    )
            except IntegrityError:
                pass

    queued = (
        select(Nudge)
        .where(
            own,
            Nudge.delivered_at.is_(None),
            Nudge.dismissed.is_(False),
            Nudge.due_at <= clock,
            (Nudge.expires_at.is_(None) | (Nudge.expires_at > clock)),
        )
        .order_by(Nudge.due_at)
        .with_for_update(skip_locked=True)
    )
    sent = db.scalar(
        select(func.count())
        .select_from(Nudge)
        .where(own, Nudge.item_id.is_not(None), Nudge.delivered_at >= midnight)
    )
    for job in db.scalars(queued):
        if job.item_id:
            if sent >= DAILY_FAMILY_LIMIT or job.person_id in me.muted_ids:
                continue
            sent += 1
        job.delivered_at = clock


def process_jobs(engine: Engine) -> None:
    clock = now()
    with transaction(engine) as db:
        # Retain the last day of deliveries for rate limiting, even after an event starts.
        db.execute(delete(Nudge).where(Nudge.expires_at < clock - timedelta(days=1)))
        due = select(Nudge.user_id).where(
            Nudge.delivered_at.is_(None), ~Nudge.dismissed, Nudge.due_at <= clock
        )
        for me in db.scalars(
            select(Profile)
            .where(Profile.checkins | Profile.id.in_(due))
            .with_for_update(skip_locked=True)
        ):
            deliver(db, me, clock)


async def worker(engine: Engine) -> None:
    while True:
        await asyncio.sleep(60)
        try:
            await asyncio.to_thread(process_jobs, engine)
        except SQLAlchemyError as exc:
            # SQL query parameters may include private data. Don't log them.
            logger.warning("Scheduler will retry next minute (%s)", type(exc).__name__)


def memory_prompt(summary: str, name: str, hi: bool) -> str:
    """Base the conversation starter only on the approved topic."""
    poetry = POETRY.search(summary)
    if hi:
        suggestion = (
            f"{name} से उनकी पसंदीदा कविता के बारे में पूछिए।"
            if poetry
            else f"अगली बार {name} से इसके बारे में पूछिए।"
        )
        return f"{summary.rstrip('।')}। {suggestion}"
    if summary.startswith(name + " ") and summary.endswith("."):
        lead = f"Did you know {summary[:-1]}?"
    else:
        lead = summary if summary.endswith((".", "?", "!")) else summary + "."
    if poetry:
        return f"{lead} Ask {name} about a favourite poem."
    return f"{lead} Ask {name} about it next time you talk."


# Templates use only the approved summary and the existing family display name.
REGIONAL_NUDGES = {
    "bn": {
        "checkin": "আজ দিনটা কেমন কাটছে? একটু কথা বলি।",
        "reminder": "মনে রাখবেন — {summary}",
        "memory": "{summary} — এ নিয়ে {name} এর সঙ্গে কথা বলুন।",
        "before": "{summary} ({when}) — {name} কে শুভেচ্ছা জানাবেন?",
        "after": "{summary} — {name} কে জিজ্ঞেস করুন কেমন গেল।",
    },
    "bho": {
        "checkin": "आज के दिन कइसन जात बा? तनी बतियाईं।",
        "reminder": "याद राखीं — {summary}",
        "memory": "{summary} — एह बारे में {name} से बतियाईं।",
        "before": "{summary} ({when}) — {name} के शुभकामना दीं।",
        "after": "{summary} — {name} से पूछीं कइसन रहल।",
    },
    "mr": {
        "checkin": "आजचा दिवस कसा चाललाय? थोडं बोलूया.",
        "reminder": "लक्षात ठेवा — {summary}",
        "memory": "{summary} — याबद्दल {name} यांच्याशी बोला.",
        "before": "{summary} ({when}) — {name} यांना शुभेच्छा द्या.",
        "after": "{summary} — कसं झालं ते {name} यांना विचारा.",
    },
    "ta": {
        "checkin": "இன்று உங்கள் நாள் எப்படி இருக்கிறது? கொஞ்சம் பேசலாமா?",
        "reminder": "நினைவூட்டல் — {summary}",
        "memory": "{summary} — இதைப் பற்றி {name} உடன் பேசுங்கள்.",
        "before": "{summary} ({when}) — {name} அவர்களுக்கு வாழ்த்து சொல்லலாமா?",
        "after": "{summary} — எப்படி இருந்தது என்று {name} அவர்களிடம் கேளுங்கள்.",
    },
    "te": {
        "checkin": "ఈ రోజు ఎలా గడుస్తోంది? కాసేపు మాట్లాడుకుందామా?",
        "reminder": "గుర్తుంచుకోండి — {summary}",
        "memory": "{summary} — దీని గురించి {name} తో మాట్లాడండి.",
        "before": "{summary} ({when}) — {name} కు శుభాకాంక్షలు చెప్పండి.",
        "after": "{summary} — ఎలా జరిగిందో {name} ను అడగండి.",
    },
}


def render(
    job: Nudge,
    me: Profile,
    person: Profile | None,
    item: Item | None,
    reminder: Reminder | None,
) -> dict:
    hi = me.language == "hi"
    regional = REGIONAL_NUDGES.get(me.language)
    if regional:
        summary = reminder.text if reminder else ""
        when = ""
        if item:
            summary = (
                job.translated_text
                if job.translated_language == me.language and job.translated_text
                else item.summary
            )
            if item.event_time:
                when = item.event_time.astimezone(ZoneInfo(me.timezone)).strftime("%d/%m, %H:%M")
        text = regional[job.phase].format(
            summary=summary, name=person.name if person else "", when=when
        )
    elif job.kind == "checkin":
        text = (
            "आज आपका दिन कैसा रहा? चलिए थोड़ी बात करें।" if hi else "How is your day going? Let's talk."
        )
    elif job.kind == "reminder":
        text = ("याद रखें — " if hi else "Reminder — ") + reminder.text
    else:
        summary = (
            job.translated_text
            if job.translated_language == me.language
            else phrase(item.summary, hi)
        )
        if job.phase == "memory":
            text = memory_prompt(summary, person.name, hi)
        elif job.phase == "before":
            date = item.event_time.astimezone(ZoneInfo(me.timezone))
            when = date.strftime("%d/%m, %H:%M" if hi else "%d %b, %I:%M %p")
            text = (
                f"{summary.rstrip('।')} ({when})। {person.name} को शुभकामनाएँ देना चाहेंगे?"
                if hi
                else f"{summary.rstrip('.')} ({when}). Wish {person.name} good luck."
            )
        else:
            text = (
                f"{summary} {person.name} से पूछिए कि कैसा रहा।"
                if hi
                else f"{summary} Ask {person.name} how it went."
            )
    return {
        "id": job.id,
        "kind": job.kind,
        "phase": job.phase,
        "text": text,
        "read": job.read,
        "created_at": job.delivered_at,
        "person_id": job.person_id,
        "item_id": job.item_id,
    }
