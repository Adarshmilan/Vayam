"""Check Sarvam's proposed reminders and private drafts against the user's own words."""

import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Literal

from pydantic import AwareDatetime, Field

from .schemas import Form, Summary


class Proposal(Form):
    kind: Literal["event", "memory", "reminder"]
    summary: Summary
    subject: str | None
    event_time: AwareDatetime | None
    when: str | None


class Completion(Form):
    reply: str = Field(min_length=1, max_length=2000)
    candidate: Proposal | None


@dataclass
class Reply:
    reply: str
    candidate: Proposal | None = None
    subject_id: str | None = None  # Resolved here. Sarvam only supplies a name.


ASK_WHEN = (
    "What day and time should I use? You can say “tomorrow at 10 AM”.",
    "कौन सा दिन और समय रखें? आप “कल सुबह 10 बजे” कह सकते हैं।",
)
ASK_WHO = (
    "Whose story or event is this? Please include their name as it appears in your family.",
    "यह किसकी कहानी या कार्यक्रम है? कृपया परिवार में लिखा उनका नाम भी बताएँ।",
)
UNCERTAIN = re.compile(
    r"\b(maybe|might|possibly|tentative|not sure|probably|if)\b|शायद|पक्का नहीं|हो सकता",
    re.IGNORECASE,
)
NEGATIVE = re.compile(
    r"\b(never|cancel(?:l?ed)?|(?:do|did|is|was|have)(?: not|n['’]t)|no longer)\b|नहीं|रद्द|मत दिला",
    re.IGNORECASE,
)
PRIVATE = re.compile(
    r"\b(keep (it|this) private|do not share|don't share)\b|निजी रख|मत बता", re.IGNORECASE
)
DAY = re.compile(r"\b(?:tomorrow|today|\d{4}-\d{2}-\d{2})\b|आज|कल", re.IGNORECASE)
PERIOD = re.compile(r"\b(morning|afternoon|evening|night)\b", re.IGNORECASE)
CLOCK = re.compile(
    r"(?<![\w:-])(?:at\s+)?(?:(सुबह|दोपहर|शाम|रात)\s*)?(\d{1,2})(?::(\d{2}))?"
    r"(?:\s*(a\.?m\.?|p\.?m\.?|बजे))?(?![\w:-])",
    re.IGNORECASE,
)
IN_TIME = re.compile(r"\bin (\d{1,4}) (minutes?|hours?)\b|(\d{1,4}) (मिनट|घंटे) बाद", re.IGNORECASE)
CALENDAR_DATE = re.compile(
    r"\b(?:mon|tue|wed|thu|fri|sat|sun)\w*day\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\b"
    r"|\d{1,2}/\d{1,2}|सोमवार|मंगलवार|बुधवार|गुरुवार|शुक्रवार|शनिवार|रविवार",
    re.IGNORECASE,
)


REMIND = re.compile(
    r"\b(?:please )?(?:remind me(?: to)?|(?:set|create|add) (?:a )?reminder(?: to| for)?)\b|याद दिला\S*|रिमाइंडर",
    re.IGNORECASE,
)
OTHER = re.compile(
    r"\b(he|she|they|my (sister|brother|friend|dad|mom|grandma|grandpa)|(?!it['’]s)\w+['’]s|\w+ has)\b"
    r"|पापा|माँ|दादा|दादी|उनका|उसका",
    re.IGNORECASE,
)


def _mentions(name: str, text: str) -> bool:
    return bool(name and re.search(rf"(?<!\w){re.escape(name.strip())}(?!\w)", text, re.IGNORECASE))


def validate_proposal(
    result: Completion, text: str, now: datetime, members: dict[str, str], hi: bool
) -> Reply:
    item = result.candidate
    if item is None or NEGATIVE.search(text) or (item.kind != "reminder" and PRIVATE.search(text)):
        return Reply(reply=result.reply)
    subject_id = None
    if item.kind == "reminder":
        if not REMIND.search(text):
            return Reply(reply=result.reply)
    else:
        mentioned = [uid for uid, name in members.items() if _mentions(name, text)]
        if item.subject is not None or mentioned or OTHER.search(text):
            if (
                len(mentioned) != 1
                or members[mentioned[0]].casefold() != (item.subject or "").casefold()
            ):
                return Reply(reply=ASK_WHO[hi])
            subject_id = mentioned[0]
    if item.kind == "memory":
        item.event_time = None
    elif not matches_time(item, text, now):
        return Reply(ASK_WHEN[hi])
    return Reply(result.reply, item, subject_id)


def matches_time(item: Proposal, text: str, now: datetime) -> bool:
    """Reject a missing, invented or past time before saving anything."""
    words = (item.when or "").casefold()
    at = item.event_time
    if not words or words not in text.casefold() or not at or at <= now or UNCERTAIN.search(text):
        return False
    if DAY.search(words) or IN_TIME.search(words):
        expected = parse_time(words, now)
        return expected is not None and abs((at - expected).total_seconds()) < 60

    # For named days and months, check the clock against the user's local hour.
    if not CALENDAR_DATE.search(words):
        return False
    clocks = [m[0] for m in CLOCK.finditer(words) if m[1] or m[3] or m[4]]
    return len(clocks) == 1 and parse_time(f"{at.date()} {clocks[0]}", now) == at


def parse_time(text: str, now: datetime) -> datetime | None:
    """Only resolve unambiguous local times. A bare hour or date needs clarification."""
    spans = list(IN_TIME.finditer(text))
    days = DAY.findall(text)
    if len(spans) == 1 and not days:
        span = spans[0]
        if any(m[1] or m[3] or m[4] for m in CLOCK.finditer(IN_TIME.sub("", text))):
            return None
        count, unit = span.groups()[:2] if span[1] else span.groups()[2:]
        return now + timedelta(
            minutes=int(count) * (60 if unit.lower().startswith(("hour", "घंट")) else 1)
        )
    clocks = list(CLOCK.finditer(DAY.sub("", text)))
    if spans or len(days) != 1 or len(clocks) != 1:
        return None
    day = days[0].lower()
    period, hour, minutes, meridiem = clocks[0].groups()
    hour = int(hour)
    if (period and meridiem not in (None, "बजे")) or (period == "रात" and hour == 12):
        return None
    if part := PERIOD.search(text):
        if len(PERIOD.findall(text)) != 1 or hour == 12:
            return None
        hint = "am" if part[0].lower() == "morning" else "pm"
        if meridiem and not meridiem.lower().startswith(hint[0]):
            return None
        meridiem = hint
    if period or (meridiem and meridiem != "बजे"):
        if not 1 <= hour <= 12:
            return None
        pm = period in {"दोपहर", "शाम", "रात"} or (meridiem or "").lower().startswith("p")
        hour = hour % 12 + (12 if pm else 0)
    elif minutes is None:
        return None
    try:
        if "-" in day:
            date = datetime.fromisoformat(day).date()
        else:
            date = now.date() + timedelta(days=int(day in {"tomorrow", "कल"}))
        result = datetime(
            date.year, date.month, date.day, hour, int(minutes or 0), tzinfo=now.tzinfo
        )
        # Ambiguous and nonexistent local times occur around daylight saving transitions.
        if result.utcoffset() != result.replace(fold=1).utcoffset():
            return None
        return result
    except ValueError:
        return None
