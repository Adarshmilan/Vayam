"""Supabase connection and session checks with no network access."""

import asyncio
from functools import partial

import httpx
import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from app.auth import authenticated_user
from app.database import Settings, connect


@pytest.fixture
def settings():
    return Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co/",
        supabase_anon_key="test-key",
        database_url="postgresql://postgres@db.example.supabase.co/postgres",
    )


def test_database_is_required(settings, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, supabase_url=settings.supabase_url, supabase_anon_key="key")
    settings.database_url = "sqlite://"
    with pytest.raises(ValueError, match="PostgreSQL"):
        connect(settings)


@pytest.mark.parametrize(
    "sslmode,expected", [("prefer", "require"), ("verify-full", "verify-full")]
)
def test_connection(settings, sslmode, expected):
    settings.database_url += "?sslmode=" + sslmode
    engine = connect(settings)
    assert engine.url.query["sslmode"] == expected
    assert engine.get_execution_options()["schema_translate_map"] == {None: "vayam"}
    engine.dispose()


def test_session_verification(settings, monkeypatch):
    def answer(request):
        assert str(request.url) == "https://example.supabase.co/auth/v1/user"
        assert request.headers["apikey"] == "test-key"
        if request.headers["Authorization"] == "Bearer valid":
            return httpx.Response(200, json={"id": "member"})
        return httpx.Response(401)

    monkeypatch.setattr(
        httpx, "AsyncClient", partial(httpx.AsyncClient, transport=httpx.MockTransport(answer))
    )
    for header in (None, "Bearer expired", "invalid"):
        with pytest.raises(HTTPException) as error:
            asyncio.run(authenticated_user(settings, header))
        assert error.value.status_code == 401
    assert asyncio.run(authenticated_user(settings, "Bearer valid")) == {"id": "member"}
