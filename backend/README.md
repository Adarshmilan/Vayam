# Vayam API

FastAPI provides the family workspace, private assistant, consent review, reminders and in-app notifications. SQLAlchemy stores data in SQLite for the local demo or PostgreSQL for a separate authenticated installation.

## Start locally

From `backend/`, use [uv](https://docs.astral.sh/uv/) with Python 3.12 or newer.

```bash
uv sync --locked
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app
```

The virtual environment lives in `backend/.venv/`. Restarting the API preserves the demo in `backend/family.db`. To start a separate demo, set `DATABASE_URL=sqlite:///./another-demo.db` in `backend/.env` and restart.

Open the [interactive API reference](http://127.0.0.1:8000/docs) or [health endpoint](http://127.0.0.1:8000/api/health). The frontend's development server proxies requests to this port.

**Keep demo mode local and use fictional information.** Anyone with access can act as any demo profile. The default is Adarsh. Grandpa, Dad and Mom share his family. Priya and Arjun start without a family so you can test creating and joining one. Choose a demo user with the profile switcher or the `X-Demo-User` header.

```bash
curl http://127.0.0.1:8000/api/state -H 'X-Demo-User: grandpa'
```

## Connect providers

Copy `.env.example` to `.env` before adding credentials. Environment changes take effect when the server restarts. A blank Sarvam key selects a local rule-based assistant. See [Sarvam setup and examples](SARVAM.md) for multilingual examples and what the model receives.

| Backend variable | Purpose |
| --- | --- |
| `SARVAM_API_KEY` | Enables live chat, transcription, spoken replies and translation. Setting it in demo mode also makes live requests. |
| `DEMO_MODE` | Defaults to `true`. Set to `false` before starting an authenticated service. |
| `DATABASE_URL` | Defaults to `family.db` for demo mode and `vayam-auth.db` for Supabase Auth. Set the PostgreSQL URI to store Vayam data in the cloud. |
| `SUPABASE_URL` | The HTTPS project URL used to verify access tokens with Supabase Auth. |
| `SUPABASE_ANON_KEY` | Supabase publishable or legacy anon key. No service role key is needed. |
| `ALLOWED_ORIGINS` | Comma-separated frontend origins, including scheme and port. Defaults to localhost and 127.0.0.1 on port 5173. |

For authenticated mode, configure the frontend's `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the same project. Set `VITE_API_BASE` to the backend URL ending in `/api` if you serve the frontend without an API proxy. The API validates the bearer access token using [Supabase Auth](https://supabase.com/docs/reference/javascript/auth-getuser) and creates an empty profile on first access. Demo headers are ignored in this mode.

For email confirmations, add your frontend origin with a trailing slash (locally `http://127.0.0.1:5173/`) to the project's [allowed redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls). Sign-up asks Supabase to return to that origin after confirmation.

For PostgreSQL, use a [direct or session pooler connection](https://supabase.com/docs/guides/database/connecting-to-postgres). URL-encode special characters in credentials. Changing databases starts a separate workspace and does not copy the existing SQLite data.

```dotenv
DEMO_MODE=false
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/postgres?sslmode=require
SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_KEY
ALLOWED_ORIGINS=https://your-frontend.example
```

The server initializes missing tables in the `vayam` schema at startup. Give the backend's database role access to create the schema and its tables. Keep that schema out of any publicly exposed database APIs. Keep database credentials and the Sarvam key on the server. This MVP initializes fresh tables, so future schema changes need migrations.

## Requests and privacy

All routes below are relative to `/api`. Use offset-aware ISO 8601 timestamps for events and reminders. The API stores UTC and schedules check-ins with each profile's IANA time zone.

| Action | Methods and paths |
| --- | --- |
| Discover capabilities and read the signed-in user's data | `GET /config`, `GET /state` |
| Edit your profile, quiet hours, check-ins and muted people | `PATCH /me` |
| Create a family or redeem a single-use, 48-hour invite | `POST /families`, `POST /invites`, `POST /join` |
| Talk privately, transcribe a multipart `file`, play WAV audio | `POST /chat`, `POST /transcribe`, `POST /speak` |
| Clear private chat history | `DELETE /messages` |
| Draft an event or memory, edit privately, request sharing | `POST /items`, `POST /items/{id}/private`, `POST /items/{id}/share` |
| Review, withdraw or delete | `POST /items/{id}/{approve,decline,revoke}`, `DELETE /items/{id}` |
| Manage private reminders | `POST /reminders`, `PATCH /reminders/{id}`, `DELETE /reminders/{id}` |
| Respond to a suggestion | `POST /inbox/{id}/{read,dismiss,snooze,mute,useful,connected}` |

The assistant can propose private drafts. Sharing requires the author to confirm the subject, summary, event time and recipients. When the subject is someone else, that person first reviews the proposed summary and audience. A recipient sees only an approved item targeted to them. Withdrawing removes grants and scheduled suggestions. It cannot erase copies someone already viewed. Deleting a chat leaves separately saved items and reminders intact. Consent history keeps actor, item and recipient IDs, action and timestamp without the transcript or summary.

The in-process worker runs every minute. Opening the app also checks pending deliveries. Quiet hours delay new alerts. A matching start and end disables quiet hours. Check-ins are opt-in, at most once per local day. The worker schedules up to three family prompts per day, including encouragement within 36 hours of an event and a follow-up two hours afterward. Snoozing waits one hour unless the prompt expires. Muting hides suggestions about that person until unmuted in Settings. These are in-app alerts. The backend does not place calls, send SMS or deliver device push notifications.

## Verify changes

```bash
uv run --locked pytest -q
uv run --locked ruff check app tests
uv run --locked ruff format --check app tests
```

The tests use temporary SQLite databases, synthetic profiles and mocked provider responses. Run a separate live smoke test with your Supabase project and Sarvam account before a public demo. For a public deployment, use HTTPS, database access controls, encrypted storage and request rate limits. Avoid logging request bodies or authorization headers.
