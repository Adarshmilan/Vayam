import asyncio
from contextlib import asynccontextmanager, suppress
from datetime import timedelta
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError

from . import assistant, family, sharing
from .ai import AIError, Sarvam
from .auth import DB, User
from .database import Settings, connect
from .models import Nudge, Profile, now
from .scheduler import worker


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        engine = connect(settings)
        app.state.engine = engine
        task = asyncio.create_task(worker(engine))
        try:
            yield
        finally:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
            engine.dispose()

    app = FastAPI(title="Vayam", lifespan=lifespan)
    app.state.settings = settings
    app.state.ai = Sarvam(settings.sarvam_api_key)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin.strip() for origin in settings.allowed_origins.split(",")],
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.middleware("http")
    async def no_cache(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "private, no-store"
        return response

    @app.exception_handler(AIError)
    async def provider_error(_request, exc: AIError):
        return JSONResponse(status_code=502, content={"detail": str(exc)})

    @app.get("/api/config")
    def config():
        # The existing frontend expects these fields before starting Supabase Auth.
        return {"demo": False, "profiles": [], "sarvam": app.state.ai.enabled}

    @app.get("/api/health")
    def health(db: DB):
        try:
            # Check the configured schema and table access without reading any profiles.
            db.execute(select(Profile.id).limit(0)).close()
        except SQLAlchemyError as error:
            raise HTTPException(503, "Database unavailable") from error
        return {"status": "ok", "database": db.get_bind().dialect.name}

    @app.post("/api/inbox/{nudge_id}/{action}", status_code=204)
    def act(
        nudge_id: str,
        action: Literal["read", "dismiss", "snooze", "mute", "useful", "connected"],
        me: User,
        db: DB,
    ):
        job = db.get(Nudge, nudge_id)
        if not job or job.user_id != me.id or not job.delivered_at:
            raise HTTPException(404, "Notification not found")
        job.read = True
        if action == "snooze":
            job.delivered_at = None
            job.due_at = now() + timedelta(hours=1)
            job.read = False
        if action == "dismiss":
            job.dismissed = True
        if action == "mute":
            if not job.person_id:
                raise HTTPException(422, "Only family suggestions can be muted")
            if job.person_id not in me.muted_ids:
                me.muted_ids = [*me.muted_ids, job.person_id]
        if action == "useful":
            job.useful = True
        if action == "connected":
            job.connected = True

    for router in (family.router, assistant.router, sharing.router):
        app.include_router(router, prefix="/api")
    return app


app = create_app()
