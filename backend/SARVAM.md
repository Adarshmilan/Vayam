# Sarvam integration

Run the backend from `backend/`. Leave `SARVAM_API_KEY` blank to use the local assistant. To enable live Sarvam services, put the key in the backend's ignored `.env` file and restart the FastAPI process. Keep the key out of the frontend and out of Git. The key is independent of Supabase credentials. A configured key triggers live requests, including in demo mode, which may consume credits.

## Try the key-free demo

Choose the matching language in your profile. These examples work with the assistant’s quick prompts.

| Try in English | Try in Hindi | Result |
| --- | --- | --- |
| I have a family video call tomorrow at 10 AM. Everyone will bring an old photo. | कल सुबह 10 बजे परिवार का वीडियो कॉल है। सब एक पुरानी तस्वीर लेकर आएँगे। | Conversation starter and private event draft |
| I used to write poetry in college. | मैं कॉलेज में कविताएँ लिखता था। | A draft with just the topic |
| Remind me to call home tomorrow at 6 PM. | कल शाम 6 बजे घर फ़ोन करने की याद दिलाना। | Personal reminder |
| Let’s talk about my day. | आज के दिन की बात करें। | A check-in question |

The demo uses local rules. Try an explicit day and time such as “tomorrow at 10 AM”, “2027-05-18 at 14:00” or “in 30 minutes”. The demo phrasebook translates common labels and sample family stories. Other text remains in its original language. Typed prompts work without microphone access. Browser dictation may use a browser vendor’s speech service after consent. Playback without a key requires an installed local voice.

## What goes to Sarvam

| Action | Provider request |
| --- | --- |
| Submit a chat message | [Chat completions](https://docs.sarvam.ai/api-reference/chat/chat-completions-v2) receives the message, up to eight recent entries in the user's conversation, local time, language and instructions. The personal assistant uses `sarvam-105b` and elder mode uses `sarvam-105b-conversations`. |
| Dictate with the microphone | [Saaras v4](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) receives a short audio file and the profile's language code. The app stops at 28 seconds to stay below the REST limit of 30 seconds. The backend closes the upload and does not keep a recording. Review the transcript before sending. |
| Listen to a reply | [Bulbul v4 Flash](https://docs.sarvam.ai/api-reference/text-to-speech/convert) receives the selected text and language. The backend returns decoded WAV audio. |
| Share across languages | [Mayura v1](https://docs.sarvam.ai/api-reference/text/translate-text) receives the approved summary for translation. On failure the notification keeps the original wording. |

The chat model returns a JSON reply and, optionally, a proposed event, memory or reminder. The API rejects extra fields, including permissions or recipient lists. It resolves named family members locally and checks proposed times against the user’s words. Review the subject, time, summary and audience before sharing. Models can misinterpret speech and dates. Private reminders are added to the user's reminder list without a family notification.

## Verification

Run `uv run pytest tests/test_ai.py` in `backend/`. The tests use a fake HTTP transport for Sarvam responses. Once a key is available, use synthetic data to check an English family video call prompt, a Hindi recording, WAV playback and a shared summary received by the other language profile. Check access and credits in the [Sarvam dashboard](https://indus.sarvam.ai/) if the server reports an authorization or payment error.
