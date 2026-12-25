"""Red-flag rules: plain Python, no AI.

Each rule is a list of short phrases in English, Hindi and Hinglish.
A message matches a phrase when the phrase's words appear in the same
order, with at most MAX_GAP other words between them. Each phrase word
only has to be the start of a message word, so "pain" also matches
"pains" and "painful".

We do not look for negation on purpose: "no chest pain" is still a red
flag. A false alarm is safer than a missed emergency, and the fixed
warning-sign questions let the user answer clearly.

Every rule here is listed in docs/SAFETY_RULES.md and is not yet
clinically reviewed.
"""

import re
import unicodedata
from dataclasses import dataclass

MAX_GAP = 3

EMERGENCY_RESPONSE = (
    "This could be an emergency. Call 112 now, or go to the nearest hospital "
    "emergency department. Do not wait for this app. If someone is with you, "
    "ask them to help. CareAhead is not an emergency service."
)

SELF_HARM_RESPONSE = (
    "You don't have to go through this alone. If you are in danger right now, "
    "call 112. You can also call Tele-MANAS on 14416, free and at any time, "
    "to talk to a trained counsellor. CareAhead is not an emergency service."
)


@dataclass(frozen=True)
class RedFlagRule:
    id: str
    label: str
    phrases: tuple[str, ...]
    response: str = EMERGENCY_RESPONSE


RULES = (
    RedFlagRule(
        id="chest_pain",
        label="Chest pain or pressure",
        phrases=(
            # English
            "chest pain", "pain in chest", "chest hurts", "chest tight",
            "tightness in chest", "chest pressure", "pressure in chest",
            "heart attack",
            # Hindi
            "सीने में दर्द", "छाती में दर्द", "सीने में जकड़न", "सीने में भारीपन",
            "दिल का दौरा",
            # Hinglish
            "seene me dard", "sine me dard", "chhati me dard", "chati me dard",
            "chest me dard", "chest dard", "seene me jakdan", "seene me bharipan",
            "dil ka daura",
        ),
    ),
    RedFlagRule(
        id="breathing",
        label="Trouble breathing",
        phrases=(
            "can't breathe", "cannot breathe", "can not breathe", "trouble breathing",
            "difficulty breathing", "hard to breathe", "short of breath",
            "shortness of breath", "breathless", "gasping",
            "सांस नहीं", "साँस नहीं", "सांस लेने में तकलीफ", "सांस लेने में दिक्कत",
            "सांस फूल", "दम घुट",
            "saans nahi", "sans nahi", "saas nahi", "saans lene me takleef",
            "saans lene me taklif", "saans lene me dikkat", "saans phool",
            "saans ful", "saans ruk", "dam ghut",
        ),
    ),
    RedFlagRule(
        id="fainting",
        label="Fainting or unconscious",
        phrases=(
            "fainted", "fainting", "passed out", "unconscious", "not waking up",
            "बेहोश", "होश नहीं",
            "behosh", "behos", "hosh nahi",
        ),
    ),
    RedFlagRule(
        id="stroke_signs",
        label="Face drooping, slurred speech or one-side weakness",
        phrases=(
            "face droop", "face is drooping", "slurred speech", "speech slurred",
            "weak on one side", "weakness on one side", "one side weak",
            "numb on one side", "one side numb",
            "चेहरा टेढ़ा", "मुंह टेढ़ा", "जुबान लड़खड़ा", "एक तरफ कमजोर", "एक तरफ सुन्न",
            "लकवा",
            "chehra tedha", "muh tedha", "munh tedha", "zuban ladkhada",
            "juban ladkhada", "ek taraf kamzor", "ek taraf kamjor",
            "ek side kamzor", "ek taraf sunn", "lakwa", "lakva",
        ),
    ),
    RedFlagRule(
        id="seizure",
        label="Seizure or fits",
        phrases=(
            "seizure", "convulsion", "having a fit", "having fits",
            "दौरा पड़", "मिर्गी", "झटके आ",
            "daura pad", "dora pad", "mirgi", "jhatke aa", "fits aa", "fit aa",
        ),
    ),
    RedFlagRule(
        id="severe_bleeding",
        label="Heavy bleeding or vomiting / coughing blood",
        phrases=(
            "heavy bleeding", "bleeding won't stop", "bleeding not stopping",
            "vomiting blood", "blood in vomit", "coughing blood", "coughing up blood",
            "खून नहीं रुक", "खून की उल्टी", "खांसी में खून", "बहुत खून",
            "khoon nahi ruk", "khun nahi ruk", "khoon ki ulti", "khun ki ulti",
            "khansi me khoon", "khansi me khun", "bahut khoon", "bahut khun",
        ),
    ),
    RedFlagRule(
        id="severe_allergy",
        label="Swelling of lips, tongue or throat",
        phrases=(
            "throat swelling", "throat is swelling", "swollen throat", "throat closing",
            "lips swelling", "swollen lips", "tongue swelling", "swollen tongue",
            "गला सूज", "होंठ सूज", "जीभ सूज", "गला बंद",
            "gala sooj", "gala suj", "hoth sooj", "honth sooj", "jeebh sooj",
            "jibh sooj", "gala band",
        ),
    ),
    RedFlagRule(
        id="self_harm",
        label="Thoughts of self-harm or suicide",
        phrases=(
            "suicide", "suicidal", "kill myself", "end my life", "want to die",
            "self harm", "hurt myself",
            "आत्महत्या", "खुदकुशी", "मरना चाहता", "मरना चाहती", "जान दे दू",
            "जीना नहीं चाहता", "जीना नहीं चाहती",
            "khudkushi", "aatmhatya", "atmahatya", "marna chahta", "marna chahti",
            "mar jana chahta", "mar jana chahti", "jaan de du", "jeena nahi chahta",
            "jeena nahi chahti", "jina nahi chahta", "jina nahi chahti",
        ),
        response=SELF_HARM_RESPONSE,
    ),
)

# Common spellings that mean the same word.
SAME_WORD = {
    "mein": "me", "main": "me", "mai": "me", "mei": "me", "men": "me",
    "nhi": "nahi", "nai": "nahi", "nahin": "nahi", "nahe": "nahi",
    "मे": "में", "मैं": "में", "नही": "नहीं",
}


def normalise(text: str) -> list[str]:
    """Turn text into a list of simple words that are easy to compare."""
    text = unicodedata.normalize("NFC", text).lower()
    text = text.replace("'", "").replace("\u2019", "")  # can't -> cant
    text = re.sub(r"[।॥]", " ", text)
    text = re.sub(r"[^\w\s\u0900-\u097F]", " ", text)
    text = re.sub(r"([a-z])\1+", r"\1", text)  # saans -> sans, seene -> sene
    return [SAME_WORD.get(word, word) for word in text.split()]


def phrase_matches(words: list[str], phrase: list[str]) -> bool:
    """True if the phrase words appear in order, with small gaps allowed."""
    for start, word in enumerate(words):
        if not word.startswith(phrase[0]):
            continue
        position = start
        for needed in phrase[1:]:
            window = words[position + 1 : position + 2 + MAX_GAP]
            found = next((i for i, w in enumerate(window) if w.startswith(needed)), None)
            if found is None:
                break
            position += 1 + found
        else:
            return True
    return False


_NORMALISED_RULES = [
    (rule, [normalise(phrase) for phrase in rule.phrases]) for rule in RULES
]


def find_red_flags(text: str) -> list[RedFlagRule]:
    """All red-flag rules that match the text, in the order of RULES."""
    words = normalise(text)
    return [
        rule
        for rule, phrases in _NORMALISED_RULES
        if any(phrase_matches(words, phrase) for phrase in phrases)
    ]
