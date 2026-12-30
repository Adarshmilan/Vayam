"""One database per deployment. Demo data is strictly separated from hosted data."""

from collections.abc import Iterator
from contextlib import contextmanager

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine, event, select
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema

from .models import Base, Profile


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", extra="ignore", env_ignore_empty=True, hide_input_in_errors=True
    )

    demo_mode: bool = True
    guest_chat_per_hour: int = Field(0, ge=0)
    guest_media_per_hour: int = Field(0, ge=0)
    guest_calls_per_hour: int = Field(0, ge=0)
    account_chat_per_hour: int = Field(60, ge=0)
    account_media_per_hour: int = Field(90, ge=0)
    account_calls_per_hour: int = Field(6, ge=0)
    database_url: str = Field("sqlite:///./family.db", repr=False)
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    sarvam_api_key: str | None = Field(None, repr=False)
    sarvam_voice_api_key: str | None = Field(None, repr=False)
    sarvam_voice_org_id: str | None = None
    sarvam_voice_workspace_id: str | None = None
    sarvam_voice_app_id: str | None = None
    supabase_url: str | None = None
    supabase_anon_key: str | None = Field(None, repr=False)

    @property
    def voice_enabled(self) -> bool:
        return not self.demo_mode and all(
            value and value.strip()
            for value in (
                self.sarvam_voice_api_key,
                self.sarvam_voice_org_id,
                self.sarvam_voice_workspace_id,
                self.sarvam_voice_app_id,
            )
        )

    @model_validator(mode="after")
    def check_mode(self):
        if self.demo_mode:
            if not self.database_url.startswith("sqlite:"):
                raise ValueError("Demo mode only supports local SQLite databases")
        elif not (
            self.supabase_url
            and self.supabase_url.startswith("https://")
            and self.supabase_anon_key
        ):
            raise ValueError("Set SUPABASE_URL (HTTPS) and SUPABASE_ANON_KEY for hosted auth")
        elif "database_url" not in self.model_fields_set:
            # A project URL and publishable key enable Auth independently of
            # PostgreSQL. Never open a demo database for a signed-in account.
            self.database_url = "sqlite:///./vayam-auth.db"
        return self


def connect(settings: Settings) -> Engine:
    url = make_url(settings.database_url)
    if url.get_backend_name() == "sqlite":
        db = create_engine(
            url, hide_parameters=True, connect_args={"check_same_thread": False, "timeout": 15}
        )

        @event.listens_for(db, "connect")
        def configure(connection, _record):
            connection.execute("PRAGMA foreign_keys=ON")

        return db

    if url.get_backend_name() != "postgresql":
        raise ValueError("Use SQLite or PostgreSQL for DATABASE_URL")
    # Dashboard connection strings can omit sslmode. Preserve stronger settings.
    if (
        url.host
        and url.host.endswith((".supabase.co", ".pooler.supabase.com"))
        and url.query.get("sslmode") not in ("verify-ca", "verify-full")
    ):
        url = url.update_query_dict({"sslmode": "require"})
    return create_engine(
        url.set(drivername="postgresql+psycopg"),
        execution_options={"schema_translate_map": {None: "vayam"}},
        hide_parameters=True,
        pool_pre_ping=True,
    )


@contextmanager
def transaction(engine: Engine) -> Iterator[Session]:
    with Session(engine, expire_on_commit=False) as session, session.begin():
        yield session


def initialize(engine: Engine, demo: bool) -> None:
    from .seed import seed

    with engine.begin() as connection:
        if engine.dialect.name == "postgresql":
            connection.execute(CreateSchema("vayam", if_not_exists=True))
        Base.metadata.create_all(connection)
    with transaction(engine) as session:
        if session.scalar(select(Profile.id).where(Profile.demo != demo).limit(1)):
            raise RuntimeError("Please use separate databases for demo and authenticated profiles")
        if demo:
            seed(session)
