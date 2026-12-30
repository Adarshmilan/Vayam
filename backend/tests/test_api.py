"""End-to-end requests with a fresh SQLite database, without any real service calls."""

from datetime import timedelta
from unittest.mock import AsyncMock

import httpx
import pytest
from sqlalchemy import select

from app import auth
from app.database import Settings, transaction
from app.main import create_app
from app.models import ConsentLog, Nudge, Profile, now
from app.scheduler import deliver, in_quiet_hours, process_jobs

pytestmark = pytest.mark.anyio


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
def app(tmp_path):
    return create_app(
        Settings(
            _env_file=None,
            database_url=f"sqlite:///{tmp_path}/demo.db",
            demo_mode=True,
            sarvam_api_key=None,
        )
    )


@pytest.fixture
async def api(app):
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://test/api/"
        ) as client,
    ):

        async def call(path="state", user="adarsh", data=None, method="GET", status=None):
            response = await client.request(method, path, headers={"X-Demo-User": user}, json=data)
            if status:
                assert response.status_code == status, response.text
            else:
                assert response.is_success, response.text
            if response.content:
                return response.json()

        yield call


@pytest.mark.parametrize(
    "language, memory, event",
    [
        ("bn", "কথা বলুন", "শুভেচ্ছা"),
        ("gu", "વાત કરો", "શુભેચ્છા"),
        ("kn", "ಮಾತನಾಡಿ", "ಶುಭ"),
        ("ml", "സംസാരിക്കൂ", "ആശംസകൾ"),
        ("or", "କଥା ହୁଅନ୍ତୁ", "ଶୁଭେଚ୍ଛା"),
        ("pa", "ਗੱਲ ਕਰੋ", "ਸ਼ੁਭਕਾਮਨਾਵਾਂ"),
    ],
)
async def test_profile_language_updates_family_suggestions(api, language, memory, event):
    await api("me", "adarsh", {"language": language}, "PATCH")
    state = await api()
    assert state["me"]["language"] == language
    assert memory in state["inbox"][0]["text"]
    assert event in state["inbox"][1]["text"]
    assert (await api(user="grandpa"))["me"]["language"] == "hi"


async def test_demo_start(api):
    assert await api("health") == {"status": "ok", "database": "sqlite"}
    config = await api("config")
    assert config["demo"] and not config["sarvam"]
    assert len(config["profiles"]) == 7
    state = await api()
    assert [member["id"] for member in state["members"]] == [
        "adarsh",
        "grandpa",
        "dad",
        "mom",
        "arpan",
    ]
    assert [nudge["kind"] for nudge in state["inbox"]] == ["memory", "event"]
    assert len(state["items"]) == 8
    arpan = await api(user="arpan")
    assert arpan["me"]["name"] == "Arpan"
    assert arpan["family"] == state["family"]
    assert not arpan["reminders"]
    assert {r["text"] for r in state["reminders"]} == {
        "Call Grandpa",
        "Scan the old family photos",
        "Ask Mom for her mango pickle recipe",
    }
    assert not (await api(user="dad"))["reminders"]
    assert "quiet_start" not in state["members"][0]
    assert (await api(user="priya"))["family"] is None
    await api(user="missing", status=401)


async def test_private_to_targeted_sharing_then_revoke(api):
    await api("me", "grandpa", {"quiet_start": "00:00", "quiet_end": "00:00"}, "PATCH")
    text = "I have a family video call tomorrow at 10 AM. Everyone will bring an old photo."
    reply = await api("chat", "adarsh", {"text": text}, "POST")
    pk = reply["item_id"]
    state = await api()
    assert [entry["role"] for entry in state["messages"]] == ["user", "assistant"]
    item = state["items"][0]
    assert item["id"] == pk and item["status"] == "draft"
    assert pk not in str(await api(user="grandpa"))
    await api(f"items/{pk}/private", method="POST")
    assert pk not in str(await api(user="grandpa"))

    body = {
        "summary": item["summary"],
        "subject_id": "adarsh",
        "recipient_ids": ["grandpa"],
        "event_time": (now() + timedelta(hours=12)).isoformat(),
    }
    await api(f"items/{pk}/share", "adarsh", body, "POST")
    grandpa = await api(user="grandpa")
    assert not grandpa["messages"] and not grandpa["reminders"]
    assert pk in str(grandpa["items"]) and text not in str(grandpa)
    nudge = next(n for n in grandpa["inbox"] if n["item_id"] == pk)
    assert "वीडियो कॉल" in nudge["text"]
    assert pk not in str(await api(user="dad"))
    await api(f"items/{pk}/share", "adarsh", body, "POST", 409)
    await api(f"items/{pk}/revoke", "grandpa", method="POST", status=404)
    await api(f"items/{pk}/revoke", "adarsh", method="POST")
    assert pk not in str(await api(user="grandpa"))
    await api(f"inbox/{nudge['id']}/read", "grandpa", method="POST", status=404)
    await api("messages", method="DELETE")
    assert not (await api())["messages"]
    await api(f"items/{pk}", method="DELETE")
    assert pk not in str(await api())


async def test_subject_must_approve_and_can_revoke(api, app):
    source = {"summary": "A story about a school play", "subject_id": "mom"}
    pk = (await api("items", "dad", {**source, "kind": "memory"}, "POST"))["id"]
    assert pk not in str(await api(user="mom"))
    path = f"items/{pk}"
    body = {**source, "recipient_ids": ["adarsh"]}
    await api(path + "/share", "dad", body, "POST")
    assert pk not in str(await api())
    assert (await api(user="mom"))["items"][0]["status"] == "pending"
    await api(path + "/approve", "dad", method="POST", status=403)
    await api(path + "/approve", "adarsh", method="POST", status=404)
    await api(path + "/decline", "mom", method="POST")
    assert pk not in str(await api())
    await api(path + "/share", "dad", body, "POST")
    await api(path + "/approve", "mom", method="POST")
    assert pk in str((await api())["items"])
    await api(path + "/revoke", "mom", method="POST")
    assert pk not in str(await api())
    with transaction(app.state.engine) as db:
        actions = db.scalars(select(ConsentLog.action).order_by(ConsentLog.created_at)).all()
        assert list(actions) == ["share", "decline", "share", "approve", "revoke"]
        assert not db.scalar(select(Nudge).where(Nudge.item_id == pk))


async def test_create_join_and_prevent_cross_family_sharing(api):
    code = (await api("invites", method="POST"))["code"]
    join = {"code": code.lower(), "relation": "Cousin"}
    await api("join", "priya", join, "POST")
    assert not (await api(user="priya"))["items"]
    await api("join", "arjun", join, "POST", 404)
    await api("families", "arjun", {"name": "New family", "relation": "Son"}, "POST")
    await api("join", "arjun", join, "POST", 409)
    fields = {"summary": "Our story", "subject_id": "adarsh"}
    pk = (await api("items", "adarsh", {**fields, "kind": "memory"}, "POST"))["id"]
    for recipients in ([], ["adarsh"], ["mom", "arjun"]):
        body = {**fields, "recipient_ids": recipients}
        await api(f"items/{pk}/share", "adarsh", body, "POST", 422)
    await api(f"items/{pk}", "arjun", method="DELETE", status=404)
    assert pk not in str(await api(user="arjun"))


async def test_reminders_are_personal_and_checkins_are_opt_in(api, app):
    prefs = {"quiet_start": "00:00", "quiet_end": "00:00", "checkin_time": "00:00"}
    await api("me", "mom", prefs, "PATCH")
    await api("chat", "mom", {"text": "Remind me to call home tomorrow at 6 PM."}, "POST")
    assert len((await api(user="mom"))["reminders"]) == 1
    data = {"text": "Take a break", "due_at": now().isoformat()}
    pk = (await api("reminders", "mom", data, "POST"))["id"]
    process_jobs(app.state.engine)
    assert [n["kind"] for n in (await api(user="mom"))["inbox"]] == ["reminder"]
    await api(f"reminders/{pk}", "dad", {"done": True}, "PATCH", 404)
    await api(f"reminders/{pk}", "mom", {"done": True}, "PATCH")
    assert not (await api(user="mom"))["inbox"]
    await api(f"reminders/{pk}", "mom", method="DELETE")
    await api("me", "mom", {"checkins": True}, "PATCH")
    for _ in range(2):
        process_jobs(app.state.engine)
        assert [n["kind"] for n in (await api(user="mom"))["inbox"]] == ["checkin"]
    await api("me", "mom", {"checkins": False}, "PATCH")
    assert not (await api(user="mom"))["inbox"]


async def test_quiet_hours_snooze_feedback_and_mute(api, app):
    job = (await api())["inbox"][0]
    path = f"inbox/{job['id']}"
    await api(path + "/read", "dad", method="POST", status=404)
    for action in ["read", "useful", "connected", "snooze"]:
        await api(path + "/" + action, method="POST")
    assert job["id"] not in str((await api())["inbox"])
    with transaction(app.state.engine) as db:
        record = db.get(Nudge, job["id"])
        assert record.useful and record.connected and not record.read
        me = db.get(Profile, "adarsh")
        assert in_quiet_hours(me, "23:00")
        assert in_quiet_hours(me, "05:00")
        assert not in_quiet_hours(me, "08:00")
        me.quiet_start = me.quiet_end
        deliver(db, me, now() + timedelta(hours=2))
    await api(path + "/mute", method="POST")
    assert job["person_id"] in (await api())["me"]["muted_ids"]
    assert job["id"] not in str((await api())["inbox"])
    await api("me", "adarsh", {"muted_ids": []}, "PATCH")
    await api(path + "/dismiss", method="POST")
    assert job["id"] not in str((await api())["inbox"])


async def test_hosted_mode_ignores_demo_headers(tmp_path, monkeypatch):
    app = create_app(
        Settings(
            _env_file=None,
            database_url=f"sqlite:///{tmp_path}/hosted.db",
            demo_mode=False,
            supabase_url="https://example.invalid",
            supabase_anon_key="placeholder",
            sarvam_api_key=None,
        )
    )
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test/api/",
            headers={"X-Demo-User": "adarsh"},
        ) as client,
    ):
        assert not (await client.get("config")).json()["profiles"]
        assert (await client.get("state")).status_code == 401
        monkeypatch.setattr(
            auth,
            "authenticated_user",
            AsyncMock(return_value={"id": "verified", "user_metadata": {"name": "Rohan"}}),
        )
        state = (await client.get("state")).json()
        assert state["me"]["id"] == "verified" and state["family"] is None
        assert not state["items"] and not state["inbox"]


async def test_reject_bad_inputs_and_missing_voice_credentials(api):
    for body in [
        {"language": None},
        {"quiet_start": "24:30"},
        {"timezone": "bad/zone"},
        {"family_id": "other"},
    ]:
        await api("me", "dad", body, "PATCH", 422)
    await api("reminders", "mom", {"text": "Walk", "due_at": "2030-08-02T10:00:00"}, "POST", 422)
    error = await api("speak", "mom", {"text": "Testing"}, "POST", 502)
    assert "key" in error["detail"].lower()


async def test_private_edits_visible_only_to_author(api):
    fields = {"summary": "Career plans", "subject_id": "adarsh", "event_time": None}
    pk = (await api("items", "adarsh", {**fields, "kind": "event"}, "POST"))["id"]
    changes = {
        "summary": "A new role",
        "subject_id": "mom",
        "event_time": (now() + timedelta(days=2)).isoformat(),
    }
    await api(f"items/{pk}/private", "adarsh", changes, "POST")
    item = (await api())["items"][0]
    assert item["summary"] == changes["summary"] and item["subject_id"] == "mom"
    assert item["event_time"] and item["status"] == "private"
    assert pk not in str(await api(user="mom"))
    await api(f"items/{pk}/private", "mom", changes, "POST", 404)
    await api(f"items/{pk}/private", "adarsh", {**changes, "subject_id": "priya"}, "POST", 422)
    await api(f"items/{pk}/share", "adarsh", {**changes, "recipient_ids": ["dad"]}, "POST")
    await api(f"items/{pk}/private", "adarsh", fields, "POST", 409)


async def test_after_event_and_overnight_checkin(api, app):
    item = next(i for i in (await api())["items"] if i["kind"] == "event")
    with transaction(app.state.engine) as db:
        after = db.scalar(select(Nudge).where(Nudge.item_id == item["id"], Nudge.phase == "after"))
        me = db.get(Profile, "adarsh")
        me.quiet_start = me.quiet_end
        deliver(db, me, after.due_at)
        assert after.delivered_at is not None

        dad = db.get(Profile, "dad")
        dad.timezone = "UTC"
        dad.checkins = True
        dad.checkin_time = "23:00"
        morning = now().replace(hour=7, minute=0, second=0)
        checkin = select(Nudge).where(Nudge.user_id == "dad", Nudge.kind == "checkin")
        deliver(db, dad, morning - timedelta(minutes=1))
        assert db.scalar(checkin) is None
        deliver(db, dad, morning)
        assert db.scalar(checkin).delivered_at == morning


async def test_shared_login_uses_one_budget_separate_from_other_users_and_guests(
    api, app, monkeypatch
):
    from app.ai import Reply

    settings = app.state.settings
    settings.demo_mode = False
    settings.guest_chat_per_hour = settings.account_chat_per_hour = 1
    settings.account_media_per_hour = 1
    identity = AsyncMock(return_value={"id": "tester"})
    monkeypatch.setattr(auth, "authenticated_user", identity)
    clock = [100.0]
    monkeypatch.setattr("app.usage.monotonic", lambda: clock[0])
    app.state.ai = AsyncMock(enabled=True)
    app.state.ai.chat.return_value = Reply(reply="Hello")
    body = {"text": "Hello"}
    await api("chat", data=body, method="POST")
    # Switching a demo header cannot change the verified account's allowance.
    await api("chat", user="dad", data=body, method="POST", status=429)
    await api("demo/chat", data=body | {"language": "en", "timezone": "UTC"}, method="POST")
    identity.return_value = {"id": "another"}
    await api("chat", data=body, method="POST")
    identity.return_value = {"id": "tester"}
    await api("chat", data=body, method="POST", status=429)
    assert app.state.ai.chat.await_count == 3
    clock[0] += 3601
    await api("chat", data=body, method="POST")
    assert set(app.state.usage) == {("tester", "chat")}


async def test_missing_translation_budget_still_delivers_approved_summary(api, app, monkeypatch):
    app.state.settings.demo_mode = False
    app.state.settings.account_media_per_hour = 0
    app.state.ai = AsyncMock(enabled=True)
    identity = AsyncMock(return_value={"id": "sender"})
    monkeypatch.setattr(auth, "authenticated_user", identity)
    await api("families", data={"name": "Test family", "relation": "Son"}, method="POST")
    code = (await api("invites", method="POST"))["code"]
    identity.return_value = {"id": "recipient"}
    await api("join", data={"code": code, "relation": "Dad"}, method="POST")
    await api(
        "me", data={"language": "hi", "quiet_start": "00:00", "quiet_end": "00:00"}, method="PATCH"
    )
    identity.return_value = {"id": "sender"}
    fields = {"summary": "Old photos", "subject_id": "sender"}
    pk = (await api("items", data=fields | {"kind": "memory"}, method="POST"))["id"]
    await api(f"items/{pk}/share", data=fields | {"recipient_ids": ["recipient"]}, method="POST")
    await api("speak", data={"text": "Hello"}, method="POST", status=429)
    app.state.ai.translate.assert_not_awaited()
    app.state.ai.speak.assert_not_awaited()
    identity.return_value = {"id": "recipient"}
    assert "Old photos" in (await api())["inbox"][0]["text"]


async def test_guest_media_is_stateless_and_separately_limited(api, app):
    app.state.settings.demo_mode = False
    app.state.ai = AsyncMock(enabled=True)
    app.state.ai.translate.return_value = "नमस्ते"
    app.state.ai.speak.return_value = b"RIFF"
    app.state.ai.transcribe.return_value = "Hello"
    body = {"language": "hi", "text": "Hello"}
    await api("demo/translate", data=body, method="POST", status=503)
    app.state.settings.guest_media_per_hour = 3
    assert (await api("config"))["guest_media"]
    await api("demo/translate", data=body | {"language": "xyz"}, method="POST", status=422)
    await api("speak", data={"text": "hello"}, method="POST", status=401)
    assert (await api("demo/translate", data=body, method="POST"))["text"] == "नमस्ते"
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://test/api/demo/"
    ) as client:
        assert (await client.post("speak", json=body)).content == b"RIFF"
        transcript = await client.post(
            "transcribe?language=en", files={"file": ("test.wav", b"fake", "audio/wav")}
        )
        assert transcript.json() == {"text": "Hello"}
    app.state.ai.transcribe.assert_awaited_once_with(b"fake", "audio/wav", "en")
    await api("demo/translate", data=body, method="POST", status=429)
    app.state.ai.translate.assert_awaited_once_with("Hello", "hi")


async def test_guest_chat_has_no_account_or_database_access(api, app):
    from app.ai import Reply

    app.state.ai = AsyncMock(enabled=True)
    app.state.ai.chat.return_value = Reply(reply="Ask her about a favourite song.")
    turn = {"role": "user", "content": "My grandmother loves music."}
    body = {
        "text": "What can I ask her?",
        "language": "en",
        "timezone": "Asia/Kolkata",
        "history": [turn],
        "elder": True,
    }
    await api("demo/chat", data=body, method="POST", status=503)
    app.state.settings.guest_chat_per_hour = 1
    for invalid in [
        {"history": [turn] * 5},
        {"history": [{**turn, "role": "system"}]},
        {"text": "a" * 1001},
        {"timezone": "invalid"},
        {"user_id": "grandpa"},
    ]:
        await api("demo/chat", data=body | invalid, method="POST", status=422)
    # A hosted guest can ask a question without providing a real or demo identity.
    app.state.settings.demo_mode = False
    await api("chat", data={"text": "hello"}, method="POST", status=401)
    answer = await api("demo/chat", data=body, method="POST")
    assert answer == {"reply": "Ask her about a favourite song.", "candidate": None}
    assert app.state.ai.chat.await_args.kwargs["history"] == [turn]
    assert app.state.ai.chat.await_args.kwargs["elder"]
    await api("demo/chat", data=body, method="POST", status=429)
    assert app.state.ai.chat.await_count == 1
    app.state.settings.demo_mode = True
    assert (await api())["messages"] == []
