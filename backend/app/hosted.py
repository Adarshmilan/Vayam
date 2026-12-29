"""Serve the production Vite build and authenticated API on the same origin."""

from pathlib import Path

from fastapi.staticfiles import StaticFiles
from sqlalchemy.engine import make_url

from .main import app

settings = app.state.settings
if settings.demo_mode or make_url(settings.database_url).get_backend_name() != "postgresql":
    raise RuntimeError("Hosted Vayam requires signed-in mode and a PostgreSQL DATABASE_URL.")

# Register last so /api routes take priority over frontend assets.
dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
app.mount("/", StaticFiles(directory=dist, html=True), name="website")
