from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from .languages import Language

Name = Annotated[str, StringConstraints(min_length=1, max_length=80)]
Summary = Annotated[str, StringConstraints(min_length=1, max_length=500)]
Clock = Annotated[str, StringConstraints(pattern=r"^(?:[01]\d|2[0-3]):[0-5]\d$")]


class Form(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


def valid_timezone(value: str) -> str:
    try:
        ZoneInfo(value)
    except (ValueError, ZoneInfoNotFoundError) as exc:
        raise ValueError("Use a valid IANA time zone") from exc
    return value


Timezone = Annotated[str, Field(min_length=1, max_length=64), AfterValidator(valid_timezone)]


class ProfileUpdate(Form):
    name: Name | None = None
    relation: Name | None = None
    phone: str | None = Field(None, pattern=r"^\+?[0-9][0-9 ()-]{5,22}$")
    language: Language | None = None
    elder: bool | None = None
    timezone: Timezone | None = None
    checkins: bool | None = None
    checkin_time: Clock | None = None
    quiet_start: Clock | None = None
    quiet_end: Clock | None = None
    muted_ids: list[Name] | None = Field(None, max_length=100)

    @model_validator(mode="after")
    def require_values(self):
        if any(getattr(self, key) is None for key in self.model_fields_set - {"phone"}):
            raise ValueError("Only a phone number may be cleared")
        return self


class FamilyCreate(Form):
    name: Name
    relation: Name


class Join(Form):
    code: Name
    relation: Name


class Chat(Form):
    text: str = Field(min_length=1, max_length=4000)


class GuestTurn(Form):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1000)


class GuestChat(Form):
    text: str = Field(min_length=1, max_length=1000)
    language: Language
    timezone: Timezone
    elder: bool = False
    history: list[GuestTurn] = Field(default_factory=list, max_length=4)


class Speech(Form):
    text: str = Field(min_length=1, max_length=2000)


class GuestSpeech(Speech):
    language: Language


class GuestTranslation(Form):
    text: Summary
    language: Language


class ItemFields(Form):
    summary: Summary
    subject_id: Name
    event_time: AwareDatetime | None = None


class Draft(ItemFields):
    kind: Literal["event", "memory"]


class Share(ItemFields):
    recipient_ids: list[Name] = Field(min_length=1, max_length=100)


class ReminderCreate(Form):
    text: Summary
    due_at: AwareDatetime | None = None


class ReminderUpdate(Form):
    done: bool


class PublicView(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Member(PublicView):
    id: str
    name: str
    relation: str
    phone: str | None
    language: Language
    elder: bool
    avatar: str | None


class Me(Member):
    checkins: bool
    checkin_time: str
    quiet_start: str
    quiet_end: str
    timezone: str
    muted_ids: list[str]


class MessageView(PublicView):
    id: str
    role: Literal["user", "assistant"]
    text: str
    created_at: AwareDatetime


class ItemView(PublicView):
    id: str
    kind: Literal["event", "memory"]
    owner_id: str
    subject_id: str
    summary: str
    event_time: AwareDatetime | None
    status: Literal["draft", "pending", "private", "shared", "revoked"]
    recipient_ids: list[str] = []
    created_at: AwareDatetime


class ReminderView(PublicView):
    id: str
    text: str
    due_at: AwareDatetime | None
    done: bool


class PublicConfig(BaseModel):
    demo: bool
    sarvam: bool
    voice_agent: bool
    guest_media: bool
    guest_voice: bool
    profiles: list[Member]


class NudgeView(BaseModel):
    id: str
    kind: Literal["event", "memory", "checkin", "reminder"]
    phase: Literal["before", "after", "memory", "checkin", "reminder"]
    text: str
    read: bool
    created_at: AwareDatetime
    person_id: str | None
    item_id: str | None


class FamilyView(PublicView):
    id: str
    name: str


class StateView(BaseModel):
    me: Me
    family: FamilyView | None
    members: list[Member]
    messages: list[MessageView]
    items: list[ItemView]
    inbox: list[NudgeView]
    reminders: list[ReminderView]
