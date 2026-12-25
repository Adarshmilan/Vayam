"""Shared draft validation and a deliberately limited, network-free demo assistant."""

import re
from datetime import datetime, timedelta
from typing import Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

Kind = Literal["event", "memory", "reminder"]


class Candidate(BaseModel):
    """A private proposal. Only the backend can assign permissions or send a nudge."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    kind: Kind
    summary: str = Field(min_length=1, max_length=500)
    event_time: AwareDatetime | None = None
    subject_id: str | None = None


class Reply(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    reply: str = Field(min_length=1, max_length=2000)
    candidate: Candidate | None = None


class Proposal(BaseModel):
    """Provider output uses quoted words, never database or recipient identifiers."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    kind: Kind
    summary: str = Field(min_length=1, max_length=500)
    subject: str | None
    event_time: AwareDatetime | None
    when: str | None


class Completion(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    reply: str = Field(min_length=1, max_length=2000)
    candidate: Proposal | None


# Small, reversible phrasebook for the sample family. Never guess at unknown text.
PHRASES = {
    "Grandpa used to write poetry in college.": "दादाजी कॉलेज में कविताएँ लिखा करते थे।",
    "Dad has an important presentation at work.": "पापा की दफ़्तर में एक ज़रूरी प्रस्तुति है।",
    "Mom is starting pottery classes.": "माँ मिट्टी के बर्तन बनाने की कक्षाएँ शुरू कर रही हैं।",
    "Dad spent childhood summers exploring the backwaters of Kerala.": "पापा बचपन में गर्मियों की छुट्टियाँ केरल के बैकवॉटर घूमते हुए बिताते थे।",
    "Mom learned her mango pickle recipe from her grandmother.": "माँ ने आम का अचार बनाना अपनी दादी या नानी से सीखा था।",
    "First job interview": "नौकरी का पहला इंटरव्यू",
    "First interview": "पहला इंटरव्यू",
    "Job interview": "नौकरी का इंटरव्यू",
    "Interview": "इंटरव्यू",
    "Exam": "परीक्षा",
    "Meeting": "मीटिंग",
    "Appointment": "अपॉइंटमेंट",
    "Presentation": "प्रस्तुति",
    "Writing poetry in college": "कॉलेज में कविताएँ लिखना",
    "Writing poetry": "कविताएँ लिखना",
    "College memories": "कॉलेज की यादें",
    "Childhood memories": "बचपन की यादें",
    "School memories": "स्कूल की यादें",
}
ENGLISH = {hi: en for en, hi in PHRASES.items()}


def phrase(text: str, hindi: bool) -> str:
    return (PHRASES if hindi else ENGLISH).get(text, text)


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


def demo_time(text: str, now: datetime) -> datetime | None:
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


def _mentions(name: str, text: str) -> bool:
    return bool(name and re.search(rf"(?<!\w){re.escape(name.strip())}(?!\w)", text, re.IGNORECASE))


def validated(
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
    at = item.event_time
    if item.kind != "memory":
        words = (item.when or "").casefold()
        if (
            not words
            or words not in text.casefold()
            or not at
            or at <= now
            or UNCERTAIN.search(text)
        ):
            return Reply(reply=ASK_WHEN[hi])
        # A generated date must agree with any locally resolvable time expression.
        if DAY.search(words) or IN_TIME.search(words):
            expected = demo_time(words, now)
            if not expected or abs((at - expected).total_seconds()) >= 60:
                return Reply(reply=ASK_WHEN[hi])
        else:
            if not CALENDAR_DATE.search(words):
                return Reply(reply=ASK_WHEN[hi])
            # Verify the hour even if only the model can interpret the date.
            clocks = [m[0] for m in CLOCK.finditer(words) if m[1] or m[3] or m[4]]
            if len(clocks) != 1 or demo_time(f"{at.date()} {clocks[0]}", now) != at:
                return Reply(reply=ASK_WHEN[hi])
    return Reply(
        reply=result.reply,
        candidate=Candidate(
            kind=item.kind,
            summary=item.summary,
            subject_id=subject_id,
            event_time=None if item.kind == "memory" else at,
        ),
    )


EVENTS = {
    "First job interview": r"first job interview|नौकरी का पहला इंटरव्यू",
    "First interview": r"first interview|पहला इंटरव्यू",
    "Job interview": r"job interview|नौकरी का इंटरव्यू",
    "Interview": r"\binterview\b|इंटरव्यू|साक्षात्कार",
    "Exam": r"\bexam\b|परीक्षा",
    "Meeting": r"\bmeeting\b|मीटिंग|बैठक",
    "Presentation": r"\bpresentation\b|प्रस्तुति",
    "Appointment": r"\bappointment\b|अपॉइंटमेंट",
}
REMIND = re.compile(
    r"\b(?:please )?(?:remind me(?: to)?|(?:set|create|add) (?:a )?reminder(?: to| for)?)\b|याद दिला\S*|रिमाइंडर",
    re.IGNORECASE,
)
POETRY = re.compile(r"poetr(y|ies)|poems?|कवित|शायरी", re.IGNORECASE)
PAST = re.compile(
    r"\b(used to|remember|memories|wrote|childhood|grew up|when I was)\b|था|थी|थे|बचपन|यादें",
    re.IGNORECASE,
)
OTHER = re.compile(
    r"\b(he|she|they|my (sister|brother|friend|dad|mom|grandma|grandpa)|(?!it['’]s)\w+['’]s|\w+ has)\b"
    r"|पापा|माँ|दादा|दादी|उनका|उसका",
    re.IGNORECASE,
)


def demo_chat(
    text: str,
    hi: bool,
    history: list[dict[str, str]],
    now: datetime,
    elder: bool,
    members: dict[str, str],
) -> Reply:
    """Handle the demo stories deterministically without pretending to be a live model."""
    if (
        len(history) > 1
        and history[-1]["role"] == "assistant"
        and history[-1]["content"] in ASK_WHEN
        and history[-2]["role"] == "user"
        and demo_time(text, now)
        and not REMIND.search(text)
        and not any(re.search(p, text, re.IGNORECASE) for p in EVENTS.values())
    ):
        old = history[-2]["content"]
        text = CLOCK.sub("", DAY.sub("", old)) + " " + text
    event = next(
        (label for label, pattern in EVENTS.items() if re.search(pattern, text, re.IGNORECASE)),
        None,
    )
    reminder = REMIND.search(text)
    if PRIVATE.search(text) and not reminder:
        return Reply(reply=("This stays in your private chat.", "यह आपकी निजी बातचीत में रहेगा।")[hi])
    if NEGATIVE.search(text):
        return Reply(
            reply=(
                "I haven't added anything. You can remove existing ones in Reminders.",
                "मैंने कुछ नहीं जोड़ा है। आप रिमाइंडर पेज पर पुराने रिमाइंडर हटा सकते हैं।",
            )[hi]
        )
    named = [name for name in members.values() if _mentions(name, text)]
    subject = named[0] if len(named) == 1 else None
    if (
        not reminder
        and not subject
        and (event or PAST.search(text))
        and (OTHER.search(text) or named)
    ):
        return Reply(reply=ASK_WHO[hi])
    if event or reminder:
        when = demo_time(text, now)
        if not when or when <= now or UNCERTAIN.search(text):
            return Reply(reply=ASK_WHEN[hi])
        if reminder:
            # Removing clock-like digits from the whole task can lose quantities.
            if IN_TIME.search(text):
                task = IN_TIME.sub("", text)
            else:
                task = PERIOD.sub("", CLOCK.sub("", DAY.sub("", text)))
            task = " ".join(REMIND.sub("", task).split()).strip(" ,.!।")
            task = task.removesuffix(" की").removeprefix("to ")
            if not task or len(task) > 500:
                return Reply(reply=("What should I remind you about?", "किस बात की याद दिलाऊँ?")[hi])
            proposal = Proposal(
                kind="reminder",
                summary=task[0].upper() + task[1:],
                subject=None,
                event_time=when,
                when=text,
            )
            answer = (
                "You’ll find this in your private reminders.",
                "यह आपके निजी रिमाइंडर की सूची में दिखेगा।",
            )
        else:
            proposal = Proposal(
                kind="event", summary=phrase(event, hi), subject=subject, event_time=when, when=text
            )
            if "interview" in event.lower() and not subject:
                answer = (
                    (
                        "Practise a 30-second introduction. Pick a project and explain what you did and what changed. "
                        "What role are you interviewing for?"
                    ),
                    (
                        "30 सेकंड में अपना परिचय देने का अभ्यास करें। एक प्रोजेक्ट में अपना काम और उसका नतीजा बताएँ। "
                        "आप किस पद के लिए इंटरव्यू दे रहे हैं?"
                    ),
                )
            else:
                answer = (
                    "Check the details below. You can choose who gets to see this.",
                    "नीचे जानकारी जाँचें। आप चुन सकते हैं कि इसे कौन देखे।",
                )
        return validated(Completion(reply=answer[hi], candidate=proposal), text, now, members, hi)
    if PAST.search(text) and not UNCERTAIN.search(text):
        college = re.search(r"college|कॉलेज", text, re.IGNORECASE)
        writing = POETRY.search(text) and re.search(r"writ|wrote|लिख", text, re.IGNORECASE)
        if writing:
            label = "Writing poetry in college" if college else "Writing poetry"
            answer = ("What inspired your favourite poem?", "आपकी पसंदीदा कविता की प्रेरणा क्या थी?")
        else:
            label = next(
                (
                    name
                    for name, pattern in [
                        ("College memories", r"college|कॉलेज"),
                        ("Childhood memories", r"childhood|बचपन"),
                        ("School memories", r"school|स्कूल"),
                    ]
                    if re.search(pattern, text, re.IGNORECASE)
                ),
                None,
            )
            answer = ("What’s one detail you still picture clearly?", "कौन सा पल आज भी साफ़ याद है?")
        if label:
            proposal = Proposal(
                kind="memory",
                summary=phrase(label, hi),
                subject=subject,
                event_time=None,
                when=None,
            )
            return validated(
                Completion(reply=answer[hi], candidate=proposal), text, now, members, hi
            )
    if re.fullmatch(r"(stop|skip|end|बस|रुकें|छोड़ें)[.!। ]*", text, re.IGNORECASE):
        answer = ("We can stop here.", "हम यहीं रुक सकते हैं।")
    elif elder or re.search(r"day|दिन|check.in|hello|नमस्ते", text, re.IGNORECASE):
        answer = (
            "I’m your AI assistant. What’s one moment from today you’d like to talk about?",
            "मैं आपका एआई सहायक हूँ। आज के किस पल के बारे में बात करना चाहेंगे?",
        )
        if history and history[-1]["content"] in answer:
            answer = (
                "What stands out about that moment? You can also skip this question.",
                "उस पल में क्या ख़ास था? आप चाहें तो यह सवाल छोड़ सकते हैं।",
            )
    else:
        answer = (
            "I’m the demo AI assistant. Try sharing a college memory, an interview time, or a private reminder.",
            "मैं डेमो एआई सहायक हूँ। कॉलेज की कोई याद, इंटरव्यू का समय या निजी रिमाइंडर बताइए।",
        )
    return Reply(reply=answer[hi])


def grounded_event(text: str, hi: bool, now: datetime, members: dict[str, str]) -> Candidate | None:
    """Recover only explicit, unambiguous first-person events if chat returned null."""
    personal = re.search(
        r"^\s*(?:I have (?:a |an |my )?|My (?:first )?(?:job )?\w+ is |(?:आज|कल|मेरा|मेरी)\s)",
        text,
        re.IGNORECASE,
    )
    if (
        not personal
        or not re.search(r"\b(?:I have|My)\b|मेरा|मेरी", text, re.IGNORECASE)
        or re.search(
            r"\b(?:not|no|cancel|pretend|imagine|example|moved|postponed)\b|नहीं|रद्द",
            text,
            re.IGNORECASE,
        )
        or OTHER.search(text)
        or REMIND.search(text)
        or any(_mentions(name, text) for name in members.values())
    ):
        return None
    result = demo_chat(text, hi, [], now, False, members)
    if result.candidate and result.candidate.kind == "event" and not result.candidate.subject_id:
        return result.candidate
    return None
