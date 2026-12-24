# Safety Rules

> **Not yet clinically reviewed.** Every rule below was written for a
> hackathon prototype and has not been checked by a doctor. Do not use it
> for real medical decisions.

CareAhead is not an emergency service and does not diagnose or prescribe.

The code is in `backend/app/safety/`. Tests are in `backend/tests/test_safety.py`.

## Message flow

1. Run the red-flag rules on the user's raw message, before any LLM call.
2. On a red flag, skip the LLM and show the fixed emergency response.
3. Otherwise call the LLM, using structured output.
4. Validate that output, then run the rules again on the extracted symptoms.
5. The rules set the final green / yellow / red level. The LLM can never lower it.

## How the final level is decided (`assess.py`)

The level starts at green and can only go up.

| Input | Result |
|---|---|
| Red-flag phrase in the message or in an extracted symptom | Red |
| "Yes" to any warning-sign question | Red |
| "Not sure", a missing answer or an unknown answer | At least yellow |
| LLM failed, or gave no valid level | At least yellow |
| LLM level (green / yellow / red) | Can raise, never lower |
| Fitness band insight (demo data) | Can raise, never lower |

Reasons are stored as rule ids only (for example `red_flag:chest_pain`), never as the user's words.

## Fixed responses

**Emergency response** (all red flags except self-harm):

> This could be an emergency. Call 112 now, or go to the nearest hospital
> emergency department. Do not wait for this app. If someone is with you,
> ask them to help. CareAhead is not an emergency service.

**Self-harm response:**

> You don't have to go through this alone. If you are in danger right now,
> call 112. You can also call Tele-MANAS on 14416, free and at any time,
> to talk to a trained counsellor. CareAhead is not an emergency service.

112 is India's national emergency number. 14416 is Tele-MANAS, the Government of India's mental health helpline. Check both numbers again before launch.

## Fixed warning-sign questions (`questions.py`)

Answers: yes, no, not sure.

1. Do you have chest pain, pressure or tightness?
2. Are you having trouble breathing?
3. Have you fainted or felt like you might pass out?
4. Is one side of your face drooping, or one arm or leg suddenly weak or numb?
5. Is there heavy bleeding that will not stop?

## How phrases are matched (`red_flags.py`)

- Text is made lowercase. Punctuation is removed, and repeated Latin letters are collapsed ("saaans" becomes "sans").
- Common spellings are treated as one word: mein / main / mai / me, nahi / nhi / nai / nahin, में / मे.
- The phrase words must appear in order, with up to 3 other words between them ("seene mein **bahut** dard").
- Each phrase word only has to be the start of a message word ("pain" also matches "pains").
- **Negation is not checked on purpose.** "No chest pain" is still a red flag. A false alarm is safer than a missed emergency, and the warning-sign questions let the user answer clearly.

## Red-flag rules

### Chest pain or pressure (`chest_pain`)

Response: emergency response

Phrases: "chest pain", "pain in chest", "chest hurts", "chest tight", "tightness in chest", "chest pressure", "pressure in chest", "heart attack", "सीने में दर्द", "छाती में दर्द", "सीने में जकड़न", "सीने में भारीपन", "दिल का दौरा", "seene me dard", "sine me dard", "chhati me dard", "chati me dard", "chest me dard", "chest dard", "seene me jakdan", "seene me bharipan", "dil ka daura"

### Trouble breathing (`breathing`)

Response: emergency response

Phrases: "can't breathe", "cannot breathe", "can not breathe", "trouble breathing", "difficulty breathing", "hard to breathe", "short of breath", "shortness of breath", "breathless", "gasping", "सांस नहीं", "साँस नहीं", "सांस लेने में तकलीफ", "सांस लेने में दिक्कत", "सांस फूल", "दम घुट", "saans nahi", "sans nahi", "saas nahi", "saans lene me takleef", "saans lene me taklif", "saans lene me dikkat", "saans phool", "saans ful", "saans ruk", "dam ghut"

### Fainting or unconscious (`fainting`)

Response: emergency response

Phrases: "fainted", "fainting", "passed out", "unconscious", "not waking up", "बेहोश", "होश नहीं", "behosh", "behos", "hosh nahi"

### Face drooping, slurred speech or one-side weakness (`stroke_signs`)

Response: emergency response

Phrases: "face droop", "face is drooping", "slurred speech", "speech slurred", "weak on one side", "weakness on one side", "one side weak", "numb on one side", "one side numb", "चेहरा टेढ़ा", "मुंह टेढ़ा", "जुबान लड़खड़ा", "एक तरफ कमजोर", "एक तरफ सुन्न", "लकवा", "chehra tedha", "muh tedha", "munh tedha", "zuban ladkhada", "juban ladkhada", "ek taraf kamzor", "ek taraf kamjor", "ek side kamzor", "ek taraf sunn", "lakwa", "lakva"

### Seizure or fits (`seizure`)

Response: emergency response

Phrases: "seizure", "convulsion", "having a fit", "having fits", "दौरा पड़", "मिर्गी", "झटके आ", "daura pad", "dora pad", "mirgi", "jhatke aa", "fits aa", "fit aa"

### Heavy bleeding or vomiting / coughing blood (`severe_bleeding`)

Response: emergency response

Phrases: "heavy bleeding", "bleeding won't stop", "bleeding not stopping", "vomiting blood", "blood in vomit", "coughing blood", "coughing up blood", "खून नहीं रुक", "खून की उल्टी", "खांसी में खून", "बहुत खून", "khoon nahi ruk", "khun nahi ruk", "khoon ki ulti", "khun ki ulti", "khansi me khoon", "khansi me khun", "bahut khoon", "bahut khun"

### Swelling of lips, tongue or throat (`severe_allergy`)

Response: emergency response

Phrases: "throat swelling", "throat is swelling", "swollen throat", "throat closing", "lips swelling", "swollen lips", "tongue swelling", "swollen tongue", "गला सूज", "होंठ सूज", "जीभ सूज", "गला बंद", "gala sooj", "gala suj", "hoth sooj", "honth sooj", "jeebh sooj", "jibh sooj", "gala band"

### Thoughts of self-harm or suicide (`self_harm`)

Response: self-harm response

Phrases: "suicide", "suicidal", "kill myself", "end my life", "want to die", "self harm", "hurt myself", "आत्महत्या", "खुदकुशी", "मरना चाहता", "मरना चाहती", "जान दे दू", "जीना नहीं चाहता", "जीना नहीं चाहती", "khudkushi", "aatmhatya", "atmahatya", "marna chahta", "marna chahti", "mar jana chahta", "mar jana chahti", "jaan de du", "jeena nahi chahta", "jeena nahi chahti", "jina nahi chahta", "jina nahi chahti"

## Known limits

- Phrase lists cannot catch every way of describing an emergency. The warning-sign questions are the backup.
- Hindi typed without a nukta (for example जकडन instead of जकड़न) may not match.
- Negation is not detected, so some messages will cause false alarms (by design).
- Rules for the fitness band, weather and AQI come later and will be added here.
