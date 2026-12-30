# Vayam setup and testing

[Back to Vayam](../README.md)

## Start the project

Install [uv](https://docs.astral.sh/uv/), Python 3.12+ and Node.js 22.12+ with npm. With Bash, run `./dev.sh` at the project root to launch both services.

### Windows and manual setup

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

If Windows blocks port 8000, check [the running API](http://127.0.0.1:8000/docs) first. To use another free port, change the backend command to `--port 8010` and set `$env:VAYAM_PROXY = 'http://127.0.0.1:8010'` before starting Vite in PowerShell.

**Keep the demo on localhost.** Anyone with access can switch profiles. A fresh demo database includes eight memories and events, three personal reminders and seven profiles (five in the Sharma family, plus Priya and Arjun for the invitation walkthrough). Your existing data survives restarts. To try the new samples without replacing your data, set `$env:DATABASE_URL = 'sqlite:///./walkthrough.db'` in a fresh PowerShell terminal before starting the demo backend.

## Walk through the demo

1. Open **Assistant** as Adarsh. Choose **Family video call**, then send the editable example. You can also use **Talk to assistant** and review the transcription.
2. Open **Review sharing**. Check the summary and date. Select only Grandpa and share. **Keep private** leaves a draft visible only to its author.
3. Use the profile menu in the sidebar or the phone header to switch to Grandpa. Look in **My family** for the approved update and **Inbox** for a Hindi suggestion. Quiet hours delay new notifications. A future event generates its first suggestion within 36 hours of the start.
4. As Grandpa, try “मैं कॉलेज में कविताएँ लिखता था।” Approve a short teaser for Adarsh. The original chat stays in Grandpa’s account. Switch back to see the suggestion.
5. Open **Privacy**, select your family video call and choose **Revoke sharing**. Check Grandpa’s account again. Vayam removes future access and suggestions. It cannot recall information someone has already seen.
6. To test third-party approval, add a memory about Mom and select Dad as a recipient. Dad cannot see it until Mom approves the request in her inbox.
7. To test a separate household, switch to Priya, create a family and generate an invitation. Switch to Arjun to redeem the code. Each code works once within 48 hours.

**Settings** controls language, elder mode, time zone, optional daily check-ins, quiet hours and muted family members. Reminders are private. The phone and SMS actions hand off to a device app. For fictional contacts you can enter a one-time number, kept only while the dialog is open. Vayam does not send a message or place a call on its own.

## Choose a language

Open the globe on Home or choose **More → Language** on a phone. Search by English name, native script or aliases such as Bangla and Bojpuri. Selecting a language here saves it for the current profile. In Settings, choose **Save settings** after selecting a language.

Vayam has 12 profile languages. The main navigation, assistant greetings and call controls use the selected language. Some secondary screens and example prompts still use English. Offline examples are in English or Hindi. Custom demo questions use the selected language when Sarvam is connected.

- **Live voice** supports Bengali, English, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Enable all 11 on the Sarvam agent. The next call starts with a greeting in the saved profile language.
- **Bhojpuri** has its own text and greeting. Speech and translation use Hindi. Pronunciation may differ from a native Bhojpuri voice.

## Connect services

A fresh copy runs without keys. Use the two `.env.example` files as templates. Preserve any existing settings. Restart the services after changing environment files.

| Mode | What to configure |
| --- | --- |
| Local examples | Default demo profiles and SQLite. Leave `SARVAM_API_KEY` empty for local rules and a small English/Hindi phrasebook. Browser dictation may contact the browser vendor after permission. Local playback depends on installed voices. |
| Live Sarvam | Set `SARVAM_API_KEY` in `backend/.env` only. The same demo profiles now use paid speech, chat and translation APIs. See [data sent to Sarvam](../backend/SARVAM.md). |
| Live voice | A signed-in deployment also needs the separate Voice Agents key and three identifiers in [the voice setup guide](../backend/VOICE_AGENTS.md). Calls do not create chat messages, reminders or family updates. |
| Supabase Auth | In `backend/.env`, set `DEMO_MODE=false`, `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env.local` for the same project. With no explicit database URL, family data stays in `backend/vayam-auth.db`. |
| Supabase Postgres | In **Connect**, copy the direct URI on an IPv6 network or the session pooler URI on IPv4. Replace the password placeholder with the URL-encoded database password and set `DATABASE_URL` in `backend/.env`. Restart Vayam. Changing databases does not migrate existing records. Keep the database URI and all secret keys out of the frontend. |

See [backend setup](../backend/README.md) for PostgreSQL, API routes and scheduling. Vayam creates the schema on a fresh database. Do not reuse the demo database for signed-in users.

Open [the local health check](http://127.0.0.1:5173/api/health) to confirm the running backend can query the profiles table. With Supabase Postgres, the response should report `"database": "postgresql"`. Look for the tables under the `vayam` schema in the Supabase Table Editor.

### Guest text chat

The connected web and Android demo can use `POST /api/demo/chat` without a login. It accepts a message of up to 1,000 characters, the selected language, time zone, elder mode and up to four recent messages from that demo profile. Sarvam processes this text. The endpoint has no database access. Proposals stay local and require the same sharing review as sample prompts.

The connected demo uses separate routes under `/api/demo/` for chat, dictation, playback, translation and voice calls. No guest request needs a Supabase token or writes to the family database. Only approved summaries go to translation. The four unchanged examples still work locally. Demo invitations expire after 48 hours or on exit and can only be redeemed in the same tab or Android session.

| Docker setting | Hourly limit | Per minute |
| --- | ---: | ---: |
| `GUEST_CHAT_PER_HOUR` | 60 messages | 10 |
| `GUEST_MEDIA_PER_HOUR` | 90 total transcriptions, audio replies and translations | 10 |
| `GUEST_CALLS_PER_HOUR` | 6 call starts | 2 |

These limits apply across guests in one server process. They reset on restart. Each setting defaults to zero outside Docker. Set any limit to zero to disable that feature. The standalone offline APK never calls Sarvam. Connected guest requests consume credits. A two-minute timer ends calls in the app. Configure a provider-side duration or spending limit as well, since a client timer cannot enforce a billing cap. See [live voice setup](../backend/VOICE_AGENTS.md).

### Signed-in accounts

Each verified account has its own hourly allowance. The defaults are 60 chat messages (`ACCOUNT_CHAT_PER_HOUR`), 90 media requests (`ACCOUNT_MEDIA_PER_HOUR`) and six call starts (`ACCOUNT_CALLS_PER_HOUR`). The same per-minute limits apply as in the table above. All testers using one shared login draw from one allowance. Separate signed-in users and guests keep their own allowances.

Translation counts against the author's media allowance once per target language. If the allowance runs out, approved updates still go through in their original language. These in-memory limits reset on restart and do not cap call length or total spending across accounts.

## Find the code

| To change | Start here |
| --- | --- |
| Screens and interactions | [React features](../frontend/src/features) and [navigation](../frontend/src/features/Navigation.tsx) and [app startup](../frontend/src/main.tsx) |
| Language search, labels or greetings | [Language catalogue](../frontend/src/i18n/languages.ts), [interface labels](../frontend/src/i18n/labels.ts) and [call text](../frontend/src/i18n/calls.ts) |
| Audio and live calls | [Browser audio hooks](../frontend/src/voice) and [voice session endpoint](../backend/app/voice_agent.py) |
| API requests and shared data types | [Frontend client](../frontend/src/shared) and [FastAPI app](../backend/app/main.py) |
| Reply language and family suggestions | [Provider languages](../backend/app/languages.py), [Sarvam adapter](../backend/app/ai.py) and [scheduler](../backend/app/scheduler.py) |
| Fictional examples | [Local SQLite examples](../backend/app/seed.py), [demo profiles](../frontend/src/demo/family.ts) and [shared web and Android stories](../frontend/src/demo/seed.ts) |
| Artwork and icons | [Asset credits](../frontend/ARTWORK.md) and [public files](../frontend/public) |

The website and APK share the same demo code. [preview.ts](../frontend/src/demo/preview.ts) handles edits within the current session. [state.ts](../frontend/src/demo/state.ts) filters stories and suggestions for the selected profile. Signed-in requests use [the API client](../frontend/src/shared/api.ts) and the backend checks permissions separately.

## Verify

```bash
(cd backend && uv run --locked pytest -q && uv run --locked ruff check app tests)
(cd frontend && npm run build)
(cd frontend && CHROME_PATH=/usr/bin/google-chrome npm test)
```

Set `CHROME_PATH` to your local Chrome executable, or install Playwright Chromium via `npx playwright install chromium` in the frontend and run `npm test`. Browser tests start temporary services on ports 5179 and 8019. The voice test checks all 12 greetings using synthetic microphone input and a simulated Sarvam connection. The opt-in live check `cd backend && uv run --locked python -m tests.live_sarvam` makes billable requests using fictional prompts and a synthetic Hindi voice sample.

## Deploy on Render

The [Blueprint](../render.yaml) runs the website and API together on a single HTTPS domain. It uses your existing Supabase database. The server refuses to launch with demo authentication or SQLite.

1. Open the [Render dashboard](https://dashboard.render.com/), select **New → Blueprint** and connect the GitHub repository **Adarshmilan/Vayam**. Select branch **creating-an-apk** and the root file `render.yaml`.
2. Enter the eight values below in Render when prompted. Use current credentials and replace any that have been shared. Keep them out of Git and screenshots.
3. Review the plan and deploy. Open the generated HTTPS address and check `/api/health`. The response should include `"status":"ok"` and `"database":"postgresql"`.
4. In [Supabase URL Configuration](https://supabase.com/dashboard/project/_/auth/url-configuration), set **Site URL** to your HTTPS website and allow its exact root URL with a trailing slash under **Redirect URLs**. Retain any local URLs you still use.
5. Try a demo profile, then exit, sign up and confirm the email. Test sharing with a second signed-in account. Apply usage limits before inviting public testers to use paid AI features.

| Render setting | Value |
| --- | --- |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | Browser-safe `sb_publishable_` key. The Docker build passes only this and the URL to Vite. |
| `DATABASE_URL` | Session pooler URI with the URL-encoded database password and `sslmode=require` |
| `SARVAM_API_KEY` | Server key for chat, speech and translation |
| `SARVAM_VOICE_API_KEY`, `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID` | [Live voice agent settings](../backend/VOICE_AGENTS.md) |

The [free Render plan](https://render.com/docs/free) sleeps after 15 idle minutes. The first request can take longer and scheduled reminders wait while the app sleeps. Use an always-on instance for regular delivery.

For your own deployment, use the new domain plus `/api` as `VITE_API_BASE` in the [connected Android build](../frontend/ANDROID.md#connected-build).

## Other hosting options

Build the frontend with `npm run build` and serve `frontend/dist` from the site root over HTTPS. Proxy `/api` to FastAPI or set `VITE_API_BASE` before building. Configure the actual UI origin in `ALLOWED_ORIGINS`. For a Python web service, use `backend` as its working directory, install with `uv sync --locked --no-dev`, then run `uv run --locked --no-dev uvicorn app.main:app --host 0.0.0.0 --port "$PORT"`. Keep a worker running for scheduled inbox delivery.

The production service worker caches only a generic offline page and the logo. Conversations, contact details and notifications require a connection to the API. Notifications appear in the app. Native device push and automated telephone check-ins are outside this release.
