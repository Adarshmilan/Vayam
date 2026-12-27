"""Persistence models. Only items with explicit recipient grants can be shared."""

from datetime import UTC, datetime
from typing import ClassVar
from uuid import uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, TypeDecorator
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def now() -> datetime:
    return datetime.now(UTC)


def uid() -> str:
    return uuid4().hex


class Timestamp(TypeDecorator):
    """Supabase stores UTC without an offset. Python uses timezone-aware UTC."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, _dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Timestamp needs a time zone")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value, _dialect):
        return value.replace(tzinfo=UTC) if value else None


class Base(DeclarativeBase):
    type_annotation_map: ClassVar = {datetime: Timestamp}


class Family(Base):
    __tablename__ = "families"

    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    name: Mapped[str]


class Profile(Base):
    __tablename__ = "profiles"

    id: Mapped[str] = mapped_column(primary_key=True)
    # Existing profiles require this legacy column. It never controls access.
    _legacy_flag: Mapped[bool] = mapped_column("demo", default=False)
    family_id: Mapped[str | None] = mapped_column(ForeignKey("families.id"), index=True)
    name: Mapped[str]
    relation: Mapped[str] = mapped_column(default="Member")
    avatar: Mapped[str | None]
    phone: Mapped[str | None]
    language: Mapped[str] = mapped_column(default="en")
    elder: Mapped[bool] = mapped_column(default=False)
    timezone: Mapped[str] = mapped_column(default="Asia/Kolkata")
    checkins: Mapped[bool] = mapped_column(default=False)
    checkin_time: Mapped[str] = mapped_column(default="10:00")
    quiet_start: Mapped[str] = mapped_column(default="22:00")
    quiet_end: Mapped[str] = mapped_column(default="07:00")
    muted_ids: Mapped[list[str]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(default=now)


class Invite(Base):
    __tablename__ = "invites"

    digest: Mapped[str] = mapped_column(primary_key=True)
    family_id: Mapped[str] = mapped_column(ForeignKey("families.id"))
    expires_at: Mapped[datetime]


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"), index=True)
    role: Mapped[str]
    text: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(default=now)


class Item(Base):
    __tablename__ = "items"

    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    family_id: Mapped[str | None] = mapped_column(ForeignKey("families.id"), index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"), index=True)
    subject_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"))
    kind: Mapped[str]
    summary: Mapped[str]
    event_time: Mapped[datetime | None]
    status: Mapped[str] = mapped_column(default="draft")
    created_at: Mapped[datetime] = mapped_column(default=now)


class Recipient(Base):
    __tablename__ = "recipients"

    item_id: Mapped[str] = mapped_column(
        ForeignKey("items.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"), primary_key=True)


class ConsentLog(Base):
    """An audit trail without private text, transcripts, or contact details."""

    __tablename__ = "consent_log"

    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    item_id: Mapped[str]
    actor_id: Mapped[str]
    recipient_ids: Mapped[list[str]] = mapped_column(JSON)
    action: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(default=now)


class Reminder(Base):
    __tablename__ = "reminders"

    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"), index=True)
    text: Mapped[str]
    due_at: Mapped[datetime | None]
    done: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=now)


class Nudge(Base):
    """A persistent delivery job. Text is rendered at read time in the user's language."""

    __tablename__ = "nudges"

    id: Mapped[str] = mapped_column(primary_key=True, default=uid)
    delivery_key: Mapped[str] = mapped_column(unique=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("profiles.id"), index=True)
    person_id: Mapped[str | None] = mapped_column(ForeignKey("profiles.id"))
    item_id: Mapped[str | None] = mapped_column(
        ForeignKey("items.id", ondelete="CASCADE"), index=True
    )
    reminder_id: Mapped[str | None] = mapped_column(ForeignKey("reminders.id", ondelete="CASCADE"))
    kind: Mapped[str]
    phase: Mapped[str]
    translated_text: Mapped[str | None]
    translated_language: Mapped[str | None]
    due_at: Mapped[datetime]
    expires_at: Mapped[datetime | None]
    delivered_at: Mapped[datetime | None]
    read: Mapped[bool] = mapped_column(default=False)
    dismissed: Mapped[bool] = mapped_column(default=False)
    useful: Mapped[bool] = mapped_column(default=False)
    connected: Mapped[bool] = mapped_column(default=False)
