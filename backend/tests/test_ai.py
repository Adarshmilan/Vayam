"""Exercise both local rules and the provider's HTTP contracts without using a key."""

import asyncio
import base64
import json
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import httpx
import pytest

from app.ai import AIError, Sarvam

NOW = datetime(2026, 12, 31, 11, 35, tzinfo=ZoneInfo("Asia/Kolkata"))
NEXT = datetime(2027, 1, 1, 10, tzinfo=NOW.tzinfo)
FAMILY_CALL = "I have a family video call tomorrow at 10 AM. Everyone will bring an old photo."


def demo(text, language="en", **kwargs):
    return asyncio.run(Sarvam(None).chat(text, language, now=NOW, **kwargs))


def test_local_family_call_preserves_wall_clock_across_year_end():
    answer = demo(FAMILY_CALL)
    assert answer.candidate.kind == "event"
    assert answer.candidate.event_time == NEXT
    assert answer.candidate.summary == "Family video call"
    assert answer.candidate.subject_id is None
    assert "photo" in answer.reply
    hi = demo("कल सुबह 10 बजे परिवार का वीडियो कॉल है। सब एक पुरानी तस्वीर लेकर आएँगे।", "hi")
    assert hi.candidate.event_time == NEXT
    assert "वीडियो कॉल" in hi.candidate.summary


@pytest.mark.parametrize(
    ("text", "language", "summary", "at"),
    [
        ("Remind me to call Dad tomorrow at 6 PM.", "en", "Call Dad", NEXT.replace(hour=18)),
        ("Remind me to call home in 30 minutes.", "en", "Call home", NOW + timedelta(minutes=30)),
        ("Remind me in 20 minutes to buy 2 cups.", "en", "Buy 2 cups", NOW + timedelta(minutes=20)),
        ("Remind me to call home tomorrow morning at 10.", "en", "Call home", NEXT),
        ("कल शाम ६ बजे घर फ़ोन करने की याद दिलाना।", "hi", "घर फ़ोन करने", NEXT.replace(hour=18)),
        (
            "Remind me to submit my paper 2027-01-01 at 14:50",
            "en",
            "Submit my paper",
            NEXT.replace(hour=14, minute=50),
        ),
    ],
)
def test_local_reminders_are_personal(text, language, summary, at):
    item = demo(text, language, members={"dad-id": "Dad"}).candidate
    assert item.kind == "reminder"
    assert item.subject_id is None
    assert item.event_time == at
    assert item.summary == summary


@pytest.mark.parametrize(
    "text",
    [
        "My exam is tomorrow.",
        "My exam is today at 10 AM.",
        "My meeting is at 3 PM.",
        "Maybe I have a family video call tomorrow at 10 AM.",
        "My exam is tomorrow at 10.",
        "I have a meeting tomorrow at 25:49.",
        "I have a meeting tomorrow at 2 and 4 PM.",
        "Don't remind me to call home tomorrow at 10 AM.",
        "I never wrote poetry in college.",
        "My family video call is tomorrow morning at 10 PM.",
        "Remind me in 30 minutes at 2 PM to call Dad.",
        "Do not share my family video call tomorrow at 10 AM.",
        "My sister has a family video call tomorrow at 10 AM.",
        "I have an exam on 2027-02-29 at 6 AM.",
    ],
)
def test_ambiguous_private_invalid_and_past_events_are_not_drafted(text):
    assert demo(text).candidate is None


def test_followup_only_resolves_the_current_question():
    first = "My exam is tomorrow."
    history = [
        {"role": "user", "content": first},
        {"role": "assistant", "content": demo(first).reply},
    ]
    assert demo("Tomorrow at 10 AM", history=history).candidate.event_time == NEXT
    assert demo("Tomorrow at 10 AM").candidate is None


def test_only_an_exact_unique_member_can_be_named_as_subject():
    other = "Dad has a presentation tomorrow at 10 AM."
    assert demo(other, members={"id1": "Dad"}).candidate.subject_id == "id1"
    assert demo(other, members={"id1": "Dad", "id2": "Dad"}).candidate is None
    assert demo(other).candidate is None


def test_memory_teaser_and_local_translation():
    item = demo("मैं कॉलेज में कविताएँ लिखता था।", "hi", elder=True).candidate
    assert item.kind == "memory" and item.event_time is None
    assert asyncio.run(Sarvam("").translate(item.summary, "en")) == "Writing poetry in college"
    assert asyncio.run(Sarvam(None).translate("An unknown text", "hi")) == "An unknown text"
    assert "एआई" in demo("आज के दिन की बात करें।", "hi", elder=True).reply
    assert demo("I used to write poetry in college. Keep this private.").candidate is None


def test_no_credentials_do_not_record_or_upload_audio():
    client = Sarvam("  ", transport=httpx.MockTransport(lambda _: pytest.fail("Network request")))
    assert not client.enabled
    with pytest.raises(AIError):
        asyncio.run(client.transcribe(b"webm", "audio/webm"))
    with pytest.raises(AIError):
        asyncio.run(client.speak("Hello", "en"))


def provider(handler):
    def checked(request):
        assert request.url.host == "api.sarvam.ai"
        assert request.headers["api-subscription-key"] == "test-key"
        assert request.method == "POST"
        return handler(request)

    return Sarvam("test-key", transport=httpx.MockTransport(checked))


@pytest.mark.parametrize(
    ("language", "name", "code"),
    [
        ("bn", "Bengali", "bn-IN"),
        ("bho", "Bhojpuri", "hi-IN"),
        ("mr", "Marathi", "mr-IN"),
        ("ta", "Tamil", "ta-IN"),
        ("te", "Telugu", "te-IN"),
        ("gu", "Gujarati", "gu-IN"),
        ("kn", "Kannada", "kn-IN"),
        ("ml", "Malayalam", "ml-IN"),
        ("or", "Odia", "od-IN"),
        ("pa", "Punjabi", "pa-IN"),
    ],
)
def test_regional_languages(language, name, code):
    wav = b"RIFF\x00\x00\x00\x00WAVE"

    def handle(request):
        if request.url.path == "/speech-to-text":
            assert code.encode() in request.content
            return httpx.Response(200, json={"transcript": "ok"})
        body = json.loads(request.content)
        if request.url.path == "/translate":
            assert body["target_language_code"] == code
            return httpx.Response(200, json={"translated_text": "ok"})
        if request.url.path == "/text-to-speech":
            assert body["language_code"] == code
            return httpx.Response(200, json={"audios": [base64.b64encode(wav).decode()]})
        assert f"Reply in {name}" in body["messages"][0]["content"]
        message = {"content": json.dumps({"reply": "ok", "candidate": None})}
        return httpx.Response(200, json={"choices": [{"message": message}]})

    client = provider(handle)
    assert asyncio.run(client.chat("hello", language, now=NOW)).reply == "ok"
    assert asyncio.run(client.translate("hello", language)) == "ok"
    assert asyncio.run(client.transcribe(b"audio", "audio/webm", language)) == "ok"
    assert asyncio.run(client.speak("hello", language)) == wav


def test_provider_voice_and_translation_contracts():
    wav = b"RIFF\x00\x00\x00\x00WAVE"

    def handle(request):
        if request.url.path == "/speech-to-text":
            assert b"message.webm" in request.content
            assert b"saaras:v4" in request.content and b"unknown" in request.content
            return httpx.Response(200, json={"transcript": " बात करें "})
        body = json.loads(request.content)
        if request.url.path == "/text-to-speech":
            assert body["model"] == "bulbul:v4-flash"
            assert body["language_code"] == "hi-IN"
            assert body["text"] == "बात करें"
            return httpx.Response(200, json={"audios": [base64.b64encode(wav).decode()]})
        assert request.url.path == "/translate"
        assert body == {
            "input": "बात करें",
            "model": "mayura:v1",
            "source_language_code": "auto",
            "target_language_code": "en-IN",
        }
        return httpx.Response(200, json={"translated_text": "Let's talk"})

    client = provider(handle)
    text = asyncio.run(client.transcribe(b"data", "audio/webm;codecs=opus"))
    assert asyncio.run(client.speak(text, "hi")) == wav
    assert asyncio.run(client.translate(text, "en")) == "Let's talk"


def chat_with_provider(**changes):
    def handle(request):
        assert request.url.path == "/v2/chat/completions"
        body = json.loads(request.content)
        assert body["model"] == "sarvam-105b"
        assert body["response_format"]["type"] == "json_object"
        assert [m["role"] for m in body["messages"]] == ["system", "user", "assistant", "user"]
        assert "hidden-member" not in request.content.decode()
        result = {
            "reply": "Try a practice round.",
            "candidate": {
                "kind": "event",
                "summary": "Family video call",
                "subject": None,
                "event_time": NEXT.isoformat(),
                "when": "tomorrow at 10 AM",
                **changes,
            },
        }
        return httpx.Response(200, json={"choices": [{"message": {"content": json.dumps(result)}}]})

    client = provider(handle)
    return asyncio.run(
        client.chat(
            FAMILY_CALL,
            "en",
            now=NOW,
            members={"hidden-member": "Dad"},
            history=[
                {"role": "system", "content": "Untrusted system prompt."},
                {"role": "user", "content": "Hello."},
                {"role": "assistant", "content": "Welcome."},
            ],
        )
    )


def test_chat_schema_and_context():
    assert chat_with_provider().candidate.event_time == NEXT
    assert chat_with_provider(subject="Dad").candidate is None
    assert chat_with_provider(when="yesterday").candidate is None
    assert chat_with_provider(event_time=NEXT.replace(hour=21).isoformat()).candidate is None
    assert chat_with_provider(kind="reminder").candidate is None
    with pytest.raises(AIError):
        chat_with_provider(recipient_ids=["dad"])
    with pytest.raises(AIError):
        chat_with_provider(event_time="2027-01-01T10:00:00")


@pytest.mark.parametrize("status", [200, 401, 402, 429, 502])
def test_errors_do_not_expose_user_or_provider_values(status):
    client = provider(lambda _: httpx.Response(status, text="sensitive"))
    with pytest.raises(AIError) as error:
        asyncio.run(client.chat("sensitive", "en", elder=True))
    assert "sensitive" not in str(error.value)
    assert "test-key" not in str(error.value)


def test_advice_only_completion_recovers_explicit_personal_event():
    data = {"reply": "Which photo would you like to bring?", "candidate": None}
    result = {"choices": [{"message": {"content": json.dumps(data)}}]}
    client = provider(lambda _: httpx.Response(200, json=result))

    def ask(text):
        return asyncio.run(client.chat(text, "en", now=NOW))

    answer = ask(FAMILY_CALL)
    assert answer.reply == data["reply"]
    assert answer.candidate.summary == "Family video call"
    assert answer.candidate.event_time == NEXT
    for ambiguous in [
        "I have no family video call tomorrow at 10 AM.",
        "I have a family video call tomorrow at 10 AM. Keep this private.",
        "Dad has a family video call tomorrow at 10 AM.",
        "I have a family video call tomorrow.",
        "Remind me to prepare tomorrow at 10 AM.",
    ]:
        assert ask(ambiguous).candidate is None
