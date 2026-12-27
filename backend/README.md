# Vayam backend

FastAPI handles the requests. Supabase Auth identifies the member. SQLAlchemy reads and writes the nine tables in the `vayam` schema of Supabase PostgreSQL. Sarvam handles chat, dictation, playback and translation.

## Run the API

From `backend/`, use Python 3.12 or newer with uv. Keep your existing `.env`. For a fresh checkout, copy [.env.example](.env.example) to `.env` and fill in the Supabase project URL, publishable key, PostgreSQL URI and Sarvam key. Missing database settings stop startup. Without the Sarvam key, chat and speech requests return a configuration error.

```bash
uv sync --locked
uv run --locked uvicorn app.main:app --reload --reload-dir app
```

Open [API docs](http://127.0.0.1:8000/docs) or [database health](http://127.0.0.1:8000/api/health). The existing Supabase project already has the tables. Only for a new project, run `uv run --locked python -m app.database` once to create empty tables. Starting the API never creates example users, families or conversations.

## Follow a message through the code

Start with `chat()` in [app/assistant.py](app/assistant.py). For example, imagine sending “I have to go for a vacation.”

1. [app/main.py](app/main.py) registers the routes under `/api` and starts the background worker. [app/auth.py](app/auth.py) checks the bearer token with Supabase. A member’s first authenticated request creates their own blank profile if needed.
2. [app/assistant.py](app/assistant.py) receives `POST /api/chat`. It loads up to eight recent messages from that member. Voice starts with `POST /api/transcribe` and the member reviews the text before sending.
3. [app/ai.py](app/ai.py) sends the message, recent conversation, language and local time to Sarvam. It asks for a reply and an optional proposed event, memory or reminder.
4. [app/proposals.py](app/proposals.py) checks the proposal against the original words. The vacation message has no time or explicit reminder request. It stays in private chat. “Remind me to pack tomorrow at 8 AM” can create a personal reminder.
5. Back in [app/assistant.py](app/assistant.py), `chat()` saves the conversation. A recognized future event creates a private draft. [app/sharing.py](app/sharing.py) handles the separate request to share a summary with selected people. If the summary is about another member, that person must approve.
6. [app/scheduler.py](app/scheduler.py) schedules reminders and family suggestions. The worker runs every minute and respects local quiet hours. [app/family.py](app/family.py) builds `GET /api/state` and checks what the signed-in member can see.

## Where to look next

| Question | File |
| --- | --- |
| How does a request commit or roll back? | [app/database.py](app/database.py), `transaction()` |
| Which fields are stored in Supabase? | [app/models.py](app/models.py) |
| Which fields can the frontend send and receive? | [app/schemas.py](app/schemas.py) |
| How do I create a family, invite someone or join? | [app/family.py](app/family.py), `create_family()`, `invite()`, `join()` |
| How can a member withdraw a shared update? | [app/sharing.py](app/sharing.py), `consent()` and `withdraw()` |
| How does snoozing work? | [app/main.py](app/main.py), `act()` |

Two fixed values keep the existing app compatible. The frontend reads `demo: false` and an empty profile list at startup. The existing database requires a value for the old `profiles.demo` column, so new profiles write `false`. Authentication always uses Supabase.

## Test without touching Supabase

Run `uv run --locked pytest -q`. [API tests](tests/test_api.py) start with empty in-memory tables and simulate signed-in requests. [Auth tests](tests/test_supabase.py) and [Sarvam tests](tests/test_ai.py) use simulated HTTP responses. They need no real accounts or API credits.
