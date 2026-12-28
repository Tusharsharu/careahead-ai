# Safety Rules

> **Not yet clinically reviewed.** Every rule below was written for a
> hackathon prototype and has not been checked by a doctor. Do not use it
> for real medical decisions.

CareAhead is not an emergency service and does not diagnose or prescribe.

The code is in `backend/app/safety/`. Tests are in `backend/tests/` (`test_safety.py`, `test_environment.py`, `test_band.py`, `test_follow_ups.py`, `test_doctor_medicine.py`).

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
| Poor air + breathing condition + cough-type symptom (see below) | At least yellow |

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

## Next-step text for each level (`routes/chat.py`)

Written by us, not by the AI. Shown under every result.

- **Green:** "This looks like a low-concern pattern. Rest, drink water and keep an eye on how you feel. Check in again if it gets worse or something new appears."
- **Yellow:** "Please talk to a doctor soon about this. If it gets worse, or you notice any warning sign such as chest pain or trouble breathing, call 112."
- **Red:** the emergency response above. On red, the AI's reply is hidden, so only the fixed emergency text and the "Call 112" button are shown.

## What the AI is allowed to do (`ai.py`)

- It gets the user's message, the warning-sign answers, and the age, conditions, allergies and medicines from the profile. It never gets the user's name or email.
- It must answer in a fixed format (structured output): a short reply, the symptoms it noticed, and a suggested level.
- The system prompt tells it never to diagnose, never to name or dose a medicine, and not to invent medical facts.
- Its suggested level can only raise the final level. Its symptoms are checked again against the red-flag rules.
- If the AI fails, times out, refuses, or returns bad output, the result is yellow.

## Demo AI (`demo_ai.py`)

When no Claude API key is set, a rule-based demo replaces the AI. The app labels its reply "Demo". It does not understand language: it looks for a short list of everyday symptom phrases (English, Hindi, Hinglish) and fills in a fixed reply. It never names a disease or a medicine.

Its suggested level, which, like the AI's, can only raise the final level:

| Situation | Suggested level |
|---|---|
| "All good" phrase and no symptom found | Green |
| Only everyday symptoms (cough, cold or runny nose, sneezing, sore throat, headache, tiredness, poor sleep), and no long-term condition in the profile | Green |
| Any other symptom (for example fever, vomiting, loose motions, dizziness) | Yellow |
| Any symptom, and a long-term condition in the profile | Yellow |
| Nothing it can recognise | Yellow |

## Air quality (`air.py`)

Weather and air quality come from OpenWeatherMap (free plan, with our own
API key), called only from the backend. (We first used Open-Meteo, but its
free API limits each server address, and our cloud server shares its address
with other apps, so it was refused.) We send only the coordinates of the city the user picked
from a fixed list, never anything about the user. Location is used only
with location consent; turning it off also deletes the saved city.

**From PM2.5 to US AQI.** OpenWeatherMap gives the PM2.5 concentration
(µg/m³). We turn it into a US AQI with the US EPA method: truncate to one
decimal, find the band, then
`AQI = (AQI_hi − AQI_lo) / (C_hi − C_lo) × (C − C_lo) + AQI_lo`, rounded to
the nearest whole number. Breakpoints are the US EPA PM2.5 breakpoints as
updated in February 2024 (EPA fact sheet "Final Updates to the Air Quality
Index for Particulate Matter"; formula and truncation from the EPA "Technical
Assistance Document for the Reporting of Daily Air Quality"):

| PM2.5 (µg/m³) | US AQI |
|---|---|
| 0.0–9.0 | 0–50 |
| 9.1–35.4 | 51–100 |
| 35.5–55.4 | 101–150 |
| 55.5–125.4 | 151–200 |
| 125.5–225.4 | 201–300 |
| 225.5 and up | Hazardous; we report 301 |

Known limits, all to be checked in a clinical review:

- The EPA AQI for PM2.5 is meant for a 24-hour average. We use the current
  reading, so our number can differ from official daily AQI reports.
- We use PM2.5 only. The full AQI takes the highest of several pollutants
  (such as ozone), so ours can be lower than the official one.
- Above 225.4 µg/m³ we did not verify the top breakpoint, so we report 301,
  the start of "Hazardous", instead of a higher number.

**AQI categories.** We use the US EPA AQI categories:

| US AQI | Category |
|---|---|
| 0–50 | Good |
| 51–100 | Moderate |
| 101–150 | Unhealthy for sensitive groups |
| 151–200 | Unhealthy |
| 201–300 | Very unhealthy |
| 301 and up | Hazardous |

"Poor air" in our rules means a US AQI of 101 or more ("Unhealthy for
sensitive groups" and above). The US EPA counts people with lung conditions
such as asthma as a sensitive group.

**Chat rule.** Poor air + a breathing condition in the profile (asthma or
COPD: `asthma`, `copd`, `दमा`, `अस्थमा`) + a cough-type symptom in the
message or the extracted symptoms (`cough`, `wheez`, `khansi`, `khasi`,
`खांसी`, `खाँसी`) gives at least yellow (reason `poor_air_breathing`).
It can never lower a level. If the weather service fails or no API key is
set, the rule is simply not applied; the other rules still decide.

**Home screen alert.** Shown for poor air + a breathing condition:

> Air quality in {city} is "{category}" today (US AQI {aqi}). Your profile
> lists a breathing condition, and the US EPA counts people with lung
> conditions such as asthma as more sensitive to poor air. Consider spending
> less time doing heavy activity outdoors, and follow any plan your doctor
> has given you. If you have trouble breathing, call 112.

**Demo AQI.** Demo user Rahul always gets a fixed US AQI of 172
("Unhealthy"), shown with a "Demo" label, so the demo works on any day.
Everyone else, including the other demo users, gets the real value.

## Fitness band insights (`band_rules.py`) — Demo

There is no real band. "Connect Band (Demo)" saves 14 days of sample data
(`band_demo.py`).

- **Usual** = the median of every day before the last 3 days (at least 7 days needed).
- **Recent** = the last 3 days. A change counts only if **all 3 days** show it.

| Metric | Change that is shown |
|---|---|
| Sleep | At least 20% below the usual |
| Resting heart rate | At least 5 bpm above the usual |
| Steps | At least 50% below the usual |

These thresholds were chosen by us for the prototype. **They are not
clinical thresholds.**

A band change never sets a level. It shows an insight card (what changed,
why it is shown) and asks the user to do a symptom check-in; the chat rules
then decide the level. Normal band data never cancels or lowers a red flag.
The text is made from fixed templates; no AI writes it.

| Demo user | Band story | Expected result |
|---|---|---|
| Aman | Normal | No insight |
| Priya | 3 nights of short sleep, resting heart rate above her usual | Check-in, then green when she feels fine |
| Rahul | 3 days of much lower steps (and the demo AQI above) | Check-in; a mild cough is yellow |
| Sunita | Normal | No insight; chest pain is still red |

## Follow-ups (`follow_up.py`)

- Only a **yellow** check gets a follow-up, **24 hours** later. Green needs
  none. Red shows the emergency response instead.
- A newer yellow check replaces an older follow-up that was not answered.
- There are no push notifications: the follow-up shows on Home and in Check-ins.
- Demo users can skip the 24-hour wait with "Show follow-up now (Demo)".

| Answer | What happens |
|---|---|
| Better | Follow-up closed: "Check in again if anything changes or something new appears." |
| Same | "It has not improved, so please talk to a doctor soon." with the 112 warning, and an offer of a demo doctor review |
| Worse | A new full check starts, so every safety rule runs again, with the 112 warning |

## Doctor review (Demo) (`routes/doctor.py`)

There is no real doctor. "Dr. Demo (fictional)" is played by whoever runs
the demo, in the "Doctor view (Demo)" screen.

- Offered only for **yellow** check-ins. Red check-ins are refused with the
  emergency response. Green check-ins are refused.
- The doctor sees a summary: level, extracted symptoms, age, conditions,
  allergies and current medicines. Never the user's own words, name or email.
- Approve and decline give fixed notes. Both end with the 112 warning.

## Medicine refill (Demo) (`routes/medicine.py`)

- Opens only after the demo doctor **approves** a review. One order per approval.
- The user can only refill medicines **already in their own profile**.
  CareAhead never suggests, adds or changes a medicine or dose.
- Nothing is ordered or delivered. The status timeline is fake and based on
  time since ordering: placed, packed (2 min), out for delivery (5 min),
  delivered (10 min).

## Voice input

Voice uses the browser's own speech recognition (English `en-IN` or Hindi
`hi-IN`). The text goes into the message box. The user checks it and sends
it, and all the usual rules run. The browser's speech service (for example
Apple or Google) hears the audio; the app says so next to the mic button.
Browsers only allow the microphone on HTTPS or localhost.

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
