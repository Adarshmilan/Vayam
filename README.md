# Vayam

**A family assistant that helps you find a reason to call.**

Grandpa once wrote poetry in college. You have a job interview tomorrow. Vayam helps family members share moments like these and gives the right person a timely reason to reach out. Each conversation starts in a private chat. You decide which details to share and who gets to see them.

[**Download Android APK · v1.2 preview · 4.9 MB**](https://github.com/Adarshmilan/Vayam/releases/download/v1.2-preview/Vayam-Local.apk) · [How to try it](#android-preview)

[**Watch the full walkthrough · MP4 · 20 seconds**](https://raw.githubusercontent.com/Adarshmilan/Vayam/main/docs/media/vayam-demo.mp4) · [Screenshots](#screenshots) · [Local setup](#local-setup)

[![Vayam walkthrough showing a switch from English to Hindi, the family dashboard and shared memories](docs/media/walkthrough.gif)](docs/media/vayam-demo.mp4)

*Recorded with example profiles in an earlier demo build. The current web app uses Supabase sign-in and starts with an empty profile.*

## From a private chat to a family call

1. **Tell the assistant.** Type or dictate “I have my first job interview tomorrow at 10 AM. Help me prepare.” You can review the transcript before sending it.
2. **Review the draft.** Check the event time, edit the summary to “First job interview” and select Grandpa. The rest of the chat stays private from your family.
3. **Get consent.** If the update is about someone else, that person must approve it before the selected relatives see it.
4. **Reach out.** Grandpa can get a suggestion in Hindi to wish you luck. A call or message opens his device’s app so he decides what to say.

You can also keep a reminder just for yourself, mute suggestions about a family member, or set quiet hours. Revoking an update removes access and associated suggestions, but someone may already have read it.

## Screenshots

### Home in Hindi

The home screen brings together the voice assistant, upcoming plans and suggestions for people to contact.

![Hindi dashboard with a reminder to call Grandpa and an update about his poetry](docs/media/hindi-home.png)

| My family | Memories |
| --- | --- |
| [![Family members and updates shared with the signed-in person](docs/media/family.png)](docs/media/family.png) | [![Shared stories about poetry, childhood summers and a family recipe](docs/media/memories.png)](docs/media/memories.png) |
| See who is in your family and what they have shared with you. | Revisit stories and find something to ask about on your next call. |

## Languages and voice

Search by English name or native script to choose English, हिन्दी, বাংলা, भोजपुरी, मराठी, தமிழ் or తెలుగు. Some interface text falls back to English. Bhojpuri uses Hindi for speech and shared-summary translation.

| What you do | How Vayam uses Sarvam AI |
| --- | --- |
| Speak a message | Saaras v4 turns a short recording into a transcript you can edit. |
| Ask for help | Sarvam 105B replies and can suggest a memory, event or reminder. Elder mode uses the Conversations model. |
| Share across languages | Mayura translates the approved summary for recipients. |
| Listen to a reply | Bulbul v4 Flash reads the selected text aloud. |

**Privacy and AI.** The server sends your message and up to eight recent chat entries to Sarvam for a reply. Family members receive only the updates you approve. The backend validates proposed details and enforces permissions. The model cannot choose recipients or approve sharing.

## Local setup

Use Python 3.12+, [uv](https://docs.astral.sh/uv/), Node.js 22.12+ with npm, and a Supabase project with email/password authentication and PostgreSQL. A Sarvam API key is needed for live chat and voice.

### 1. Configure the services

For a fresh checkout, copy the templates below. Keep any existing local settings.

| Template | Local file | Values to set |
| --- | --- | --- |
| [Backend](backend/.env.example) | `backend/.env` | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DATABASE_URL`, `SARVAM_API_KEY` |
| [Frontend](frontend/.env.example) | `frontend/.env.local` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` |

Use the same Supabase project on both sides. Keep `VITE_API_BASE=/api` for local development. Only the browser-safe Supabase key belongs in the frontend. Keep database credentials and the Sarvam key on the server.

### 2. Start the API

In the first terminal, run these commands from the repository root.

```sh
cd backend
uv sync --locked
# Run this next line once for a new database only
uv run --locked python -m app.database
uv run --locked uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app
```

Check [database health](http://127.0.0.1:8000/api/health) or explore the [API docs](http://127.0.0.1:8000/docs). If port 8000 is already in use, check whether Vayam is running before starting a second copy.

### 3. Start the web app

In a second terminal, start from the repository root.

```sh
cd frontend
npm ci
npm run dev
```

Open [Vayam](http://127.0.0.1:5173/). On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`. On macOS or Linux, once the database and environment files are ready, `bash dev.sh` starts both services from the repository root.

### 4. Try it with two accounts

Sign up, create a family and generate an invitation. Open a second browser profile, sign in with a different account and redeem the code. Share a sample memory from the first account and check the second account’s inbox. Revoke the update to verify that it disappears.

## Android preview

[**Download Vayam-Local.apk**](https://github.com/Adarshmilan/Vayam/releases/download/v1.2-preview/Vayam-Local.apk) · [Release notes and SHA-256](https://github.com/Adarshmilan/Vayam/releases/tag/v1.2-preview)

This test build works on Android 7.0 or newer. It installs as **Vayam Preview** and can update the previous preview in place.

1. Download the APK on your phone, open it and tap **Install** or **Update**.
2. Tap **Try demo account** on the sign-in or signup screen. You can explore 12 language options without an account or internet connection.
3. As Adarsh, tap **Type instead → Interview prep** and send the example. Open **Review sharing**, select Grandpa and share. Go back to Home and tap **Switch demo profile → Grandpa** to see the suggestion in Hindi. Try Mom and Dad to compare what they see.

**Exit demo** clears the fictional data from this session. Scripted replies stay on the device. Real sign-in, sync and live voice on this preview require the developer’s paired laptop and [USB setup](https://github.com/Adarshmilan/Vayam/blob/creating-an-apk/frontend/ANDROID.md#local-test-apk).

### Run the website with a demo account

The [Android branch](https://github.com/Adarshmilan/Vayam/tree/creating-an-apk) includes the same guest experience on the website, alongside Supabase sign-in and signup. Follow the [Render deployment guide](https://github.com/Adarshmilan/Vayam/blob/creating-an-apk/README.md#deploy-on-render) to host the website and API. Build a [connected APK](https://github.com/Adarshmilan/Vayam/blob/creating-an-apk/frontend/ANDROID.md#connected-build) with the deployed API address to use real accounts without USB.

## Developer guide

| Area | Where to start |
| --- | --- |
| Interface | [React and TypeScript screens](frontend/src/features) and [shared API and voice utilities](frontend/src/shared) |
| API and storage | [FastAPI walkthrough](backend/README.md), [authentication](backend/app/auth.py) and [database models](backend/app/models.py) |
| AI and validation | [Sarvam adapter](backend/app/ai.py) and [proposal checks](backend/app/proposals.py) |
| Consent and delivery | [Sharing rules](backend/app/sharing.py) and [notification scheduler](backend/app/scheduler.py) |

Run the API tests from `backend/` with `uv run --locked pytest -q`. They use simulated services and in-memory tables. From `frontend/`, run `npm run build` to type-check and build the web app.

For deployment, serve `frontend/dist` over HTTPS, proxy `/api` to FastAPI or set `VITE_API_BASE` before building, and include the frontend origin in `ALLOWED_ORIGINS`. Keep the API worker running for scheduled in-app notifications.
