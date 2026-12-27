"""Supabase PostgreSQL connection and one transaction per request."""

from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import create_engine
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.orm import Session
from sqlalchemy.schema import CreateSchema

from .models import Base


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).parent.parent / ".env",
        extra="ignore",
        env_ignore_empty=True,
        hide_input_in_errors=True,
    )
    database_url: str = Field(repr=False)
    supabase_url: str = Field(pattern=r"^https://")
    supabase_anon_key: str = Field(repr=False)
    sarvam_api_key: str | None = Field(None, repr=False)
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173"


def connect(settings: Settings) -> Engine:
    url = make_url(settings.database_url)
    if url.get_backend_name() != "postgresql":
        raise ValueError("DATABASE_URL must be the Supabase PostgreSQL connection string")
    if url.query.get("sslmode") not in ("verify-ca", "verify-full"):
        url = url.update_query_dict({"sslmode": "require"})
    return create_engine(
        url.set(drivername="postgresql+psycopg"),
        execution_options={"schema_translate_map": {None: "vayam"}},
        pool_pre_ping=True,
        hide_parameters=True,
    )


@contextmanager
def transaction(engine: Engine) -> Iterator[Session]:
    with Session(engine, expire_on_commit=False) as session, session.begin():
        yield session


if __name__ == "__main__":
    # Run once for a new project. Starting the API never provisions data.
    with connect(Settings()).begin() as connection:
        connection.execute(CreateSchema("vayam", if_not_exists=True))
        Base.metadata.create_all(connection)
