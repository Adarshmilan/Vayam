"""Explicit opt-in smoke test. Makes paid API calls using fictional inputs only."""

import asyncio
from datetime import datetime
from zoneinfo import ZoneInfo

from app.ai import AIError, Sarvam
from app.database import Settings


async def main() -> None:
    provider = Sarvam(Settings().sarvam_api_key)
    if not provider.enabled:
        raise SystemExit("SARVAM_API_KEY is not configured.")
    failed = []
    now = datetime.now(ZoneInfo("Asia/Kolkata"))
    for elder, language, prompt, expected in [
        (
            False,
            "en",
            "I have a family video call tomorrow at 10 AM. Everyone will bring an old photo.",
            "event",
        ),
        (True, "hi", "मैं कॉलेज में कविताएँ लिखता था।", "memory"),
    ]:
        try:
            reply = await provider.chat(prompt, language, now=now, elder=elder)
            kind = reply.candidate.kind if reply.candidate else "no draft"
            print(f"Chat ({language}): {len(reply.reply)} characters, {kind}")
            if kind != expected:
                failed.append("draft: " + language)
        except AIError as error:
            print(f"Chat ({language}): {error}")
            failed.append("chat: " + language)
            if "reach Sarvam" in str(error) or "key and model" in str(error):
                break
    try:
        result = await provider.translate("Family video call", "hi")
        print("Translation:", result)
        if not any("\u0900" <= c <= "\u097f" for c in result):
            failed.append("Hindi translation")
    except AIError as error:
        print("Translation:", error)
        failed.append("translation")
    try:
        data = await provider.speak("नमस्ते, आज आपका दिन कैसा रहा?", "hi")
        print(f"Speech: {len(data)} bytes, WAV")
        text = await provider.transcribe(data, "audio/wav", "hi")
        print("Transcript:", text)
        if "दिन" not in text:
            failed.append("speech round trip")
    except AIError as error:
        print("Speech:", error)
        failed.append("speech")
    if failed:
        raise SystemExit("Review " + ", ".join(failed))


if __name__ == "__main__":
    asyncio.run(main())
