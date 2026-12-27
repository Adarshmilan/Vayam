"""Verify the Supabase session and look up the signed-in member."""

from typing import Annotated

import httpx
from fastapi import Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .database import Settings, transaction
from .models import Profile


def get_session(request: Request):
    with transaction(request.app.state.engine) as session:
        yield session


DB = Annotated[Session, Depends(get_session, scope="function")]


async def authenticated_user(settings: Settings, authorization: str | None) -> dict:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(401, "Sign in first")
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(
                f"{settings.supabase_url.rstrip('/')}/auth/v1/user",
                headers={"apikey": settings.supabase_anon_key, "Authorization": authorization},
            )
        if response.status_code in (400, 401, 403):
            raise HTTPException(401, "Please sign in again")
        response.raise_for_status()
        user = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(503, "Sign-in service unavailable") from exc
    if not isinstance(user, dict) or not user.get("id"):
        raise HTTPException(401, "Sign in first")
    return user


async def current_user(
    request: Request, db: DB, authorization: Annotated[str | None, Header()] = None
) -> Profile:
    user = await authenticated_user(request.app.state.settings, authorization)
    profile = db.get(Profile, user["id"])
    if profile:
        return profile

    # Two tabs can sign in for the first time together. Create just one empty profile.
    metadata = user.get("user_metadata") or {}
    email_name = (user.get("email") or "").partition("@")[0]
    name = str(metadata.get("name") or email_name).strip()[:80] or "Member"
    db.execute(
        insert(Profile)
        .values(id=user["id"], name=name)
        .on_conflict_do_nothing(index_elements=[Profile.id])
    )
    return db.get(Profile, user["id"])


User = Annotated[Profile, Depends(current_user, scope="function")]


def household(db: Session, me: Profile) -> list[Profile]:
    if not me.family_id:
        return [me]
    members = select(Profile).where(Profile.family_id == me.family_id).order_by(Profile.created_at)
    return list(db.scalars(members))
