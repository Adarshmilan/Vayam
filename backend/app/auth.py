"""The demo identity header is accepted exclusively on a local demo database."""

from collections.abc import Iterator
from typing import Annotated

import httpx
from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .database import Settings, transaction
from .models import Profile


def get_session(request: Request) -> Iterator[Session]:
    with transaction(request.app.state.engine) as session:
        yield session


DB = Annotated[Session, Depends(get_session, scope="function")]


async def authenticated_user(settings: Settings, authorization: str | None) -> dict:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Sign in first")
    # Ask the project's Auth service to verify the access token on every request.
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"},
            )
            if response.status_code in {400, 401, 403}:
                raise HTTPException(401, "Your session has expired. Please sign in again.")
            response.raise_for_status()
            user = response.json()
            if not user.get("id"):
                raise HTTPException(401, "Sign in first")
            return user
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(503, "Sign-in service unavailable") from exc


async def current_user(
    request: Request,
    db: DB,
    x_demo_user: Annotated[str | None, Header()] = None,
    authorization: Annotated[str | None, Header()] = None,
) -> Profile:
    settings = request.app.state.settings
    if settings.demo_mode:
        profile = db.get(Profile, x_demo_user or "adarsh")
        if not profile or not profile.demo:
            raise HTTPException(401, "Choose a demo profile")
        return profile

    user = await authenticated_user(settings, authorization)
    profile = db.get(Profile, user["id"])
    if profile is None:
        metadata = user.get("user_metadata") or {}
        name = metadata.get("name") or (user.get("email") or "").partition("@")[0]
        profile = Profile(id=user["id"], name=str(name or "Member").strip()[:80] or "Member")
        # Two new tabs can race on the first authenticated request.
        try:
            with db.begin_nested():
                db.add(profile)
        except IntegrityError:
            profile = db.get(Profile, user["id"])
            if profile is None:
                raise
    if profile.demo:
        raise HTTPException(403, "Demo profiles are disabled")
    return profile


User = Annotated[Profile, Depends(current_user, scope="function")]


def household(db: Session, me: Profile) -> list[Profile]:
    if me.family_id is None:
        return [me]
    return list(
        db.scalars(
            select(Profile).where(Profile.family_id == me.family_id).order_by(Profile.created_at)
        )
    )
