"""Voice session tests never contact Sarvam or Supabase."""

import asyncio
from unittest.mock import AsyncMock, patch

import httpx

from app.auth import current_user
from app.database import Settings
from app.main import create_app
from app.models import Profile

PATH = "/api/voice/orgs/vayam/workspaces/vayam/apps/vayam/url"


def test_voice_proxy(tmp_path):
    settings = Settings(
        _env_file=None,
        demo_mode=False,
        database_url=f"sqlite:///{tmp_path}/voice.db",
        supabase_url="https://stub.invalid",
        supabase_anon_key="fixture",
        sarvam_voice_api_key="private-test-key",
        sarvam_voice_org_id="our-org",
        sarvam_voice_workspace_id="our-workspace",
        sarvam_voice_app_id="our-agent",
    )
    app = create_app(settings)

    async def run():
        async with (
            app.router.lifespan_context(app),
            httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test"
            ) as client,
        ):
            config = await client.get("/api/config")
            assert config.json()["voice_agent"] and "private-test-key" not in config.text
            assert (await client.get(PATH)).status_code == 401
            app.dependency_overrides[current_user] = lambda: Profile(id="member", demo=False)
            upstream = httpx.Request("GET", "https://apps.sarvam.ai")
            signed = {"url": "wss://voice.sarvam.ai/session?token=test", "reference_id": "ref"}
            get = AsyncMock(
                return_value=httpx.Response(
                    200, json={**signed, "extra": "secret"}, request=upstream
                )
            )
            with patch.object(httpx.AsyncClient, "get", get):
                res = await client.request(
                    "GET", PATH + "?version=42", headers={"X-API-Key": "ignored"}
                )
                assert res.json() == signed
                assert "no-store" in res.headers["cache-control"]
                get.assert_awaited_once_with(
                    "https://apps.sarvam.ai/api/app-runtime/orgs/our-org/workspaces/our-workspace/apps/our-agent/url",
                    params={"interaction_type": "call"},
                    headers={"X-API-Key": "private-test-key"},
                )
                get.return_value = httpx.Response(
                    200, json={"url": "http://bad", "reference_id": "test"}, request=upstream
                )
                assert (await client.request("GET", PATH)).status_code == 502
                assert (await client.request("GET", PATH)).status_code == 429
                guest = PATH.replace("/api/", "/api/demo/")
                assert (await client.request("GET", guest)).status_code == 503
                settings.guest_calls_per_hour = 1
                get.return_value = httpx.Response(200, json=signed, request=upstream)
                app.dependency_overrides.clear()
                assert (await client.request("GET", guest)).json() == signed
                assert (await client.request("GET", guest)).status_code == 429
                assert (await client.request("GET", PATH)).status_code == 401
                app.dependency_overrides[current_user] = lambda: Profile(id="member", demo=False)
                settings.sarvam_voice_app_id = None
                assert (await client.request("GET", PATH)).status_code == 403
                assert get.await_count == 3

    asyncio.run(run())
