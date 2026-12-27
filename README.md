# Vayam

Vayam helps family members find a reason to reach out. A private assistant helps with everyday plans and memories. A family member can edit a short summary and decide exactly who can see it. Anyone named as the subject must also approve before the app delivers a suggestion.

## Start the project

Install [uv](https://docs.astral.sh/uv/), Python 3.12+ and Node.js 22.12+ with npm.

### Quick start with Bash

Run this from the project root.

```bash
./dev.sh
```

Open [Vayam](http://127.0.0.1:5173/) and [API docs](http://127.0.0.1:8000/docs). Press Ctrl+C in the launching terminal to stop both services. The launcher installs locked dependencies as needed. The Python environment lives at `backend/.venv`.

### Run separately in PowerShell or Bash

Open two terminals at the project root. Start the backend in the first terminal.

```bash
cd backend
uv sync --locked
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app
```

Start the frontend in the second terminal. On Windows, use `npm.cmd` in place of `npm` if PowerShell blocks `npm.ps1`.

```bash
cd frontend
npm ci
npm run dev
```

Open [Vayam](http://127.0.0.1:5173/). To stop both services, press Ctrl+C in each terminal.

**If Windows reports `WinError 10013` on port 8000**, check [the backend health endpoint](http://127.0.0.1:8000/api/health). If it returns `{"status":"ok"}`, open the [API docs](http://127.0.0.1:8000/docs) and confirm the title is Vayam. You can use that running backend without starting a second copy.

**Keep demo mode on localhost.** It lets anyone with access switch profiles. Use fictional data. Each tab remembers its active profile. The local SQLite database survives restarts.

## Walk through the demo

1. Open **Assistant** as Adarsh. Choose **Interview prep**, then send the editable example. You can also use **Talk to assistant** and review the transcription.
2. Open **Review sharing**. Check the summary and date. Select only Grandpa and share. **Keep private** leaves a draft visible only to its author.
3. Use the profile menu in the sidebar or the phone header to switch to Grandpa. Look in **My family** for the approved update and **Inbox** for a Hindi suggestion. Quiet hours delay new notifications. A future event generates its first suggestion within 36 hours of the start.
4. As Grandpa, try “मैं कॉलेज में कविताएँ लिखता था।” Approve a short teaser for Adarsh. The original chat stays in Grandpa’s account. Switch back to see the suggestion.
5. Open **Privacy**, select your interview and choose **Revoke sharing**. Check Grandpa’s account again. Vayam removes future access and suggestions. It cannot recall information someone has already seen.
6. To test third-party approval, add a memory about Mom and select Dad as a recipient. Dad cannot see it until Mom approves the request in her inbox.
7. To test a separate household, switch to Priya, create a family and generate an invitation. Switch to Arjun to redeem the code. Each code works once within 48 hours.

**Settings** controls language, elder mode, time zone, optional daily check-ins, quiet hours and muted family members. Reminders are private. The phone and SMS actions hand off to a device app. For fictional contacts you can enter a one-time number, kept only while the dialog is open. Vayam does not send a message or place a call on its own.

## Choose a language

Open the globe on Home or choose **More → Language** on a phone. Search by English name, native script or aliases such as Bangla and Bojpuri. Selecting a language here saves it for the current profile. In Settings, choose **Save settings** after selecting a language.

English and Hindi have the most complete coverage. Bengali, Bhojpuri, Marathi, Tamil and Telugu include navigation, common assistant controls and family suggestion templates. Some labels and example prompts remain in English. Live chat requests the selected language. Bhojpuri uses Hindi for speech and shared-summary translation. The key-free demo assistant still uses English or Hindi rules.

## Connect services

A fresh copy runs without keys. Use the two `.env.example` files as templates. Preserve any existing settings. Restart the services after changing environment files.

| Mode | What to configure |
| --- | --- |
| Local examples | Default demo profiles and SQLite. Leave `SARVAM_API_KEY` empty for local rules and a small English/Hindi phrasebook. Browser dictation may contact the browser vendor after permission. Local playback depends on installed voices. |
| Live Sarvam | Set `SARVAM_API_KEY` in `backend/.env` only. The same demo profiles now use paid speech, chat and translation APIs. See [data sent to Sarvam](backend/SARVAM.md). |
| Supabase Auth | In `backend/.env`, set `DEMO_MODE=false`, `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env.local` for the same project. With no explicit database URL, family data stays in `backend/vayam-auth.db`. |
| Supabase Postgres | In **Connect**, copy the direct URI on an IPv6 network or the session pooler URI on IPv4. Replace the password placeholder with the URL-encoded database password and set `DATABASE_URL` in `backend/.env`. Restart Vayam. Changing databases does not migrate existing records. Keep the database URI and all secret keys out of the frontend. |

See [backend setup](backend/README.md) for PostgreSQL, API routes and scheduling. Vayam creates the schema on a fresh database. Do not reuse the demo database for signed-in users.

Open [the local health check](http://127.0.0.1:5173/api/health) to confirm the running backend can query the profiles table. With Supabase Postgres, the response should report `"database": "postgresql"`. Look for the tables under the `vayam` schema in the Supabase Table Editor.

## Source map

| Location | Contents |
| --- | --- |
| [frontend/src/features](frontend/src/features) | Home dashboard and notifications, family setup and settings, bilingual voice chat, memories and consent review |
| [frontend/src/shared](frontend/src/shared) | Types, API client, voice hooks and reusable controls |
| [frontend/public](frontend/public) | Vayam icons, install manifest, [illustration and fictional portraits](frontend/ARTWORK.md), offline fallback |
| [backend/app](backend/app) | FastAPI routes, authorization, database models, Sarvam adapter, extraction validation, scheduler and demo records |
| [backend/tests](backend/tests) and [frontend/tests](frontend/tests) | API, provider-contract, permission and browser tests |

## Verify

```bash
(cd backend && uv run --locked pytest -q && uv run --locked ruff check app tests)
(cd frontend && npm run build)
(cd frontend && CHROME_PATH=/usr/bin/google-chrome npm test)
```

Set `CHROME_PATH` to your local Chrome executable, or install Playwright Chromium via `npx playwright install chromium` in the frontend and run `npm test`. Browser tests start separate services on ports 5179 and 8019 with a temporary SQLite database and live AI disabled. The opt-in live check `cd backend && uv run --locked python -m tests.live_sarvam` makes billable requests using fictional prompts and a synthetic Hindi voice sample.

## Hosting

Build the frontend with `npm run build` and serve `frontend/dist` from the site root over HTTPS. Proxy `/api` to FastAPI or set `VITE_API_BASE` before building. Configure the actual UI origin in `ALLOWED_ORIGINS`. For a Python web service, use `backend` as its working directory, install with `uv sync --locked --no-dev`, then run `uv run --locked --no-dev uvicorn app.main:app --host 0.0.0.0 --port "$PORT"`. Keep a worker running for scheduled inbox delivery.

The production service worker caches only a generic offline page and the logo. Conversations, contact details and notifications require a connection to the API. Notifications appear in the app. Native device push and automated telephone check-ins are outside this release.
