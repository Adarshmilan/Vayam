# Vayam

**Vayam helps families find something meaningful to talk about, even when they speak different languages.**

On the web or Android, tell Vayam’s AI assistant about a memory or an upcoming plan. Review the short summary it drafts and choose which relatives to share it with. Each person gets a conversation starter in their preferred language. Your original chat stays private from your family.

[**Open Vayam**](https://vayam.onrender.com/) · [**Android v1.7 preview**](https://github.com/Adarshmilan/Vayam/releases/download/v1.7-preview/Vayam-Android.apk) · [**15-second walkthrough**](docs/media/family-demo.mp4)

## One photo, two languages

Adarsh wants to hear a story he’s never heard before. He writes in English, “I have a family video call tomorrow at 10 AM. Everyone will bring an old photo.” He shares the plan with Grandpa alone.

Grandpa opens Vayam and sees the time and a suggestion in Hindi.

> Adarsh को किसी पुरानी तस्वीर की कहानी सुनाएँ।
>
> Tell Adarsh the story behind an old photo.

When they meet on their usual video calling app, Grandpa has a story to tell.

| 1 · Adarsh makes a plan | 2 · He chooses Grandpa | 3 · Grandpa gets a suggestion |
| :---: | :---: | :---: |
| ![Private chat about bringing old photos to a family video call](docs/media/draft.png) | ![Review showing the date, time and only Grandpa selected](docs/media/review.png) | ![Grandpa’s Hindi inbox suggests telling Adarsh the story behind a photo](docs/media/grandpa.png) |

## Try both sides of the conversation

Open the [website](https://vayam.onrender.com/) or Android app and choose **Try demo account**. You can switch between seven sample profiles without signing up or using a microphone. The free web server may take a minute to wake up.

1. **Make a private draft.** As Adarsh, tap **Type instead → Family video call** and send the example unchanged.
2. **Choose the audience.** Tap **Review sharing**, check the date and time, select only **Grandpa**, then tap **Share with selected**.
3. **See Grandpa’s side.** Go to **Home → Switch demo profile → Grandpa**. Look for the Hindi suggestion on his home screen.
4. **Check who can see it.** Tap **डेमो प्रोफ़ाइल बदलें** (Switch demo profile) and choose **Arpan**. He can’t see the plan because Adarsh chose only Grandpa.

To take the plan back, switch to **Adarsh**, open **Privacy** (under **More** on mobile), select the video call and tap **Revoke sharing**. Grandpa’s suggestion disappears. This can’t undo what he’s already read.

### Try your own question

As Adarsh, tap **Type instead** and ask “What can I ask Grandpa about the place he grew up?” Then follow up with “Can you make that more playful?”

Custom demo chat needs an internet connection and has a shared usage limit. Vayam sends your question and up to four recent messages from that profile to Sarvam. **Use fictional details.** The four unedited examples run locally, so you can still try the sharing flow when chat is busy. **Exit demo** clears the sample session on your device.

### Explore the rest of the demo

| Try this | What to do |
| --- | --- |
| Have a live conversation | Open **Assistant → Live voice → Start call** and allow microphone access. Change the profile language before the next call to hear a different greeting. Demo calls end after two minutes in the app. |
| Speak and listen | Tap **Talk to assistant**, record a short thought, then review the transcript before sending it. Tap **Listen** on a reply or a suggestion. |
| Start another family | Switch to **Priya**, open **My family → Create or join a family**, and create one. Choose **Invite member**, copy the code and switch to **Arjun** to join. Codes only work once in the same demo session. |
| Try a reminder | Set a reminder a few minutes ahead. Keep the demo open and check the bell after it’s due. Check-ins and quiet hours are in Settings. |
| Call or text a relative | Open a sample contact and enter a one-time number you control. Vayam opens your phone or messaging app for you to decide whether to send. |

The connected demo uses Sarvam for voice, custom chat and translation of approved summaries. It shares [usage limits](docs/SETUP.md#guest-text-chat) across visitors. The sample family stays in this browser tab or app session. Use separate signed-in accounts to invite people on other devices.

### Optional shared sign-in for testers

For the seven sample profiles, use **Try demo account**. To test the email and password flow, exit the demo and choose **Sign in** with this public Vayam test account.

| Email | Password |
| --- | --- |
| `arpankumarpandaar7@gmail.com` | `12345678` |

**Everyone using this login can see and change the same data.** Use fictional details only. Keep real family invitations, phone numbers and private conversations out of this account. Sign out when finished. Testers share this account’s [Sarvam allowance](docs/SETUP.md#signed-in-accounts). The seven-profile demo has a separate allowance.

## Using Vayam with your family

Sign up and open **My family → Create or join a family**. Create a family, then choose **Invite member** to generate a one-time code. Each relative joins with their own account and can choose a language. Signed-in accounts sync across devices.

- **Memories and plans** stay private until you review the summary and choose recipients. If you mark a story as being about Mom, she can approve or decline it before Dad sees it.
- **Personal reminders** stay in your account. Notifications appear inside Vayam and may arrive late if the free server is asleep.
- **Calls and texts** are up to you. Vayam can open your phone or messaging app. It never contacts relatives automatically.

## How Sarvam powers the connected app

| When you… | Vayam uses | What comes back |
| --- | --- | --- |
| Dictate a message | [Saaras v4](backend/app/ai.py) | A transcript you can correct before sending |
| Send a message | [Sarvam 105B](backend/app/ai.py) or 105B Conversations in elder mode | A reply and an optional draft. The [backend](backend/app/ai_assistant.py) checks the time and who the draft is about. |
| Share across languages | [Mayura v1](backend/app/ai.py) | The approved summary in the recipient’s language, with the original as fallback |
| Tap Listen | [Bulbul v4 Flash](backend/app/ai.py) | Spoken audio for the selected text |
| Start a live AI call | [Sarvam Voice Agents](backend/VOICE_AGENTS.md) | A separate conversation with the AI in the saved language. Calls don’t create shared stories or reminders. |

Vayam offers [12 profile languages](docs/SETUP.md#choose-a-language). Live voice requires a configured agent with the language enabled. Bhojpuri uses Hindi for speech and translation. The built-in demo examples use English and Hindi. [See what Vayam sends to Sarvam](backend/SARVAM.md).

## Run it locally

The website and Android app share a React and TypeScript interface through Capacitor. The Python API uses FastAPI. A fresh checkout starts with sample profiles and SQLite, so you can try the example prompts without API keys. The hosted app uses Supabase Auth and PostgreSQL.

Install Python 3.12+, [uv](https://docs.astral.sh/uv/) and Node.js 22.12+. Run these commands in separate terminals from the repository root.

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

Open [localhost](http://127.0.0.1:5173/). The local demo opens directly with sample profiles. Keep it on your machine because anyone with access can switch profiles. Before deploying, [configure authentication and Sarvam](docs/SETUP.md#connect-services) and review the [guest chat limits](docs/SETUP.md#guest-text-chat).

[Setup and troubleshooting](docs/SETUP.md) · [Run the tests](docs/SETUP.md#verify) · [Code map](docs/SETUP.md#find-the-code) · [Build Android](frontend/ANDROID.md) · [Deploy on Render](docs/SETUP.md#deploy-on-render)

## License

Vayam is available under the [MIT License](LICENSE). Third-party dependencies retain their own licenses.
