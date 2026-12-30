"""Exchange the workspace key for a signed-in or rate-limited guest session."""

from urllib.parse import quote, urlsplit

import httpx
from fastapi import APIRouter, HTTPException, Request

from .auth import User
from .database import Settings
from .guest_limits import reserve

router = APIRouter(tags=["Live voice"])


@router.get("/voice/orgs/vayam/workspaces/vayam/apps/vayam/url")
async def voice_session(request: Request, me: User):
    """Only sign calls for the configured app. Never forward browser headers or query values."""
    settings = request.app.state.settings
    if me.demo or not settings.voice_enabled:
        raise HTTPException(403, "Live voice is unavailable.")
    return await issue_session(settings)


@router.get("/demo/voice/orgs/vayam/workspaces/vayam/apps/vayam/url")
async def guest_voice(request: Request):
    settings = request.app.state.settings
    reserve(request, "calls", settings.guest_calls_per_hour if settings.voice_enabled else 0)
    return await issue_session(settings)


async def issue_session(settings: Settings):
    org, workspace, app = (
        quote(value.strip(), safe="")
        for value in (
            settings.sarvam_voice_org_id,
            settings.sarvam_voice_workspace_id,
            settings.sarvam_voice_app_id,
        )
    )
    endpoint = (
        f"https://apps.sarvam.ai/api/app-runtime/orgs/{org}/workspaces/{workspace}/apps/{app}/url"
    )
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.get(
                endpoint,
                params={"interaction_type": "call"},
                headers={"X-API-Key": settings.sarvam_voice_api_key.strip()},
            )
            if response.status_code == 429:
                raise HTTPException(429, "Please wait before starting another call.")
            response.raise_for_status()
            data = response.json()
            url, reference = data["url"], data["reference_id"]
            if not isinstance(url, str) or not isinstance(reference, str) or not reference:
                raise ValueError
            parsed = urlsplit(url)
            if parsed.scheme != "wss" or not parsed.hostname or parsed.username:
                raise ValueError
            return {"url": url, "reference_id": reference}
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        raise HTTPException(502, "Unable to start a voice session.") from None
