"""Profile language validation, provider locales and localized inbox text."""

from typing import Literal

Language = Literal["en", "hi", "bn", "bho", "mr", "ta", "te", "gu", "kn", "ml", "or", "pa"]

REPLY_LANGUAGES = {
    "en": "English",
    "hi": "Hindi in Devanagari",
    "bn": "Bengali in Bengali script",
    "bho": "Bhojpuri in Devanagari",
    "mr": "Marathi in Devanagari",
    "ta": "Tamil in Tamil script",
    "te": "Telugu in Telugu script",
    "gu": "Gujarati in Gujarati script",
    "kn": "Kannada in Kannada script",
    "ml": "Malayalam in Malayalam script",
    "or": "Odia in Odia script",
    "pa": "Punjabi in Gurmukhi script",
}


def sarvam_locale(language: str) -> str:
    code = language.lower().split("-")[0]
    # Sarvam speech and Mayura have no dedicated Bhojpuri locale.
    if code == "bho":
        return "hi-IN"
    # Browsers use ISO 'or' for Odia. Sarvam's speech and translation endpoints use 'od'.
    if code in {"or", "od"}:
        return "od-IN"
    return f"{code}-IN" if code in REPLY_LANGUAGES else "en-IN"


# Templates use only the approved summary and the existing family display name.
REGIONAL_NUDGES = {
    "bn": {
        "checkin": "আজ দিনটা কেমন কাটছে? একটু কথা বলি।",
        "reminder": "মনে রাখবেন — {summary}",
        "memory": "{summary} — এ নিয়ে {name} এর সঙ্গে কথা বলুন।",
        "before": "{summary} ({when}) — {name} কে শুভেচ্ছা জানাবেন?",
        "after": "{summary} — {name} কে জিজ্ঞেস করুন কেমন গেল।",
    },
    "bho": {
        "checkin": "आज के दिन कइसन जात बा? तनी बतियाईं।",
        "reminder": "याद राखीं — {summary}",
        "memory": "{summary} — एह बारे में {name} से बतियाईं।",
        "before": "{summary} ({when}) — {name} के शुभकामना दीं।",
        "after": "{summary} — {name} से पूछीं कइसन रहल।",
    },
    "mr": {
        "checkin": "आजचा दिवस कसा चाललाय? थोडं बोलूया.",
        "reminder": "लक्षात ठेवा — {summary}",
        "memory": "{summary} — याबद्दल {name} यांच्याशी बोला.",
        "before": "{summary} ({when}) — {name} यांना शुभेच्छा द्या.",
        "after": "{summary} — कसं झालं ते {name} यांना विचारा.",
    },
    "ta": {
        "checkin": "இன்று உங்கள் நாள் எப்படி இருக்கிறது? கொஞ்சம் பேசலாமா?",
        "reminder": "நினைவூட்டல் — {summary}",
        "memory": "{summary} — இதைப் பற்றி {name} உடன் பேசுங்கள்.",
        "before": "{summary} ({when}) — {name} அவர்களுக்கு வாழ்த்து சொல்லலாமா?",
        "after": "{summary} — எப்படி இருந்தது என்று {name} அவர்களிடம் கேளுங்கள்.",
    },
    "te": {
        "checkin": "ఈ రోజు ఎలా గడుస్తోంది? కాసేపు మాట్లాడుకుందామా?",
        "reminder": "గుర్తుంచుకోండి — {summary}",
        "memory": "{summary} — దీని గురించి {name} తో మాట్లాడండి.",
        "before": "{summary} ({when}) — {name} కు శుభాకాంక్షలు చెప్పండి.",
        "after": "{summary} — ఎలా జరిగిందో {name} ను అడగండి.",
    },
    "gu": {
        "checkin": "આજનો દિવસ કેવો જાય છે? થોડી વાત કરીએ?",
        "reminder": "યાદ રાખો — {summary}",
        "memory": "{summary} — આ વિશે {name} સાથે વાત કરો.",
        "before": "{summary} ({when}) — {name} ને શુભેચ્છા આપશો?",
        "after": "{summary} — {name} ને પૂછો કે કેવું રહ્યું.",
    },
    "kn": {
        "checkin": "ಇಂದು ದಿನ ಹೇಗೆ ಸಾಗುತ್ತಿದೆ? ಸ್ವಲ್ಪ ಮಾತನಾಡೋಣವೇ?",
        "reminder": "ನೆನಪಿಡಿ — {summary}",
        "memory": "{summary} — ಇದರ ಬಗ್ಗೆ {name} ಅವರೊಂದಿಗೆ ಮಾತನಾಡಿ.",
        "before": "{summary} ({when}) — {name} ಅವರಿಗೆ ಶುಭ ಹಾರೈಸುವಿರಾ?",
        "after": "{summary} — ಹೇಗಾಯಿತು ಎಂದು {name} ಅವರನ್ನು ಕೇಳಿ.",
    },
    "ml": {
        "checkin": "ഇന്ന് എങ്ങനെയുണ്ട്? അല്പം സംസാരിക്കാം?",
        "reminder": "ഓർക്കുക — {summary}",
        "memory": "{summary} — ഇതിനെക്കുറിച്ച് {name} എന്നയാളോട് സംസാരിക്കൂ.",
        "before": "{summary} ({when}) — {name} എന്നയാൾക്ക് ആശംസകൾ നേരാമോ?",
        "after": "{summary} — എങ്ങനെയുണ്ടായിരുന്നു എന്ന് {name} എന്നയാളോട് ചോദിക്കൂ.",
    },
    "or": {
        "checkin": "ଆଜି ଦିନଟି କେମିତି କଟୁଛି? ଟିକେ କଥା ହେବା?",
        "reminder": "ମନେ ରଖନ୍ତୁ — {summary}",
        "memory": "{summary} — ଏ ବିଷୟରେ {name}ଙ୍କ ସହ କଥା ହୁଅନ୍ତୁ।",
        "before": "{summary} ({when}) — {name}ଙ୍କୁ ଶୁଭେଚ୍ଛା ଜଣାଇବେ କି?",
        "after": "{summary} — କେମିତି ହେଲା ବୋଲି {name}ଙ୍କୁ ପଚାରନ୍ତୁ।",
    },
    "pa": {
        "checkin": "ਅੱਜ ਦਿਨ ਕਿਵੇਂ ਲੰਘ ਰਿਹਾ ਹੈ? ਥੋੜ੍ਹੀ ਗੱਲ ਕਰੀਏ?",
        "reminder": "ਯਾਦ ਰੱਖੋ — {summary}",
        "memory": "{summary} — ਇਸ ਬਾਰੇ {name} ਨਾਲ ਗੱਲ ਕਰੋ।",
        "before": "{summary} ({when}) — {name} ਨੂੰ ਸ਼ੁਭਕਾਮਨਾਵਾਂ ਦਿਓ।",
        "after": "{summary} — {name} ਨੂੰ ਪੁੱਛੋ ਕਿ ਕਿਵੇਂ ਰਿਹਾ।",
    },
}
