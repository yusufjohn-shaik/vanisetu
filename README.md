<div align="center">

# VaniSetu · बोल सेतु

**A voice-first, zero-literacy communication bridge for India's workforce.**

Hold one button and speak in **Bhojpuri, Hindi, Odia, or Bengali** — the other person hears clear **Tamil, Kannada, Malayalam, Marathi, or Gujarati** spoken aloud, shown in large high-contrast script with Roman phonetics, and logged for shift accountability.

**No typing required — no reading required where a native or bundled spoken voice is available (with Hindi fallback & Settings disclosure otherwise). Works offline out of the box.**

**[▶ Live app](https://vanisetu-theta.vercel.app/?demo=1)** · **[📱 Android APK](https://vanisetu-theta.vercel.app/apk)** · **[Code](https://github.com/yusufjohn-shaik/vanisetu)** · **[Judge script](submission/judge-script.md)**

[![Languages](https://img.shields.io/badge/Languages-11%20Indian%20Languages-f59e0b?style=flat-square)](#-interactive-11-language-explorer)
[![Scenarios](https://img.shields.io/badge/Offline%20Scenarios-40%20Built--In%20(31%20Guides)-0f766e?style=flat-square)](#-interactive-field-scenario-catalog)
[![Wispr Flow](https://img.shields.io/badge/Speech%20AI-Wispr%20Flow%20%2B%20Device%20Fallback-171512?style=flat-square)](#-architecture--resilience-pipeline)
[![Android](https://img.shields.io/badge/Mobile-Capacitor%208%20Android-34d399?style=flat-square)](#-launch--build-paths)
[![Playwright](https://img.shields.io/badge/Checks-251%20Passing-15803d?style=flat-square)](#-verification--test-suite)

[Architecture](#-architecture--resilience-pipeline) ·
[Feature Explorer](#-interactive-feature-explorer) ·
[Wispr Proof](#-wispr-flow-build-proof--20-sentence-benchmark) ·
[Language Matrix](#-interactive-11-language-explorer) ·
[Scenario Catalog](#-interactive-field-scenario-catalog) ·
[Judge Script](submission/judge-script.md) ·
[Pitch Deck](submission/pitch-deck.html)

</div>

---

## 🧭 Architecture & Resilience Pipeline

Every interaction follows one rule: **failure is a downgrade, never a dead end**. If Wispr Flow or an LLM key is missing or unreachable, VaniSetu drops cleanly to on-device speech and the offline matcher with zero setup required.

```mermaid
flowchart LR
  A["Hold Talk Capsule (Worker or Local)"] --> B{"Wispr Key Configured?"}
  B -- Yes --> C["Record 16 kHz Mono PCM WAV"]
  C --> D["Wispr Flow REST API + 21-Term Bharat Dictionary"]
  D -- Transcript --> F["Indic Combining-Mark & Hinglish Matcher"]
  D -- Network / Key Error --> E["Whisper Backup or Device Speech"]
  B -- No --> E
  E --> F
  F --> G{"LLM Key Configured?"}
  G -- Yes --> H["OpenAI / Gemini / Groq / Sarvam + Offline Fallback"]
  G -- No --> I["Guided-Only Phrasebook + Did-You-Mean Guard (40 Scenarios)"]
  H --> J["Bilingual Card + TTS Voice + Phonetics"]
  I --> J
  J --> K["Show Billboard · 1-Tap Quick Reply · Shift Safety & Pay Log"]
```

<details>
<summary><strong>▶ Sequence Walkthrough: Watch one live Bhojpuri ↔ Tamil turn + 1-tap quick reply</strong></summary>

```mermaid
sequenceDiagram
  actor W as Worker (Bhojpuri)
  participant V as VaniSetu App
  participant WF as Wispr Flow API
  participant T as Offline / AI Translator
  actor L as Site Supervisor (Tamil)

  W->>V: Holds orange button ("दबा के बोलीं") & speaks wage/safety phrase
  V->>WF: POST 16 kHz WAV + lang ["hi"] + SITE_DICTIONARY
  WF-->>V: Code-mixed transcript + detected site terms
  V->>T: Preserve numeric slots (e.g. ₹750) & translate to Tamil
  T-->>V: Tamil text + Roman phonetics + latency metric
  V-->>L: Speaks Tamil aloud via TTS + renders card & Show Billboard
  L->>V: Taps 1-tap quick reply ("Will arrange now")
  V-->>W: Speaks Bhojpuri confirmation aloud & logs turn in Shift Log
```

</details>

---

## ✨ Interactive Feature Explorer

Click any module below to inspect how it works and jump straight to its implementation.

<details open>
<summary><strong>1. Zero-Literacy Voice Dock & Spoken Onboarding</strong> — <em>No English reading required to start speaking</em></summary>

- **Twin Hold-to-Talk Capsules**: Color-coded Worker (`#F59E0B` amber) and Local (`#14B8A6` teal) touch targets with native-script instructions (`दबा के बोलीं` / `அழுத்திப் பேசுங்க`) and audio-reactive `OrganicWaveform` halos ([TalkButton.tsx](src/components/TalkButton.tsx), [VoiceDock.tsx](src/components/VoiceDock.tsx)).
- **Localized Zero-Literacy UI, Spoken Guide & Caregiver Lock**: Empty state headline, category tabs (`Work`/`Health`/`Pay`), feedback controls, and picture-guide audio previews localize into all 11 languages ([uiStrings.ts](src/data/uiStrings.ts), [GuidesSheet.tsx](src/components/GuidesSheet.tsx)), alongside a spoken onboarding guide (`welcomePrompt` in [languages.ts](src/data/languages.ts)) and a **780 ms Caregiver long-press** (plus toast `Open` action) gating Settings so workers never accidentally change keys ([Header.tsx](src/components/Header.tsx)).
- **Spoken 4-Step Spotlight Walk-Through (Phase 2)**: After picking an unseen UI language, [TourOverlay.tsx](src/components/TourOverlay.tsx) and [tour.ts](src/lib/tour.ts) auto-start a 4-step spotlight tour in that language (Worker talk button → Local talk button → Translation card → Picture Guides) backed by 44 human-sounding neural Opus clips ([tourLines.ts](src/data/tourLines.ts), [bundledAudio.ts](src/data/bundledAudio.ts)). Includes tap-to-advance, Skip, 30s auto-skip, `vanisetu.tour.v1` per-language persistence, `?demo=1` suppression, Replay buttons in Header/Settings/Language Picker, and an explicit Settings disclosure if a device falls back to Hindi.
- **180° Table-Top Flip Mode**: One tap in [Header.tsx](src/components/Header.tsx) rotates the Local talk zone 180° for face-to-face conversations across a desk or counter ([TalkZone.tsx](src/components/TalkZone.tsx)).

</details>

<details>
<summary><strong>2. Fullscreen "Show to Listener" Billboard Mode</strong> — <em>Legible next to concrete mixers & clinic queues</em></summary>

- Every translation card includes a **Show** button that opens [BillboardModal.tsx](src/components/BillboardModal.tsx).
- Displays giant high-contrast target-language text (`clamp(28px, 6.8vw, 44px)`), phonetic pronunciation (`Say it`), source text below for mutual verification, and a full-width **Replay Audio** button.
- Closes via tap, `Escape`, or the Android hardware back button ([App.tsx](src/App.tsx)).

</details>

<details>
<summary><strong>3. Contextual 1-Tap Quick Replies (Localized in All 11 Languages)</strong> — <em>Two-way dialogue without touching the mic</em></summary>

- On the latest conversation card, [replies.ts](src/data/replies.ts) surfaces 2–3 context-aware reply chips for the **opposite speaker** with **native-script labels across all 11 Indian languages** (e.g., `இப்போ ஏற்பாடு பண்றேன்`, `5 நிமிஷம் இருங்க`, `காலை-இரவு சாப்பிட்ட பின்`) alongside compact English cues.
- Tapping a chip immediately translates and speaks the reply back in the other person's language ([ChatFeed.tsx](src/components/ChatFeed.tsx)).

</details>

<details>
<summary><strong>4. Slot-Preserving & Indic-Matra-Aware Offline Translator</strong> — <em>Works in airplane mode</em></summary>

- **11-Language Stopwords & No-Guess Safety Guard**: [translate.ts](src/lib/translate.ts) preserves Indic vowel signs/halants (`\p{M}`), filters stopwords across all 11 languages including English, requires confident scoring (`>= 0.58`) before auto-speaking offline, surfaces a **"Did you mean?" picture confirmation card** (`0.30–0.58`) without auto-speaking, and treats unrelated chitchat as a silent no-match prompt.
- **Spoken Number-Word & Digit Slot Preservation**: Spoken Hindi/Hinglish/Indic number words (`"सात सौ पचास"` → `750`) and Indic digits (`०-९`, `০-৯`, etc.) are normalized in [ledger.ts](src/lib/ledger.ts) and injected into matched scenarios.
- **Explicit Guided Mode vs Multi-Provider Free-Form AI**: When no AI key exists, VaniSetu stays on guided phrases; when configured (`OpenAI`, `Gemini`, `Groq`, or `Sarvam`), it sends recent conversation history and extracts structured pay, overtime, and safety entities.
- **In-app Key Health Indicators**: Every Wispr / LLM / speech key field shows **No key**, **Test key**, **Working**, **Invalid key**, **Can't verify**, or **Server proxy**. Leaving the field or tapping the dot checks the provider without starting a real translation.
- **Per-language Voice Picker**: Settings now lists every installed Indian-accent voice, ranks the best one first, and lets you pick & audition instantly — remembered per language so the right voice always speaks.
- **Homepage Assessor Text Trial**: A right-edge popup on the home screen translates typed phrases without a microphone. Four one-tap samples use the current worker language, so judges can test pay, safety, health, and leave phrases immediately.

</details>

<details>
<summary><strong>5. Wispr Flow Hero & Bharat Field-Term Telemetry</strong> — <em>Built for noisy worksites</em></summary>

- Records mono 16 kHz PCM WAV via an off-thread `AudioWorkletNode` (with `ScriptProcessorNode` and `MediaRecorder` + `OfflineAudioContext` fallbacks) in [wispr.ts](src/lib/wispr.ts) and [wav.ts](src/lib/wav.ts), preventing UI frame drops on budget Android devices.
- Sends a 21-term `SITE_DICTIONARY` (`VaniSetu`, `mistri`, `thekedar`, `mazdoor`, `dihadi`, `overtime`, `helmet`, `gloves`, `harness`, `scaffold`, `ration`, `paisa`, `salary`, `UPI`, `account`, `haspataal`, `hospital`, `ambulance`, `dawai`, `bukhar`, `paracetamol`), auto-retries Odia via Wispr auto-detect if rejected, and auto-downgrades to Whisper or Device speech on transient outages.
- **Fast turns in the APK.** The Android recognizer skips the permission/engine probes it has already passed, hands over the transcript within ~320 ms of your finger leaving the button once words are captured, the TTS engine is warmed at launch, and a cloud translation gets 2.2 s before the instant offline phrasebook answers instead of holding the turn for the full 7 s timeout.
- **A saved key never blocks the mic.** On Android, Google's on-device recognizer gets exclusive use of the microphone; VaniSetu does not start a second recorder in the native app, so adding a key can never produce *"Speech Recognition ... cannot record now"*. On the web the recognizer runs alongside the cloud attempt, and a failed Wispr / Whisper request (rejected key, blocked CORS request, or no network) keeps its transcript and finishes the turn on device speech instead of ending with an error.
- Live turns highlight **`Wispr Flow cleaned`** only when the Wispr API actually returned the transcript. The **Demo** menu also includes a clearly labelled **scripted Wispr preview** for noisy rooms; it shows the intended raw-vs-cleaned diff and a “not a live Wispr recording” note. Cards also show detected Bharat domain terms (`Site terms`), structured pay/OT/urgency pills, and real turn latency ([ChatFeed.tsx](src/components/ChatFeed.tsx)).

</details>

<details>
<summary><strong>6. Shift Safety & Pay Log (Persisted) + Server Proxy + Emergency SOS</strong> — <em>Accountability & production security</em></summary>

- **Structured Shift Safety & Pay Ledger** ([ShiftLogModal.tsx](src/components/ShiftLogModal.tsx), [ledger.ts](src/lib/ledger.ts)): Persists turns in `localStorage` (`vanisetu.messages.v1`), summarizes agreed/noted `₹` pay, overtime hours, and safety logs, reads the summary aloud in the worker's native language, and exports via **WhatsApp**, **Copy**, or `.txt` receipt.
- **Server-Side Proxy (`/api/*`) & Neural Cloud TTS** ([api/_proxy.js](api/_proxy.js), [server.mjs](server.mjs)): On Vercel or Docker, `WISPR_API_KEY`, `LLM_API_KEY`, `SPEECH_API_KEY`, and `SARVAM_API_KEY` / `TTS_API_KEY` stay strictly server-side via `/api/health`, `/api/wispr`, `/api/translate`, `/api/whisper`, and `/api/tts` (`30 req/min/IP` rate limit) with lazy-loaded modals (`~46 kB` gzip main entry chunk) and `?demo=1` judge preload.
- **Emergency Mode** ([EmergencyOverlay.tsx](src/components/EmergencyOverlay.tsx)): Full-screen red SOS view with alarm sweep + vibration ([audio.ts](src/lib/audio.ts)), urgent spoken phrase in all 7 local languages, and one-tap `tel:108` (Ambulance) / `tel:112` (National Emergency) links.

</details>

---

## 🌏 Interactive 11-Language Explorer

VaniSetu connects **4 migrant worker languages** with **7 regional destination languages**.

| Role | Language | Native Script | TTS Locale | Wispr ISO | Native Hold Hint | Native Release Hint |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Worker** | Bhojpuri | भोजपुरी | `hi-IN` *(Hindi voice)* | `hi` | दबा के बोलीं | छोड़ीं |
| **Worker** | Hindi | हिन्दी | `hi-IN` | `hi` | दबाकर बोलें | छोड़ें |
| **Worker** | Odia | ଓଡ଼ିଆ | `or-IN` | `or` | ଚାପି କୁହନ୍ତୁ | ଛାଡ଼ନ୍ତୁ |
| **Worker** | Bengali | বাংলা | `bn-IN` | `bn` | চেপে বলুন | ছাড়ুন |
| **Local** | Tamil | தமிழ் | `ta-IN` | `ta` | அழுத்திப் பேசுங்க | விடுங்க |
| **Local** | Kannada | ಕನ್ನಡ | `kn-IN` | `kn` | ಒತ್ತಿ ಮಾತನಾಡಿ | ಬಿಡಿ |
| **Local** | Malayalam | മലയാളം | `ml-IN` | `ml` | അമർത്തി പറയൂ | വിടൂ |
| **Local** | Marathi | मराठी | `mr-IN` | `mr` | दाबून बोला | सोडा |
| **Local** | Gujarati | ગુજરાતી | `gu-IN` | `gu` | દબાવીને બોલો | છોડો |
| **Local** | Telugu | తెలుగు | `te-IN` | `te` | నొక్కి మాట్లాడండి | వదలండి |
| **Local** | English | English | `en-IN` | `en` | Hold to speak | Release |

> **Bhojpuri is Hindi-backed.** This build uses `hi-IN` STT/TTS and the Wispr `hi` language code for Bhojpuri. It does not claim native Bhojpuri ASR; the Settings voice list labels it **“Hindi voice”**.

<details>
<summary><strong>▶ Inspect real translations & Roman phonetics across all 11 languages (Sample: Safety Helmet Needed)</strong></summary>

| Language | Spoken Phrase | Roman Phonetics (`Say it`) |
| :--- | :--- | :--- |
| **Bhojpuri** | हमरा एगो सेफ्टी हेलमेट चाहीं। हमरा वाला टूट गइल बा। | `Hamra ego safety helmet chaahi. Hamra wala toot gail ba.` |
| **Hindi** | मुझे एक सेफ्टी हेलमेट चाहिए। मेरा वाला टूट गया है। | `Mujhe ek safety helmet chahiye. Mera wala toot gaya hai.` |
| **Odia** | ମୋତେ ଏକ ସେଫ୍ଟି ହେଲମେଟ ଦରକାର। ମୋରଟି ଭାଙ୍ଗିଗଲା। | `Mote eka safety helmet darakara. Morati bhangigala.` |
| **Bengali** | আমার একটা সেফটি হেলমেট দরকার। আমারটা ভেঙে গেছে। | `Amar ekta safety helmet dorkar. Amarta bhenge geche.` |
| **Tamil** | எனக்கு ஒரு சேஃப்டி ஹெல்மெட் வேணும். என் ஹெல்மெட் உடைஞ்சு போச்சு. | `Enakku oru safety helmet venum. En helmet udainju pochu.` |
| **Kannada** | ನಂಗೆ ಒಂದು ಸೇಫ್ಟಿ ಹೆಲ್ಮೆಟ್ ಬೇಕು. ನನ್ನದು ಒಡೆದು ಹೋಗಿದೆ. | `Nange ondu safety helmet beku. Nannadu odedu hogide.` |
| **Malayalam** | എനിക്ക് ഒരു സേഫ്റ്റി ഹெൽമെറ്റ് വേണം. എന്റേത് പൊട്ടിപ്പോയി. | `Enikku oru safety helmet venam. Entethu pottippoyi.` |
| **Marathi** | मला एक सेफ्टी हेल्मेट हवा आहे. माझं तुटलं आहे. | `Mala ek safety helmet hava aahe. Mazha tutla aahe.` |
| **Gujarati** | મને એક સેફ्टी હેલ્મેટ જોઈએ. મારું તૂટી ગયું છે. | `Mane ek safety helmet joie. Maru tooti gayu chhe.` |
| **Telugu** | నాకు ఒక సేఫ్టీ హెల్మెట్ కావాలి. నాది పగిలిపోయింది. | `Naaku oka safety helmet kaavaali. Naadi pagilipoyindi.` |
| **English** | I need a safety helmet. Mine is broken. | `I need a safety helmet. Mine is broken.` |

</details>

---

## 📋 Interactive Field Scenario Catalog

VaniSetu ships with **40 offline scenarios** across 3 categories: **31 Picture Guides** + **9 Reply / Demo Turns**.

<details>
<summary><strong>🦺 Work & Safety (13 scenarios: 9 Picture Guides + 4 Quick/Sample Replies)</strong> — <code>src/data/scenariosWork.ts</code></summary>

- **Picture Guides**: `helmet-needed`, `scaffold-loose`, `live-wire`, `machine-broken`, `worker-fell`, `gloves-shoes`, `harness-height`, `dust-mask`, `heat-water`
- **Reply Lines**: `scaffold-fixed`, `reply-wait-five`, `reply-show-where`, `reply-yes-approved`

</details>

<details>
<summary><strong>🩺 Health & Clinic (15 scenarios: 14 Picture Guides + 1 Reply)</strong> — <code>src/data/scenariosHealth.ts</code></summary>

- **Picture Guides**: `fever`, `stomach-pain`, `stomach-vomit`, `cut-bleeding`, `headache-dizzy`, `clinic-register`, `medicine-dose`, `loose-motion`, `eye-dust`, `dosage-advice`, `dosage-empty-stomach`, `medicine-side-effects`, `chest-pain-breath`, `leg-foot-injury`
- **Reply Line**: `thanks`

</details>

<details>
<summary><strong>💰 Pay, Leave & Ration (12 scenarios: 8 Picture Guides + 4 Quick/Sample Replies)</strong> — <code>src/data/scenariosPay.ts</code></summary>

- **Picture Guides**: `daily-wage-confirm`, `pay-overtime-check`, `advance-request`, `pay-not-received`, `ration-card`, `ration-short`, `deduction-why`, `leave-request`
- **Reply Lines**: `pay-confirmed`, `pay-will-transfer`, `pay-notify`, `reply-go-office`

</details>

---

## 🚀 Launch & Build Paths

Choose how you want to run VaniSetu — **every mode works without API keys**.

<details open>
<summary><strong>1. Local Web Development & Production Preview</strong></summary>

```bash
npm install
npm run dev        # Dev server on http://localhost:4173
```

For production preview:

```bash
npm run build      # TypeScript check + Vite bundle -> dist/
npm run preview    # Serves dist/ on http://localhost:4173
```

</details>

<details>
<summary><strong>2. One-Command Docker Container (Port 3000)</strong></summary>

```bash
docker compose up --build
```

Open **http://localhost:3000** (runs [server.mjs](server.mjs) via [Dockerfile](Dockerfile) and [docker-compose.yml](docker-compose.yml), serving `dist/` plus `/api/health`, `/api/wispr`, and `/api/translate`). Starts with zero secrets, and uses server proxy mode when `WISPR_API_KEY` or `LLM_API_KEY` are configured.

</details>

<details>
<summary><strong>3. Optional Zero-Setup Keys (Server Proxy <code>WISPR_API_KEY</code> / <code>.env.local</code> / Settings)</strong></summary>

For production deployments (Vercel or Docker), set **server-side** environment variables (`WISPR_API_KEY`, `LLM_API_KEY`) so secrets never touch the browser bundle; [proxy.ts](src/lib/proxy.ts) detects `/api/health` automatically when no personal key is saved. For standalone APK builds or local demos, build-time `VITE_*` defaults are read in [storage.ts](src/lib/storage.ts) and typed in [vite-env.d.ts](src/vite-env.d.ts), while still honoring overrides saved in **Settings** (`vanisetu.settings.v1`):

```bash
cp .env.example .env.local
```

| Variable | Scope | Purpose | Default |
| :--- | :--- | :--- | :--- |
| `WISPR_API_KEY` / `LLM_API_KEY` / `SPEECH_API_KEY` / `SARVAM_API_KEY` / `TTS_API_KEY` | Server (Vercel / Docker) | Keeps API keys off the browser via `/api/*` proxy (`30 req/min/IP`) & optional neural TTS | *empty (offline / device)* |
| `TTS_MODEL` / `TTS_VOICE` | Server (Vercel / Docker) | Optional neural TTS model and voice override | *provider default* |
| `VITE_WISPR_API_KEY` | Client build (`.env.local`) | Wispr Flow cloud dictation for standalone APKs | *empty (device speech)* |
| `VITE_LLM_API_KEY` | Client build (`.env.local`) | OpenAI-compatible free-form translation key | *empty (offline phrasebook)* |
| `VITE_LLM_BASE_URL` | Server / Client | Chat Completions / Whisper base endpoint | `https://api.openai.com/v1` |
| `VITE_LLM_MODEL` | Server / Client | Model passed to `/chat/completions` | `gpt-4o-mini` |

**BYOK fallback:** if no server `WISPR_API_KEY` / `SPEECH_API_KEY` is set, `/api/wispr` and `/api/whisper` accept a caller-supplied `x-wispr-key` / `x-speech-key` header. Setting the server key disables that fallback. This is intentional BYOK support, not a bypass of the server key.

**Prototype limit:** the `30 req/min/IP` limiter is in-memory and per server instance. It uses edge IP headers (`x-real-ip`, `x-vercel-forwarded-for`) before `x-forwarded-for`, but it is demo abuse-control, not durable multi-region protection.

</details>

<details>
<summary><strong>4. Capacitor 8 Android Native App (<code>ai.vanisetu.app</code>)</strong></summary>

Requires **Node 20+**, **JDK 21** (configured in [android/app/capacitor.build.gradle](android/app/capacitor.build.gradle)), and **Android SDK** (`ANDROID_HOME`).

```bash
npm run android:sync   # Builds dist/ and runs cap sync android
npm run android:apk    # Syncs and runs ./gradlew assembleDebug
```

Debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`

Install over USB:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Native integrations configured in [capacitor.config.ts](capacitor.config.ts) & [AndroidManifest.xml](android/app/src/main/AndroidManifest.xml):
- `@capacitor-community/speech-recognition` (with Hindi fallback)
- `@capacitor-community/text-to-speech` (Android system voices)
- `@capacitor/app` (hardware back-button hierarchy: Billboard → Emergency → Sheets → Active talk → Demo → Exit)
- `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/splash-screen`

</details>

---

## 🎙️ Wispr Flow Build Proof & 20-Sentence Benchmark

For Round 3 judge verification, open the app with **`?demo=1`** to preload a sample Bhojpuri ↔ Tamil bridge state, follow [submission/judge-script.md](submission/judge-script.md), or view the 5-slide 16:9 presentation at [submission/pitch-deck.html](submission/pitch-deck.html) ([PDF](submission/vanisetu-pitch-deck.pdf)).

### Submission Proof Checklist *(Populate Live Artifacts Before Finale)*

- [ ] **Wispr Flow Word-Count Screenshot**: attach a real screenshot from your own Wispr Flow account. Do not claim or imply a word count until the image is stored in `submission/`.
- [ ] **90-Second Phone-Shot Demo + Build Video**: attach a real recorded video URL. Do not present a planned video as recorded.
- [ ] **Three Dictated Wispr Flow Build/Test Prompts**:
  1. **Prompt 1 (Worksite Wage + Overtime):** *"अरे भाई, uhh, matlab aaj ki dihadi, umm, 750 rupaye aur do ghante overtime UPI pe bhejna, theek hai?"* → Live hold-to-talk expected: **`Wispr Flow cleaned`** badge, fillers removed, **`₹750`** + **`2h OT`** pills, spoken Tamil translation. If using the Demo menu preview, the card is labelled **`Scripted preview`** and must not be presented as a live Wispr call.
  2. **Prompt 2 (Scaffold Safety Urgent):** *"ए भैया, मचान ढीला बा आ हेलमेट नइखे, ऊपर चढ़े में डर लागता!"* → Expected: High-urgency `Work & Safety` card in Tamil + large high-contrast **Show** Billboard.
  3. **Prompt 3 (Chitchat Guardrail):** *"आज मौसम बहुत अच्छा है, चाय पीते हैं"* → Expected: Silent no-match card (never auto-speaks guessed safety or medical advice).

### 20-Sentence Unscripted Accuracy Log *(4 Worker Languages × 5 Sentences)*

> Record unscripted natural utterances before finale submission (do not estimate numbers in advance).

| Worker Language | Sentences Tested | Offline `Guided only` (`>= 0.58` / Guarded) | `Wispr Flow + AI` (Meaning Preserved) | Reviewer Notes |
| :--- | :---: | :---: | :---: | :--- |
| **Bhojpuri** (`bho` / `hi-IN`) | 5 unscripted | `_ / 5` *(pending run)* | `_ / 5` *(pending live key)* | Check `dihadi`, `thekedar`, Hindi number words |
| **Hindi** (`hin` / `hi-IN`) | 5 unscripted | `_ / 5` *(pending run)* | `_ / 5` *(pending live key)* | Check noisy fillers + Hinglish mix |
| **Odia** (`ori` / `or-IN`) | 5 unscripted | `_ / 5` *(pending run)* | `_ / 5` *(pending live key)* | Verify Wispr `or` auto-detect fallback |
| **Bengali** (`ben` / `bn-IN`) | 5 unscripted | `_ / 5` *(pending run)* | `_ / 5` *(pending live key)* | Check clinic & overtime phrasing |

---

## ✅ Verification & Test Suite

`npm test` is self-contained: it builds the app, starts the built server on the first free port from `4173`, runs all three suites against it with server keys unset, then shuts the server down. `npm run test:all` is an explicit alias.

```bash
npm ci
npm test
```

For a from-scratch check (no `node_modules`, no `dist`): `npm ci && npm run test:all`. Do **not** ship `node_modules` in a submission archive — ship `package.json`, `package-lock.json`, and source.

| Suite | Checks | What It Verifies |
| :--- | :---: | :--- |
| [tests/smoke.mjs](tests/smoke.mjs) | **149** | Responsive layouts (`390×844`, `360×640`, `1280×900`), native-script empty state & hold hints, Caregiver lock (`780ms` / toast `Open`), spoken welcome guide, table-top flip, both 6-turn sample conversations, guide audio previews, feedback & replay, Emergency SOS (`108`/`112` & Kannada TTS), Gemini preset, explicit `Guided only` chip, multi-turn AI history & entity pills, localized quick replies, reload persistence, fullscreen Billboard, Shift Ledger spoken summary & WhatsApp share, spoken Hindi number words (`750`), compound intents, Hinglish urgent matching, `"Did you mean?"` guard (silent no-auto-speak), chitchat rejection, honestly labelled scripted Wispr preview, `?demo=1` preload, two-way PTT, and in-flight cancellation |
| [tests/tour.mjs](tests/tour.mjs) | **30** | All 44 neural tour Opus clips, auto-start after unseen language pick, tap-to-advance `1→4` with geometry & non-overlap checks, Skip, `vanisetu.tour.v1` per-language persistence, no tour on returning visits, Replay from Header/Settings/Intro modal, language-switch re-trigger, `?demo=1` suppression, bundled Opus playback when browser voice missing, and Hindi fallback + Settings disclosure |
| [tests/recognition.mjs](tests/recognition.mjs) | **5** | Android native speech final-result window (`onResults`), continuous multi-segment hold, mid-hold `no-speech` recovery, busy retry, and exclusive Wispr Flow 16 kHz WAV capture in Capacitor APK |
| [tests/pronunciation.mjs](tests/pronunciation.mjs) | **8** | Indian accent (`-IN`) TTS voice ranking, currency/UPI/overtime expansion across Indic scripts, and cadence tuning |
| [tests/wispr.mjs](tests/wispr.mjs) | **24** | Wispr key persistence, `POST` request shape (`Bearer` auth, language mapping, 16 kHz `RIFF` WAV, `VaniSetu` app context), exclusive mic ownership (`__recognitionStarts === 0`), Bharat code-switched `Site terms` pills, latency badge, Tamil TTS output, 401 rejected-key handling, Odia auto-detect retry, and transient outage auto-downgrade to Device speech |
| [tests/proxy.mjs](tests/proxy.mjs) | **15** | `/api/health`, `/api/wispr`, `/api/translate`, `/api/whisper`, and `/api/tts` proxy routes, server-key injection, conversation history & entity forwarding, CORS header bypass (`x-wispr-key`), `503`/`400`/`404` handling, SPA static routing, and `30 req/min/IP` rate limiter |

### Interactive Readiness Checklist

- [x] Zero-key startup works on web & Docker (`Guided only` + `Device` mode)
- [x] Server-side `/api/*` key proxy + neural TTS (`/api/tts`) + `30 req/min/IP` rate limiting implemented for Vercel & Docker
- [x] `localStorage` conversation persistence + structured Shift Ledger (spoken readout & WhatsApp share) + lazy-loaded modal code-splitting (`~46 kB` gzip main chunk)
- [x] Localized native-script UI cues, Caregiver lock on Settings, `?demo=1` preload, guide audio previews, and 1-tap quick replies across all 11 Indian languages
- [x] Capacitor 8 Android shell configured for `ai.vanisetu.app` / `VaniSetu` and synced via `npm run android:sync`
- [x] 251 / 251 automated checks passing (`smoke.mjs` + `tour.mjs` + `recognition.mjs` + `wispr.mjs` + `proxy.mjs` + `offline-cache.mjs` + `autocorrect.mjs` + `pronunciation.mjs`)
- [ ] Add `WISPR_API_KEY` (server) or `VITE_WISPR_API_KEY` (`.env.local` for APK), complete the 20-sentence live benchmark table, and attach your Flow screenshot + 90s demo video before Round 3 presentation

---

## 🗂️ Workspace Map

<details>
<summary><strong>Click to browse all project directories and files</strong></summary>

```text
vanisetu/
├── .env.example                 Documented build-time VITE_* variables
├── capacitor.config.ts          Capacitor 8 appId (ai.vanisetu.app), appName (VaniSetu), plugins
├── Dockerfile                   Multi-stage Node 22 build -> Nginx Alpine runtime (port 3000)
├── docker-compose.yml           Maps 3000:3000 with zero required environment secrets
├── vercel.json                  SPA rewrite & security/cache headers
├── src/
│   ├── App.tsx                  Voice turn orchestration, Billboard, Quick Replies, Shift Log, SOS
│   ├── components/
│   │   ├── Header.tsx           Demo, Guides, 180° Flip, SOS, Settings
│   │   ├── VoiceDock.tsx        Unified bottom voice capsule + live status strip
│   │   ├── TalkButton.tsx       Hold-to-talk button with native hints & energy halo
│   │   ├── TalkZone.tsx         Standalone rotated/bottom zones for table-top mode
│   │   ├── ChatFeed.tsx         Cards, field-term pills, latency badge, quick replies
│   │   ├── TextTrialPopup.tsx   Right-edge homepage text trial with worker-language samples
│   │   ├── BillboardModal.tsx   Fullscreen high-contrast placard for noisy environments
│   │   ├── ShiftLogModal.tsx    Categorized session log with clipboard copy & .txt receipt
│   │   ├── GuidesSheet.tsx      Work / Health / Pay picture guide tabs
│   │   ├── SettingsDrawer.tsx   Wispr/LLM/Whisper keys, voice check, clear keys
│   │   ├── SimulateModal.tsx    Two 6-turn sample conversations
│   │   └── EmergencyOverlay.tsx Fullscreen SOS + alarm + 108/112 dialing
│   ├── data/
│   │   ├── languages.ts         11 languages, TTS/STT locales, native hints, welcome & SOS prompts
│   │   ├── uiStrings.ts         Native-script zero-literacy UI strings across all 11 languages
│   │   ├── replies.ts           Contextual 1-tap quick-reply mappings
│   │   ├── scenariosWork.ts     13 work, safety, and reply scenarios
│   │   ├── scenariosHealth.ts   15 health, urgent symptom, and reply scenarios
│   │   ├── scenariosPay.ts      12 pay, leave, ration, and reply scenarios
│   │   └── samples.ts           Two 6-turn demo scripts
│   └── lib/
│       ├── translate.ts         11-language stopword-filtered, multi-intent matcher + multi-turn AI
│       ├── ledger.ts            Indic number-word parser, pay/safety entity extractor & spoken summary
│       ├── wispr.ts             Wispr Flow REST client, 21-term dictionary, AudioWorklet 16 kHz capture
│       ├── wav.ts               WAV PCM16 encoder, OfflineAudioContext resampler, base64
│       ├── recognition.ts       Capacitor native recognizer, Web Speech API, Whisper backup
│       ├── tts.ts               Neural cloud TTS (/api/tts), Capacitor Android TTS & browser engine
│       ├── audio.ts             Microphone analyser, confirmation tone, SOS alarm
│       └── storage.ts           Env defaults & localStorage persistence
├── tests/
│   ├── chrome.mjs               Cross-platform browser finder + speech synthesis/recognition stubs
│   ├── run-all.mjs              Self-contained server + suite runner (`npm test`)
│   ├── smoke.mjs                137 E2E browser checks
│   ├── wispr.mjs                24 Wispr Flow API, Odia retry & outage fallback checks
│   └── proxy.mjs                15 server proxy (/api/*) & rate-limiter checks
├── submission/
│   ├── pitch-deck.html          5-slide 16:9 widescreen HTML pitch deck
│   ├── judge-script.md          1-page Round 3 judge script + offline backup plan
│   ├── make-deck.mjs            Playwright 16:9 PDF generator
│   └── vanisetu-pitch-deck.pdf  Generated 16:9 PDF pitch deck
└── android/                     Synced Capacitor 8 Android Gradle project (ai.vanisetu.app)
```

</details>

---

### Safety & Privacy Notes

- **Emergency calls are user-triggered**: SOS plays a sweep tone and speaks the emergency phrase, but never auto-dials; the user taps **108** or **112**.
- **Audio privacy**: Microphone audio is uploaded only while holding Talk when a Wispr Flow or Whisper key is configured; offline scenarios, picture guides, quick replies, and sample conversations never transmit audio.
- **Medical & legal disclaimer**: VaniSetu is a communication bridge, not a medical or legal authority.
