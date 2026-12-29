# Vayam

**A family companion that helps you find a reason to call.**

Grandpa used to write poetry in college. Does he still remember a line? Vayam turns moments like this into questions a family member can ask, in a language they’re comfortable with. The person telling the story chooses what to share and who gets to see it.

[**Open Vayam**](https://vayam.onrender.com/) · [**Android v1.6 preview**](https://github.com/Adarshmilan/Vayam/releases/download/v1.6-preview/Vayam-Android.apk) · [**15-second walkthrough**](docs/media/family-demo.mp4)

## One photo, two languages

Try it on your phone or in a browser. Choose **Try demo account**. No signup or microphone needed. The free web server may take a minute to wake up.

| 1 · Adarsh makes a plan | 2 · He chooses Grandpa | 3 · Grandpa gets a question |
| :---: | :---: | :---: |
| ![Private chat about bringing old photos to a family video call](docs/media/draft.png) | ![Review showing the date, time and only Grandpa selected](docs/media/review.png) | ![Grandpa’s Hindi inbox suggests telling Adarsh the story behind a photo](docs/media/grandpa.png) |

1. As **Adarsh**, tap **Type instead → Family video call** and send the example. The draft is still private.
2. Tap **Review sharing**. Check the time, select **Grandpa** alone and tap **Share with selected**.
3. Go to **Home → Switch demo profile → Grandpa**. He sees the plan in Hindi and a suggestion to tell Adarsh the story behind an old photo. The original chat stays with Adarsh.
4. Switch to **Arpan**. He didn’t get the update. Switch back to Adarsh, open **Privacy** under **More** on mobile and revoke sharing. Check Grandpa’s inbox again.

**Try an original question.** Type “What can I ask Grandpa about the place he grew up?” Then ask “Can you make that more playful?” No login is needed for demo text chat.

The connected demo sends custom messages and up to four recent turns from the selected profile to Sarvam through Vayam. Use fictional details. The four built-in examples work offline. History and drafts stay in the browser tab or Android session and **Exit demo** clears them. Sign in for live voice calls and cross-device sync.

## What crosses the family boundary?

- **A private conversation** can produce a proposed event, memory or personal reminder. Reminders stay private.
- **A reviewed summary** goes only to the selected relatives. If Adarsh writes a story about Mom, she can approve or decline it before Dad sees it.
- **A suggestion** gives someone a way to start a conversation. They decide whether to call or text. Vayam doesn’t host the family video call or automatically contact anyone.
- **Revoking** removes future access in Vayam. It can’t undo what someone has already read.

## How Sarvam powers the connected app

| When you… | Vayam uses | What comes back |
| --- | --- | --- |
| Speak a thought | [Saaras](backend/app/ai.py) | A transcript you can correct before sending |
| Send a message | [Sarvam 105B](backend/app/ai.py) or its conversations model in elder mode | A reply and an optional draft. [Backend checks](backend/app/ai_assistant.py) validate the time and subject. |
| Share across languages | [Mayura](backend/app/ai.py) | The approved summary in the recipient’s language, with the original as fallback |
| Tap Listen | [Bulbul](backend/app/ai.py) | Spoken audio for the selected text |
| Start a live AI call | [Sarvam Voice Agents](backend/VOICE_AGENTS.md) | A separate conversation with a greeting in the saved language. Calls don’t create shared stories or reminders. |

The app offers 12 profile languages. Live voice requires the corresponding language enabled on the agent. Bhojpuri uses Hindi for speech and translation. The offline examples use English and Hindi. [Data sent to Sarvam](backend/SARVAM.md) · [Language guide](docs/SETUP.md#choose-a-language)

## Run it locally

Use Python 3.12+, [uv](https://docs.astral.sh/uv/) and Node.js 22.12+. A fresh checkout uses local demo profiles and SQLite. No keys required. Run these commands in separate terminals from the repository root.

**API**

```bash
cd backend
uv sync --locked
uv run uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app
```

**Website**

```bash
cd frontend
npm ci
npm run dev
```

Open [localhost](http://127.0.0.1:5173/). Keep the switchable local API on your own machine. For public deployments, use authenticated mode with Supabase. Free hosting can delay reminders while the server sleeps. Notifications are in-app.

[Setup and troubleshooting](docs/SETUP.md) · [Run the tests](docs/SETUP.md#verify) · [Code map](docs/SETUP.md#find-the-code) · [Build Android](frontend/ANDROID.md) · [Deploy on Render](docs/SETUP.md#deploy-on-render)
