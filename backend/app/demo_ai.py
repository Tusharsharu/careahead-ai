"""Demo AI: used when no Claude API key is set. Always labelled "Demo" in the app.

It does not understand language. It looks for a small list of everyday
symptom phrases and fills in a fixed reply. Like the real AI, it only
suggests a level, and the safety rules make the final decision.

Demo levels (not yet clinically reviewed, see docs/SAFETY_RULES.md):
- "All good" and no symptoms found: green.
- Only everyday symptoms, and no long-term condition in the profile: green.
- Any symptom, and a long-term condition in the profile: yellow.
- Anything it cannot recognise: yellow (unsure means yellow).
"""

import re

from app.ai import ValidatedCheck
from app.safety.red_flags import normalise, phrase_matches

# symptom name -> phrases (English, Hindi, Hinglish)
SYMPTOMS = {
    "cough": ("cough", "khansi", "khasi", "खांसी", "खाँसी"),
    "cold or runny nose": (
        "cold", "runny nose", "blocked nose", "sardi", "zukam", "jukam", "nazla",
        "सर्दी", "जुकाम", "नाक बह",
    ),
    "sneezing": ("sneez", "chheenk", "chhink", "छींक"),
    "sore throat": ("sore throat", "throat pain", "gale me dard", "gala kharab", "गले में दर्द", "गला खराब"),
    "headache": ("headache", "head pain", "sir dard", "sar dard", "sir me dard", "सिर दर्द", "सिर में दर्द"),
    "tiredness": ("tired", "fatigue", "thakan", "thakaan", "kamzori", "थकान", "कमजोरी"),
    "poor sleep": (
        "slept less", "slept badly", "poor sleep", "cant sleep", "not sleeping", "neend nahi",
        "neend kam", "नींद नहीं", "नींद कम",
    ),
    "body ache": ("body ache", "body pain", "badan dard", "badan me dard", "बदन दर्द"),
    "fever": ("fever", "bukhar", "bukhaar", "बुखार"),
    "stomach pain": ("stomach pain", "stomach ache", "pet dard", "pet me dard", "पेट दर्द", "पेट में दर्द"),
    "vomiting": ("vomit", "ulti", "उल्टी"),
    "loose motions": ("loose motion", "diarrh", "dast", "दस्त"),
    "dizziness": ("dizzy", "dizziness", "chakkar", "चक्कर"),
    "itching or rash": ("rash", "itch", "khujli", "खुजली"),
}

# Symptoms the demo may call green when there is no long-term condition.
EVERYDAY = {"cough", "cold or runny nose", "sneezing", "sore throat", "headache", "tiredness", "poor sleep"}

ALL_GOOD = (
    "all good", "feel fine", "feeling fine", "feel good", "no symptoms", "nothing wrong",
    "theek hu", "thik hu", "theek hoon", "sab theek", "sab badhiya",
    "ठीक हूं", "ठीक हूँ", "सब ठीक",
)

_SYMPTOM_PHRASES = {
    name: [normalise(p) for p in phrases] for name, phrases in SYMPTOMS.items()
}
_ALL_GOOD_PHRASES = [normalise(p) for p in ALL_GOOD]


def find_symptoms(message: str) -> list[str]:
    words = normalise(message)
    return [
        name for name, phrases in _SYMPTOM_PHRASES.items()
        if any(phrase_matches(words, phrase) for phrase in phrases)
    ]


def _is_hindi(message: str) -> bool:
    return re.search(r"[\u0900-\u097F]", message) is not None


def demo_check(message: str, answers: dict[str, str], profile: dict) -> ValidatedCheck:
    symptoms = find_symptoms(message)
    words = normalise(message)
    all_good = any(phrase_matches(words, phrase) for phrase in _ALL_GOOD_PHRASES)
    has_condition = bool(profile.get("conditions"))

    if not symptoms and all_good:
        level, kind = "green", "all_good"
    elif not symptoms:
        level, kind = "yellow", "unclear"
    elif has_condition:
        level, kind = "yellow", "condition"
    elif all(s in EVERYDAY for s in symptoms):
        level, kind = "green", "symptoms"
    else:
        level, kind = "yellow", "symptoms"

    return ValidatedCheck(reply=_reply(kind, symptoms, _is_hindi(message)), symptoms=symptoms,
                          suggested_level=level)


def _reply(kind: str, symptoms: list[str], hindi: bool) -> str:
    noted = ", ".join(symptoms)
    if hindi:
        return {
            "all_good": "यह सुनकर अच्छा लगा कि आप ठीक हैं। कुछ भी बदले तो फिर से चेक-इन करें।",
            "unclear": "डेमो मोड में मैं आपकी बात पूरी तरह नहीं समझ पाया, इसलिए सावधानी रख रहा हूं। नीचे अगला कदम देखें।",
            "condition": f"बताने के लिए धन्यवाद। मैंने नोट किया: {noted}। आपकी प्रोफ़ाइल में एक पुरानी बीमारी दर्ज है, इसलिए डॉक्टर से बात करना बेहतर है।",
            "symptoms": f"बताने के लिए धन्यवाद। मैंने नोट किया: {noted}। नीचे अगला कदम देखें, और कुछ बदले तो फिर से चेक-इन करें।",
        }[kind]
    return {
        "all_good": "Good to hear you're feeling fine. Check in again if anything changes.",
        "unclear": "In demo mode I couldn't fully understand that, so I'm playing it safe. Please see the next step below.",
        "condition": f"Thanks for telling me. I noted: {noted}. Your profile mentions a long-term condition, so it's safer to talk to a doctor.",
        "symptoms": f"Thanks for telling me. I noted: {noted}. Please see the next step below, and check in again if anything changes.",
    }[kind]
