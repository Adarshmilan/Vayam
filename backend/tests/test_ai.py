"""Check Sarvam requests and validate its responses without using a real key."""

import asyncio
import base64
import json
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import httpx
import pytest

from app.ai import AIError, Sarvam
from app.proposals import Completion, Proposal, validate_proposal

NOW = datetime(2026, 12, 31, 11, 35, tzinfo=ZoneInfo("Asia/Kolkata"))
NEXT = datetime(2027, 1, 1, 10, tzinfo=NOW.tzinfo)
INTERVIEW = "I have my first job interview tomorrow at 10 AM. Help me prepare."


def test_no_credentials_do_not_record_or_upload_audio():
    client = Sarvam("  ", transport=httpx.MockTransport(lambda _: pytest.fail("Network request")))
    assert not client.enabled
    with pytest.raises(AIError):
        asyncio.run(client.chat("Hi", "en"))
    with pytest.raises(AIError):
        asyncio.run(client.translate("Hi", "hi"))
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
    ],
)
def test_regional_languages(language, name, code):
    def handle(request):
        if request.url.path == "/speech-to-text":
            assert code.encode() in request.content
            return httpx.Response(200, json={"transcript": "ok"})
        body = json.loads(request.content)
        if request.url.path == "/translate":
            assert body["target_language_code"] == code
            return httpx.Response(200, json={"translated_text": "ok"})
        assert f"Reply in {name}" in body["messages"][0]["content"]
        message = {"content": json.dumps({"reply": "ok", "candidate": None})}
        return httpx.Response(200, json={"choices": [{"message": message}]})

    client = provider(handle)
    assert asyncio.run(client.chat("hello", language, now=NOW)).reply == "ok"
    assert asyncio.run(client.translate("hello", language)) == "ok"
    assert asyncio.run(client.transcribe(b"audio", "audio/webm", language)) == "ok"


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
                "summary": "First job interview",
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
            INTERVIEW,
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


def proposal(text, *, kind="event", when="tomorrow at 10 AM", at=NEXT, subject=None, members=None):
    item = Proposal(kind=kind, summary="Trip", subject=subject, when=when, event_time=at)
    return validate_proposal(
        Completion(reply="Okay", candidate=item), text, NOW, members or {}, False
    )


def test_vacation_is_not_an_automatic_reminder():
    text = "I have to go for a vacation"
    assert proposal(text).candidate is None
    assert proposal(text, kind="reminder").candidate is None
    assert proposal("My vacation starts tomorrow at 10 AM").candidate.kind == "event"
    assert (
        proposal("Remind me to pack tomorrow at 10 AM", kind="reminder").candidate.kind
        == "reminder"
    )


@pytest.mark.parametrize(
    "words,at",
    [
        ("tomorrow at 10 AM", NEXT),
        ("कल सुबह 10 बजे", NEXT),
        ("in 10 minutes", NOW + timedelta(minutes=10)),
        ("2027-01-01 10:00", NEXT),
    ],
)
def test_future_time_must_match_text(words, at):
    assert proposal(words, when=words, at=at).candidate.event_time == at
    assert proposal(words, when=words, at=at + timedelta(hours=1)).candidate is None
    assert proposal(words, when=words, at=NOW).candidate is None


def test_no_guessing_subject_or_sharing_intent():
    text = "Sam has a trip tomorrow at 10 AM"
    assert proposal(text, subject="Sam", members={"a": "Sam"}).subject_id == "a"
    assert proposal(text, subject="Sam", members={"a": "Sam", "b": "Sam"}).candidate is None
    assert proposal(text, subject="Sam").candidate is None
    assert proposal("Maybe tomorrow at 10 AM").candidate is None
    assert proposal("Trip tomorrow at 10 AM. Keep this private.").candidate is None


def test_no_fake_event_when_sarvam_does_not_propose_one():
    content = json.dumps({"reply": "When?", "candidate": None})
    response = {"choices": [{"message": {"content": content}}]}
    client = provider(lambda _: httpx.Response(200, json=response))
    assert asyncio.run(client.chat(INTERVIEW, "en", now=NOW)).candidate is None
