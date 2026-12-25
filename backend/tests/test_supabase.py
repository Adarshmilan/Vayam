"""Auth checks with a simulated Supabase service and no network or real keys."""

import asyncio
from functools import partial
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from fastapi import HTTPException

from app.auth import current_user
from app.database import Settings, connect, initialize, transaction
from app.models import Profile


@pytest.fixture
def settings(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    return Settings(
        _env_file=None,
        demo_mode=False,
        supabase_url="https://project.invalid/",
        supabase_anon_key="sb_publishable_fixture",
        sarvam_api_key=None,
    )


def test_signed_in_database_defaults(settings):
    assert settings.database_url == "sqlite:///./vayam-auth.db"
    assert Settings(_env_file=None, demo_mode=True).database_url == "sqlite:///./family.db"


@pytest.mark.parametrize(
    ("host", "options", "expected"),
    [
        ("db.project.supabase.co", "", "require"),
        ("region.pooler.supabase.com", "?sslmode=prefer", "require"),
        ("db.project.supabase.co", "?sslmode=verify-full", "verify-full"),
    ],
)
def test_supabase_database_requires_tls(settings, host, options, expected):
    settings.database_url = f"postgresql://postgres@{host}:5432/postgres{options}"
    engine = connect(settings)
    try:
        assert engine.url.query["sslmode"] == expected
        assert engine.get_execution_options()["schema_translate_map"] == {None: "vayam"}
    finally:
        engine.dispose()


def test_session_verification_and_profile_isolation(settings, tmp_path):
    settings.database_url = f"sqlite:///{tmp_path}/signed-in.db"
    db = connect(settings)
    initialize(db, demo=False)
    request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(settings=settings)))
    sent = []

    def answer(req):
        assert str(req.url) == "https://project.invalid/auth/v1/user"
        assert req.headers["apikey"] == "sb_publishable_fixture"
        sent.append(req.headers["Authorization"])
        if sent[-1] != "Bearer valid-session":
            return httpx.Response(401)
        return httpx.Response(200, json={"id": "user-id", "user_metadata": {"name": "Asha"}})

    def lookup(session, token=None):
        return asyncio.run(
            current_user(request, session, x_demo_user="adarsh", authorization=token)
        )

    try:
        with (
            patch(
                "app.auth.httpx.AsyncClient",
                partial(httpx.AsyncClient, transport=httpx.MockTransport(answer)),
            ),
            transaction(db) as session,
        ):
            for token in (None, "Bearer expired-session"):
                with pytest.raises(HTTPException) as error:
                    lookup(session, token)
                assert error.value.status_code == 401
            assert session.get(Profile, "adarsh") is None
            profile = lookup(session, "Bearer valid-session")
            assert (profile.id, profile.name, profile.family_id) == ("user-id", "Asha", None)
            assert not profile.demo
            assert sent == ["Bearer expired-session", "Bearer valid-session"]
    finally:
        db.dispose()
