# Live voice in Vayam

The Assistant has two separate speech paths. Dictation lets you review a message before sending it to chat. **Live voice** opens a hands-free Sarvam Voice Agents call. Calls never create Vayam chat messages, reminders, events or sharing requests.

## Configure a connected deployment

1. Use the signed-in configuration in [.env.example](.env.example). Set `DEMO_MODE=false`, configure Supabase and use a database separate from the local demo. Configure the matching frontend Supabase URL and publishable key. Connected guest calls require a positive `GUEST_CALLS_PER_HOUR` limit. The standalone offline APK cannot start calls.
2. In Sarvam Voice Agents, create an agent, choose a speaker and enable Bengali, English, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Commit the version and make sure the active agent uses it. Use a conversation-only agent with no outbound actions, tools or webhooks. Review the provider's recording and retention settings before inviting testers.
3. Add the following values to the backend's ignored `.env` or server secrets. Use a key authorized for that agent's workspace. Never paste keys into chat, the frontend or Git.

```dotenv
SARVAM_VOICE_API_KEY=
SARVAM_VOICE_ORG_ID=
SARVAM_VOICE_WORKSPACE_ID=
SARVAM_VOICE_APP_ID=
```

4. Restart FastAPI. Run `npm ci` in the frontend and start Vite or rebuild the connected frontend. Use HTTPS or localhost. Check that `/api/config` contains `"voice_agent": true`. This flag checks configuration presence only.
5. Sign in and open **Assistant → Live voice → Start call**. Allow the microphone. Ask a short question, listen for the response, mute and unmute, then end the call. Verify the microphone indicator turns off. A live call can consume credits. Test with fictional details.

## Check the opening line

Choose a language in Vayam before starting a call. Each new session sends the saved language as `initial_language_name` and a single [localized greeting](../frontend/src/i18n/calls.ts) as `initial_bot_message`. The language must be enabled on the Sarvam agent. A changed preference takes effect on the next call. Bhojpuri uses a Bhojpuri greeting with the Hindi voice.

For a quick check, try one call in Bengali, end it, switch to Gujarati and start again. Check that the first words and the next reply are in Gujarati and that the default greeting is never repeated.

## Suggested agent instructions

> You are Vayam's AI conversation companion. Introduce yourself as AI. Use the initial language selected by the app throughout the call. Do not repeat the opening greeting or add a second introduction. Keep sentences short and warm. Ask one question at a time. You can help someone think of a question to ask a relative or practice a conversation. You cannot see family profiles or saved chats. Never claim to have saved a reminder, called someone or shared anything. If asked to share or save a plan, direct the caller to the regular assistant, where they can review the details. Respect requests to stop. Do not ask for passwords, account codes or sensitive information.

## Data flow

The [Sarvam Web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) requests a single-use WebSocket URL through FastAPI. The authenticated route verifies the signed-in user. A separate guest route [limits session starts](../docs/SETUP.md#guest-text-chat). Both use the fixed agent from server settings. The browser connects directly to Sarvam with a random per-call identifier and a language preference. No chat history or family contact details are supplied by Vayam. Speech is processed by Sarvam under your workspace policies.

The tests use mock responses and synthetic audio. They do not establish that your workspace, billing or published agent is ready.
