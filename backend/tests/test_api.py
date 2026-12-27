"""Exercise the API with disposable in-memory storage and no external requests."""

from datetime import timedelta
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.pool import StaticPool

from app import auth
from app.database import transaction
from app.models import Base, ConsentLog, Nudge, Profile, now
from app.proposals import Proposal, Reply
from app.scheduler import deliver, process_jobs


@pytest.fixture
def client(monkeypatch):
    # Import with test settings, so pytest also works on a checkout with no .env.
    monkeypatch.setenv("SUPABASE_URL", "https://test.invalid")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "test-key")
    monkeypatch.setenv("DATABASE_URL", "postgresql://test.invalid/postgres")
    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    from app import main

    # Use one temporary connection for the test client and its request threads.
    engine = create_engine(
        "sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False}
    )
    Base.metadata.create_all(engine)
    monkeypatch.setattr(main, "connect", lambda settings: engine)

    async def verify(settings, authorization):
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(401)
        return {"id": authorization.split()[1]}

    monkeypatch.setattr(auth, "authenticated_user", verify)
    app = main.create_app()
    app.state.ai.chat = AsyncMock(side_effect=AssertionError("Unexpected chat request"))
    app.state.ai.translate = AsyncMock(return_value="यात्रा")
    with TestClient(app) as client:
        yield client


def token(user):
    return {"Authorization": f"Bearer {user}"}


<<<<<<< HEAD
def state(client, user):
    result = client.get("/api/state", headers=token(user))
    assert result.is_success, result.text
    return result.json()
=======
async def test_bengali_profile_renders_family_suggestions(api):
    await api("me", "adarsh", {"language": "bn"}, "PATCH")
    state = await api()
    assert state["me"]["language"] == "bn"
    assert "কথা বলুন" in state["inbox"][0]["text"]
    assert "শুভেচ্ছা" in state["inbox"][1]["text"]
    assert (await api(user="grandpa"))["me"]["language"] == "hi"


async def test_demo_start(api):
    assert await api("health") == {"status": "ok", "database": "sqlite"}
    config = await api("config")
    assert config["demo"] and not config["sarvam"]
    assert len(config["profiles"]) == 6
    state = await api()
    assert [member["id"] for member in state["members"]] == ["adarsh", "grandpa", "dad", "mom"]
    assert [nudge["kind"] for nudge in state["inbox"]] == ["memory", "event"]
    assert len(state["items"]) == 5
    assert len(state["reminders"]) == 1
    assert "quiet_start" not in state["members"][0]
    assert (await api(user="priya"))["family"] is None
    await api(user="missing", status=401)
>>>>>>> 9124f299151dd9c9e2a43fd17d9fddc928a59ff1


def post(client, user, path, data=None, status=200):
    response = client.post(f"/api/{path}", json=data, headers=token(user))
    assert response.status_code == status, response.text
    if response.content:
        return response.json()


def household(client, owner, *others):
    post(client, owner, "families", {"name": "Home", "relation": "Member"})
    for user in others:
        code = post(client, owner, "invites")["code"]
        post(client, user, "join", {"code": code, "relation": "Member"}, 204)


def test_empty_start_and_first_sign_in(client):
    assert client.get("/api/config").json() == {"demo": False, "profiles": [], "sarvam": True}
    assert client.get("/api/health").is_success
    assert client.get("/api/state", headers={"X-Demo-User": "a"}).status_code == 401
    with transaction(client.app.state.engine) as db:
        for table in Base.metadata.sorted_tables:
            assert db.scalar(select(1).select_from(table)) is None
    view = state(client, "a")
    assert view["family"] is None and len(view["members"]) == 1
    assert not any(view[key] for key in ("messages", "reminders", "inbox", "items"))
    assert state(client, "a") == view


def test_one_use_invite_and_family_boundaries(client):
    household(client, "a")
    code = post(client, "a", "invites")["code"]
    join = {"code": code.lower(), "relation": "Sibling"}
    post(client, "b", "join", join, 204)
    post(client, "c", "join", join, 404)
    household(client, "c")
    post(client, "c", "join", join, 409)
    assert len(state(client, "b")["members"]) == 2
    fields = {"subject_id": "a", "summary": "Trip"}
    pk = post(client, "a", "items", {**fields, "kind": "memory"})["id"]
    for audience in ([], ["a"], ["b", "c"]):
        post(client, "a", f"items/{pk}/share", {**fields, "recipient_ids": audience}, 422)
    assert client.delete(f"/api/items/{pk}", headers=token("c")).status_code == 404


def test_chat_event_requires_sharing_and_can_be_revoked(client):
    household(client, "a", "b", "c")
    prefs = {"language": "hi", "quiet_start": "00:00", "quiet_end": "00:00"}
    assert client.patch("/api/me", headers=token("b"), json=prefs).is_success
    date = now() + timedelta(hours=8)
    event = Proposal(
        kind="event", summary="Vacation", subject=None, event_time=date, when="in 8 hours"
    )
    client.app.state.ai.chat.side_effect = [Reply("Enjoy!", event)]
    pk = post(client, "a", "chat", {"text": "My vacation starts in 8 hours."})["item_id"]
    mine = state(client, "a")
    assert mine["items"][0]["status"] == "draft" and not mine["reminders"]
    assert len(mine["messages"]) == 2
    post(client, "a", f"items/{pk}/private")
    assert not state(client, "b")["items"]
    data = {
        "subject_id": "a",
        "summary": "Trip",
        "recipient_ids": ["b"],
        "event_time": date.isoformat(),
    }
    post(client, "a", f"items/{pk}/share", data)
    view = state(client, "b")
    assert not view["messages"] and "यात्रा" in view["inbox"][0]["text"]
    assert not state(client, "c")["items"]
    post(client, "b", f"items/{pk}/revoke", status=404)
    post(client, "a", f"items/{pk}/revoke")
    assert not state(client, "b")["inbox"] and not state(client, "b")["items"]
    assert client.delete("/api/messages", headers=token("a")).is_success
    assert not state(client, "a")["messages"]


def test_subject_approval_and_audit(client):
    household(client, "a", "b", "c")
    fields = {"subject_id": "b", "summary": "School play"}
    pk = post(client, "a", "items", {**fields, "kind": "memory"})["id"]
    path = f"items/{pk}"
    body = {**fields, "recipient_ids": ["c"]}
    post(client, "a", path + "/share", body)
    assert not state(client, "c")["items"]
    assert state(client, "b")["items"][0]["status"] == "pending"
    post(client, "a", path + "/approve", status=403)
    post(client, "b", path + "/decline")
    post(client, "a", path + "/share", body)
    post(client, "b", path + "/approve")
    assert state(client, "c")["items"][0]["id"] == pk
    post(client, "b", path + "/revoke")
    assert not state(client, "c")["items"]
    with transaction(client.app.state.engine) as db:
        actions = db.scalars(select(ConsentLog.action).order_by(ConsentLog.created_at)).all()
        assert actions == ["share", "decline", "share", "approve", "revoke"]
        assert db.scalar(select(Nudge)) is None


def test_personal_reminders_and_checkins(client):
    household(client, "a", "b")
    prefs = {"quiet_start": "00:00", "quiet_end": "00:00", "checkin_time": "00:00"}
    client.patch("/api/me", headers=token("a"), json=prefs)
    task = Proposal(kind="reminder", summary="Pack", subject=None, event_time=now(), when="now")
    client.app.state.ai.chat.side_effect = [Reply("Okay", task)]
    post(client, "a", "chat", {"text": "Remind me to pack."})
    mine = state(client, "a")
    pk = mine["reminders"][0]["id"]
    assert mine["inbox"][0]["kind"] == "reminder" and not mine["items"]
    assert not state(client, "b")["reminders"]
    url = f"/api/reminders/{pk}"
    assert client.patch(url, headers=token("b"), json={"done": True}).status_code == 404
    assert client.patch(url, headers=token("a"), json={"done": True}).is_success
    assert not state(client, "a")["inbox"]
    client.patch("/api/me", headers=token("a"), json={"checkins": True})
    for _ in range(2):
        process_jobs(client.app.state.engine)
        assert [job["kind"] for job in state(client, "a")["inbox"]] == ["checkin"]
    client.patch("/api/me", headers=token("a"), json={"checkins": False})
    assert not state(client, "a")["inbox"]


def test_quiet_hours_and_feedback(client):
    household(client, "a", "b")
    fields = {
        "subject_id": "a",
        "summary": "Trip",
        "event_time": (now() + timedelta(hours=1)).isoformat(),
    }
    pk = post(client, "a", "items", {**fields, "kind": "event"})["id"]
    post(client, "a", f"items/{pk}/share", {**fields, "recipient_ids": ["b"]})
    with transaction(client.app.state.engine) as db:
        user = db.get(Profile, "b")
        user.timezone = "UTC"
        after = db.scalar(select(Nudge).where(Nudge.phase == "after"))
        day = now() + timedelta(days=1)
        deliver(db, user, day.replace(hour=5))
        assert after.delivered_at is None
        deliver(db, user, day.replace(hour=12))
        assert after.delivered_at is not None
        path = f"inbox/{after.id}/"
    post(client, "a", path + "read", status=404)
    for action in ["useful", "connected", "mute", "snooze"]:
        post(client, "b", path + action, status=204)
    with transaction(client.app.state.engine) as db:
        job = db.scalar(select(Nudge).where(Nudge.phase == "after"))
        assert job.useful and job.connected and not job.read
        assert "a" in db.get(Profile, "b").muted_ids
