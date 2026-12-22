# CareAhead AI --- Complete Project Brief

## 1. Project Overview

**Project name:** CareAhead AI\
**Tagline:** Your Personal AI Healthcare Companion

CareAhead AI is a personalized, proactive healthcare companion. It helps
people understand common health concerns, keep their health information
organised, identify warning signs, and connect with qualified medical
care from home.

The goal is not to replace doctors or act as an autonomous diagnosis or
prescription system. The goal is to make it easier for people to share
what they are experiencing, receive safe general guidance, and reach the
right level of care.

**Core philosophy:** The LLM talks. The rules decide. The doctor
approves.

## 2. The Problem

People often ignore common symptoms or struggle to decide what to do
next. Healthcare apps frequently behave like one-time symptom checkers
and may not take a user's medical history, allergies, previous medicine
reactions, or environmental conditions into account.

People may also find it inconvenient to visit a clinic for every minor
concern. At the same time, an AI-only answer can be unsafe if it
overlooks warning signs or medication risks.

## 3. The Solution

A user can describe how they feel using text or voice. CareAhead AI
gathers relevant context, such as:

-   Basic profile information, such as age.
-   Symptoms, when they started, and how severe they feel.
-   Known allergies and previous adverse medicine reactions.
-   Existing conditions and current medicines.
-   Relevant health history and recurring patterns.
-   User-reported body sensitivity or preferences.
-   Weather and air-quality information for the user's area, where
    permission and location data are available.

The app then provides an understandable next-step pathway. It can offer
general self-care information for suitable low-risk situations,
recommend contacting a qualified doctor when appropriate, or direct the
user to emergency care when warning signs are present.

Where a real, authorised pharmacy integration exists, the platform may
help users arrange delivery of doctor-approved medicines. A hackathon
demo must clearly label simulated doctor, prescription, and pharmacy
workflows as demonstrations rather than real services.

## 4. Main Features

### A. Personal Health Profile and Memory

A secure profile where users can maintain relevant health information,
including allergies, existing conditions, current medicines, previous
adverse reactions, and recurring symptoms.

Users should be able to review, correct, and delete their information.
Collect only information needed for the feature being used.

### B. Text and Voice Symptom Input

Users can explain their concern in simple language, including Hindi,
Hinglish, or English. Voice input can be converted to text before the
assistant asks relevant follow-up questions.

The assistant should ask only useful questions and avoid overwhelming
users with a long form.

### C. Personalised Health Guidance

The AI can explain general health information in plain language and use
the user's provided context to make the conversation more relevant. It
must clearly communicate uncertainty and must not claim to diagnose a
disease.

### D. Environmental Health Insights

Use weather and AQI data to provide contextual awareness, such as
poor-air-quality or extreme-heat alerts. Where a user has reported
relevant sensitivities or recurring patterns, explain why the conditions
may matter.

Do not claim that weather or AQI predicts a specific illness.
Environmental insights are awareness information, not a diagnosis or a
guarantee that a user will become sick.

### E. Medical Safety and Care Routing

Use a deterministic, doctor-reviewed safety rules layer alongside the
LLM. It should check for configured warning signs, known allergies, and
medication safety concerns before any care pathway is shown.

The proposed three-level routing model is:

-   **Green --- General guidance:** For situations that meet carefully
    defined low-risk criteria, show general self-care information and
    encourage appropriate monitoring. Do not independently prescribe
    medicines or recommend a medicine as a personalised treatment.
-   **Yellow --- Professional review:** Recommend a qualified clinician
    or teleconsultation. The AI may prepare a concise summary of the
    user's reported symptoms and history for the clinician. The
    clinician independently assesses the patient and makes all diagnosis
    and treatment decisions.
-   **Red --- Urgent/emergency care:** If emergency warning signs are
    reported, stop routine guidance and medicine workflows. Clearly
    advise urgent medical attention and provide appropriate local
    emergency directions. In India, 112 is the national emergency
    number; use other numbers only when verified for the user's
    location.

The LLM must never override a red-flag rule. If information is
incomplete or uncertain, the system should choose a cautious pathway and
recommend professional review.

### F. Doctor-in-the-Loop

A real clinician must make clinical decisions, including diagnosis and
prescribing. In an MVP, the doctor workflow can be a clearly labelled
prototype: a user requests a consultation, the app creates a summary,
and a demo clinician view displays it. Do not represent a simulated
doctor as a real medical professional.

### G. Medicine Delivery

Show how a user could proceed to a pharmacy after a valid
clinician-approved prescription, subject to applicable requirements. Do
not generate prescriptions, recommend prescription-only medicines, or
imply that medicine delivery is live unless a genuine authorised
integration is in place.

### H. Recovery Follow-ups

Allow users to set a follow-up reminder, for example after 24--48 hours,
to record whether they are improving, unchanged, or feeling worse.
Worsening symptoms or new warning signs should trigger reassessment and
appropriate escalation. Do not delay emergency advice until a follow-up.

## 5. User Journey

1.  User signs in or opens the demo.
2.  User creates or reviews their health profile and provides consent
    for relevant data use.
3.  User describes a health concern through text or voice.
4.  The assistant asks focused follow-up questions when needed.
5.  The backend retrieves relevant profile details and permitted
    environmental data.
6.  The safety rules engine checks for configured red flags and known
    medication/allergy risks.
7.  The app presents the appropriate pathway: general guidance,
    clinician review, or urgent care.
8.  If clinician review is needed, the app prepares a structured summary
    for the doctor workflow.
9.  If a real approved prescription and pharmacy partner are available,
    the user can proceed through the authorised delivery process.
    Otherwise show a clearly labelled demo flow.
10. The app can schedule a recovery check-in.

## 6. Recommended Technology Stack

### Frontend

-   Next.js
-   React
-   Tailwind CSS
-   Shadcn UI

### Backend

-   Python
-   FastAPI
-   SQLAlchemy

### Database

-   PostgreSQL

### AI

-   Claude API for conversational interaction, summarisation, and
    plain-language explanations.
-   Use structured outputs where useful so backend services can validate
    the AI response.

### Safety Layer

-   Deterministic Python rules for red-flag routing and configured
    allergy/medication checks.
-   Do not rely on the LLM alone for clinical safety decisions.
-   Medication interaction data must come from a trustworthy, maintained
    source and be reviewed by qualified professionals. Do not invent a
    drug database.

### Other Integrations

-   Web Speech API for browser-based voice input, with a text fallback.
-   A weather API for current conditions and forecasts.
-   An AQI API for air-quality information.
-   JWT-based authentication or a reputable authentication provider.
-   Recharts for visualising non-diagnostic user-reported trends.
-   Git and GitHub for version control.
-   Vercel for frontend hosting and Render or another suitable host for
    the backend.

## 7. Suggested High-Level Architecture

**Next.js frontend**\
→ **FastAPI backend**\
→ Authentication and consent checks\
→ PostgreSQL profile and health-history storage\
→ Weather and AQI data services\
→ Claude API for conversational assistance\
→ Deterministic safety rules engine\
→ Care pathway response\
→ Optional clinician and pharmacy integrations

Important: The AI should not directly write unverified medical facts
into a user's health profile. Ask the user to confirm information before
saving it.

## 8. Suggested Database Entities

A practical initial schema may include:

-   `users`: account and authentication references.
-   `user_profiles`: basic profile and preferences.
-   `allergies`: user-reported allergies and reaction details.
-   `medical_conditions`: user-reported existing conditions.
-   `medications`: current medicines reported by the user.
-   `health_events`: symptom conversations and user-reported events.
-   `environment_snapshots`: weather/AQI values and timestamps used for
    an insight.
-   `care_assessments`: structured routing result, rule version, and
    explanation.
-   `follow_ups`: due date, user response, and status.
-   `consents`: consent type, version, and timestamp.

Store only necessary information, protect it appropriately, and avoid
putting sensitive health details in application logs.

## 9. MVP Scope for a 28-Day Hackathon

Prioritise a working, polished prototype rather than trying to build
every integration.

### Must-have

1.  Landing page and secure demo sign-in.
2.  Health profile with allergies, conditions, medicines, and reported
    sensitivities.
3.  Text-based symptom conversation; voice input if time permits.
4.  Claude-powered conversational interface with clear limitations.
5.  Backend safety rules for a small, explicitly defined and reviewed
    set of warning signs.
6.  Green/yellow/red demo routing.
7.  Weather and AQI panel with cautious, contextual explanations.
8.  User dashboard showing profile and previous check-ins.
9.  Follow-up reminder or check-in flow.

### Nice-to-have

-   Clinician dashboard prototype.
-   Structured patient summary for clinician review.
-   Simulated pharmacy journey, clearly marked as a demo.
-   Hindi/Hinglish language support.
-   Trend charts for user-reported information.

### Do not fake

-   Real doctor availability or consultations.
-   Real prescriptions or clinical approvals.
-   Real pharmacy orders or medicine delivery.
-   Clinical validation, regulatory approval, or medical accuracy
    claims.

If these integrations are not genuinely connected, label them as
prototype/demo features.

## 10. UI and Design Direction

Create a modern, calm, trustworthy healthcare experience. Avoid a
cluttered hospital-management look.

Suggested screens: 1. Landing page --- what CareAhead AI does and its
limitations. 2. Sign-in / sign-up. 3. Onboarding and consent. 4. Health
profile. 5. Main dashboard --- greeting, health profile summary,
weather/AQI context, and start-conversation action. 6. AI health
conversation --- readable messages, clear follow-up questions, and
visible safety notices. 7. Care result --- next steps and reason for the
pathway. 8. Doctor review demo screen. 9. Follow-up/check-in screen. 10.
Settings, privacy, and data controls.

Use accessible typography, responsive layouts, clear status labels, and
plain language. Do not use alarming colours or language unnecessarily.
Make emergency instructions unmistakable when needed.

## 11. Privacy, Security, and Medical Safety Requirements

-   Treat health information as highly sensitive.
-   Ask for informed consent before collecting or using health data.
-   Collect the minimum data necessary.
-   Use HTTPS, secure authentication, access controls, and encryption at
    rest where supported.
-   Never expose API keys in frontend code.
-   Do not log raw symptom conversations or sensitive profile details
    unnecessarily.
-   Provide a way to review and correct profile information and request
    deletion.
-   Clearly state that the product is not an emergency service and does
    not replace a qualified clinician.
-   Do not diagnose or prescribe autonomously.
-   Do not suggest a medicine solely because the user selected "normal",
    "sensitive", or "ultra-sensitive".
-   Treat body sensitivity as a user-reported preference/context field,
    not a recognised medical classification. Documented allergies and
    adverse reactions are separate safety inputs.
-   Escalate urgent warning signs instead of continuing routine chatbot
    conversation.
-   Have clinical rules and content reviewed by qualified healthcare
    professionals before real-world use.
-   Before any real deployment in India, assess applicable telemedicine,
    data-protection, pharmacy, and CDSCO medical-device-software
    requirements with qualified legal and regulatory experts.

## 12. What Makes CareAhead AI Different?

CareAhead AI is more than a one-time symptom checker. It brings
together:

-   A user-controlled personal health profile.
-   Context from reported history and previous reactions.
-   Weather and AQI awareness.
-   A deterministic safety layer.
-   Clinician-led decisions when professional care is needed.
-   Recovery check-ins.

The differentiation is the connected experience, not a claim that AI can
replace clinical judgement.

## 13. Project Pitch

CareAhead AI aims to make everyday healthcare guidance more personal,
proactive, and accessible. Instead of treating every conversation as a
fresh start, it helps users organise relevant health information,
understand environmental context, recognise when professional care may
be needed, and follow up on how they are doing.

**The LLM talks. The rules decide. The doctor approves.**
