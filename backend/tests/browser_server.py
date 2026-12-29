"""Isolated local fixture for the browser tests. Never load credentials from .env."""

from pathlib import Path
from tempfile import TemporaryDirectory

import uvicorn

from app.database import Settings
from app.main import create_app

if __name__ == "__main__":
    root = Path("../.tmp/tests")
    root.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=root) as directory:
        settings = Settings(
            _env_file=None,
            demo_mode=True,
            database_url=f"sqlite:///{directory}/test.db",
            sarvam_api_key=None,
        )
        uvicorn.run(create_app(settings), host="127.0.0.1", port=8019)
