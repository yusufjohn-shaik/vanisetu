<div align="center">

# VaniSetu · बोल सेतु

**A voice-first, zero-literacy communication bridge for India's workforce.**

Hold one button and speak in **Bhojpuri, Hindi, Odia, Bengali, or Telugu** — the other person hears clear **Tamil, Kannada, Malayalam, Marathi, Gujarati, Telugu, Hindi, or English** spoken aloud, shown in large high-contrast script with Roman phonetics, and logged for shift accountability.

**No reading. No typing. Works offline out of the box.**

**[▶ Live app](https://vanisetu-theta.vercel.app/?demo=1)** · **[Mirror](https://vanisetu-app.vercel.app/?demo=1)** · **[📱 Android APK](https://vanisetu-theta.vercel.app/vanisetu-1.0.apk)** · **[Code](https://github.com/yusufjohn-shaik/vanisetu)** · **[3-minute demo](submission/vanisetu-demo.mp4)** · **[Pitch deck PDF](submission/vanisetu-pitch-deck.pdf)**

<p align="center">
  <img src="submission/screenshots/walkie.png" width="252" alt="VaniSetu walkie-talkie home screen" />
  <img src="submission/screenshots/guides.png" width="252" alt="Picture Guides screen" />
  <img src="submission/screenshots/log.png" width="252" alt="Conversation log with bilingual cards" />
</p>

[![Languages](https://img.shields.io/badge/Languages-11%20Supported-B4531F?style=flat-square)](#-interactive-11-language-explorer)
[![Scenarios](https://img.shields.io/badge/Offline%20Scenarios-40%20Built--In%20(31%20Guides)-0E5A4A?style=flat-square)](#-interactive-field-scenario-catalog)
[![Wispr Flow](https://img.shields.io/badge/Speech%20AI-Wispr%20Flow%20%2B%20Device%20Fallback-171512?style=flat-square)](#-architecture--resilience-pipeline)
[![Android](https://img.shields.io/badge/Mobile-Capacitor%208%20Android-34d399?style=flat-square)](#-launch--build-paths)
[![Playwright](https://img.shields.io/badge/Checks-174%20Passing-15803d?style=flat-square)](#-verification--test-suite)

[Architecture](#-architecture--resilience-pipeline) ·
[Feature Explorer](#-interactive-feature-explorer) ·
[Demo Video](submission/vanisetu-demo.mp4) ·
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
<summary><strong>1. Two-Panel Matte Walkie-Talkie</strong> — <em>The whole app is one glanceable, zero-literacy surface</em></summary>

- **Green local panel, orange worker panel**: The home screen is a face-to-face radio, not a chat box. Each side has its own language trigger, large high-contrast translation card, Roman phonetics and a full-width hold-to-talk button with native-script hints (`दबा के बोलीं` / `அழுத்திப் பேசுங்க`) in [WalkieScreen.tsx](src/components/WalkieScreen.tsx).
- **One control strip**: Status pill (opens Settings), **180° FLIP**, **GUIDES** and **SOS** sit between the two panels, with four bottom tabs — Walkie, Guides, Log, Settings ([TabBar.tsx](src/components/TabBar.tsx)).
- **180° Table-Top Flip**: One tap rotates the local panel for face-to-face conversations across a desk, counter or site table. The flip state is announced with `aria-pressed` and animated in [final.css](src/styles/final.css).
- **Picture Guides screen**: A dedicated offline screen with four featured picture tiles, an all-guides sheet, a clearly disabled web-build relay card, and a 2-second SOS hold ([GuidesScreen.tsx](src/components/GuidesScreen.tsx)).

</details>

<details>
<summary><strong>2. Fullscreen "Show to Listener" Billboard Mode</strong> — <em>Legible next to concrete mixers & clinic queues</em></summary>

- Every translation card includes a **Show** button that opens [BillboardModal.tsx](src/components/BillboardModal.tsx).
- Displays giant high-contrast target-language text (`clamp(28px, 6.8vw, 44px)`), phonetic pronunciation (`Say it`), source text below for mutual verification, and a full-width **Replay Audio** button.
- Closes via tap, `Escape`, or the Android hardware back button ([App.tsx](src/App.tsx)).

</details>

<details>
<summary><strong>3. Contextual 1-Tap Quick Replies (Localized in All 11 Scripts)</strong> — <em>Two-way dialogue without touching the mic</em></summary>

- On the latest conversation card, [replies.ts](src/data/replies.ts) surfaces 2–3 context-aware reply chips for the **opposite speaker** with **native-script labels across all 11 languages** (e.g., `இப்போ ஏற்பாடு பண்றேன்`, `5 నిమిషాలు ఆగండి`, `காலை-இரவு சாப்பிட்ட பின்`) alongside compact English cues.
- Tapping a chip immediately translates and speaks the reply back in the other person's language ([ChatFeed.tsx](src/components/ChatFeed.tsx)).

</details>

<details>
<summary><strong>4. Slot-Preserving & Indic-Matra-Aware Offline Translator</strong> — <em>Works in airplane mode</em></summary>

- **11-Language Stopwords & No-Guess Safety Guard**: [translate.ts](src/lib/translate.ts) preserves Indic vowel signs/halants (`\p{M}`), filters stopwords across all 11 languages, requires confident scoring (`>= 0.58`) before auto-speaking offline, surfaces a **"Did you mean?" picture confirmation card** (`0.30–0.58`) without auto-speaking, and treats unrelated chitchat as a silent no-match prompt.
- **Spoken Number-Word & Digit Slot Preservation**: Spoken Hindi/Hinglish/Indic number words (`"सात सौ पचास"` → `750`) and Indic digits (`०-९`, `০-৯`, etc.) are normalized in [ledger.ts](src/lib/ledger.ts) and injected into matched scenarios.
- **Explicit Guided Mode vs Multi-Provider Free-Form AI**: When no AI key exists, the header explicitly signals **`Guided only`**; when configured (`OpenAI`, `Gemini`, `Groq`, or `Sarvam`), VaniSetu sends recent conversation history and extracts structured pay, overtime, and safety entities.

</details>

<details>
<summary><strong>5. Wispr Flow Hero & Bharat Field-Term Telemetry</strong> — <em>Built for noisy worksites</em></summary>

- Records mono 16 kHz PCM WAV via an off-thread `AudioWorkletNode` (with `ScriptProcessorNode` and `MediaRecorder` + `OfflineAudioContext` fallbacks) in [wispr.ts](src/lib/wispr.ts) and [wav.ts](src/lib/wav.ts), preventing UI frame drops on budget Android devices.
- Sends a 21-term `SITE_DICTIONARY` (`VaniSetu`, `mistri`, `thekedar`, `mazdoor`, `dihadi`, `overtime`, `helmet`, `gloves`, `harness`, `scaffold`, `ration`, `paisa`, `salary`, `UPI`, `account`, `haspataal`, `hospital`, `ambulance`, `dawai`, `bukhar`, `paracetamol`), auto-retries Odia via Wispr auto-detect if rejected, and auto-downgrades to Whisper or Device speech on transient outages.
- Highlights **`Wispr Flow cleaned`** raw-vs-polished diff comparison (including a built-in **15s Wispr Hero Beat** inside **Demo**), detected Bharat domain terms (`Site terms`), structured pay/OT/urgency pills, and turn latency directly on the card metadata ([ChatFeed.tsx](src/components/ChatFeed.tsx)).

</details>

<details>
<summary><strong>6. Shift Safety & Pay Log (Persisted) + Server Proxy + Emergency SOS</strong> — <em>Accountability & production security</em></summary>

- **Structured Shift Safety & Pay Ledger** ([ShiftLogModal.tsx](src/components/ShiftLogModal.tsx), [ledger.ts](src/lib/ledger.ts)): Persists turns in `localStorage` (`vanisetu.messages.v1`), summarizes agreed/noted `₹` pay, overtime hours, and safety logs, reads the summary aloud in the worker's native language, and exports via **WhatsApp**, **Copy**, or `.txt` receipt.
- **Server-Side Proxy (`/api/*`) & Neural Cloud TTS** ([api/_proxy.js](api/_proxy.js), [server.mjs](server.mjs)): On Vercel or Docker, `WISPR_API_KEY`, `LLM_API_KEY`, `SPEECH_API_KEY`, and `SARVAM_API_KEY` / `TTS_API_KEY` stay strictly server-side via `/api/health`, `/api/wispr`, `/api/translate`, `/api/whisper`, and `/api/tts` (`30 req/min/IP` rate limit). Settings is a bottom sheet reachable from the status pill and the Settings tab, with no hidden long-press gate.
- **Emergency Mode** ([EmergencyOverlay.tsx](src/components/EmergencyOverlay.tsx)): Full-screen red SOS view with alarm sweep + vibration ([audio.ts](src/lib/audio.ts)), urgent spoken phrase in all 8 local languages, and one-tap `tel:108` (Ambulance) / `tel:112` (National Emergency) links.

</details>

---

## 🌏 Interactive 11-Language Explorer

VaniSetu connects **5 worker languages** with **8 local languages**. Hindi and Telugu are selectable on both sides, so the matrix holds **11 unique languages**.

| Role | Language | Native Script | TTS Locale | Wispr ISO | Native Hold Hint | Native Release Hint |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Worker** | Bhojpuri | भोजपुरी | `hi-IN` *(Hindi voice)* | `hi` | दबा के बोलीं | छोड़ीं |
| **Both** | Hindi | हिन्दी | `hi-IN` | `hi` | दबाकर बोलें | छोड़ें |
| **Worker** | Odia | ଓଡ଼ିଆ | `or-IN` | `or` | ଚାପି କୁହନ୍ତୁ | ଛାଡ଼ନ୍ତୁ |
| **Worker** | Bengali | বাংলা | `bn-IN` | `bn` | চেপে বলুন | ছাড়ুন |
| **Both** | Telugu | తెలుగు | `te-IN` | `te` | నొక్కి పట్టి మాట్లాడండి | వదలండి |
| **Local** | Tamil | தமிழ் | `ta-IN` | `ta` | அழுத்திப் பேசுங்க | விடுங்க |
| **Local** | Kannada | ಕನ್ನಡ | `kn-IN` | `kn` | ಒತ್ತಿ ಮಾತನಾಡಿ | ಬಿಡಿ |
| **Local** | Malayalam | മലയാളം | `ml-IN` | `ml` | അമർത്തി പറയൂ | വിടൂ |
| **Local** | Marathi | मराठी | `mr-IN` | `mr` | दाबून बोला | सोडा |
| **Local** | Gujarati | ગુજરાતી | `gu-IN` | `gu` | દબાવીને બોલો | છોડો |
| **Local** | English | English | `en-IN` | `en` | Hold and speak | Release |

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
| **Telugu** | నాకు ఒక సేఫ్టీ హెల్మెట్ కావాలి. నా హెల్మెట్ పగిలిపోయింది. | `Naaku oka safety helmet kaavali. Naa helmet pagilipoyindi.` |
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
| `WISPR_API_KEY` / `LLM_API_KEY` / `SPEECH_API_KEY` / `SARVAM_API_KEY` | Server (Vercel / Docker) | Keeps API keys off the browser via `/api/*` proxy (`30 req/min/IP`) & optional neural TTS | *empty (offline / device)* |
| `VITE_WISPR_API_KEY` | Client build (`.env.local`) | Wispr Flow cloud dictation for standalone APKs | *empty (device speech)* |
| `VITE_LLM_API_KEY` | Client build (`.env.local`) | OpenAI-compatible free-form translation key | *empty (offline phrasebook)* |
| `VITE_LLM_BASE_URL` | Server / Client | Chat Completions / Whisper base endpoint | `https://api.openai.com/v1` |
| `VITE_LLM_MODEL` | Server / Client | Model passed to `/chat/completions` | `gpt-4o-mini` |

</details>

<details>
<summary><strong>4. Capacitor 8 Android Native App (<code>ai.vanisetu.app</code>)</strong></summary>

Requires **Node 20+**, **JDK 21** (configured in [android/app/capacitor.build.gradle](android/app/capacitor.build.gradle)), and **Android SDK** (`ANDROID_HOME`).

```bash
npm run android:sync   # Builds dist/ and runs cap sync android
npm run android:apk    # Syncs and runs ./gradlew assembleDebug
```

Debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`

**Prebuilt signed APK:** [vanisetu-theta.vercel.app/vanisetu-1.0.apk](https://vanisetu-theta.vercel.app/vanisetu-1.0.apk) ([repo copy](submission/vanisetu-1.0.apk)) — 4.4 MB, release-signed, Android 7.0+ (`minSdk 24`), `targetSdk 36`. Built from the final web bundle and launched on an Android 15 emulator; see [walkie](submission/screenshots/apk-walkie.png), [language picker](submission/screenshots/apk-languages.png), [guides](submission/screenshots/apk-guides.png) and [settings](submission/screenshots/apk-settings.png).

Install over USB (or copy the APK to the phone and open it):

```bash
adb install -r submission/vanisetu-1.0.apk
```

The APK is signed with a local release key for sideloading, not a Play Store publishing key. Without server keys it runs the same zero-key mode as the web build: offline guides, device TTS and guided translation.

Latest emulator verification: **9 Dec 2026**, Android 15 (API 35), app process alive, Walkie / Guides / Settings rendered with no fatal logcat errors.

Native integrations configured in [capacitor.config.ts](capacitor.config.ts) & [AndroidManifest.xml](android/app/src/main/AndroidManifest.xml):
- `@capacitor-community/speech-recognition` (with Hindi fallback)
- `@capacitor-community/text-to-speech` (Android system voices)
- `@capacitor/app` (hardware back-button hierarchy: Billboard → Emergency → Sheets → Active talk → Demo → Exit)
- `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/splash-screen`

</details>

---

## 🎙️ Demo & Judge Walkthrough

For judge verification, open the app with **`?demo=1`** to preload a Bhojpuri ↔ Tamil bridge state, follow [submission/judge-script.md](submission/judge-script.md), or watch the **[3-minute demo video](submission/vanisetu-demo.mp4)**. The 16:9 pitch deck is at [submission/pitch-deck.html](submission/pitch-deck.html) ([PDF](submission/vanisetu-pitch-deck.pdf)).

### Verified In This Build

- **174 automated browser checks pass** against both the Vite preview and the Docker container: 135 smoke, 24 Wispr, 15 proxy.
- **Zero-key startup** is exercised end to end: guided offline translation, device TTS, picture guides, SOS, shift log and both 6-turn sample conversations.
- **Docker** is built from a clean context with no `.env`, no secrets and no network calls at boot; `/api/health` truthfully reports `wispr:false`, `ai:false`, `tts:false` until server keys are set.
- **Honest disabled states**: the web build labels the two-phone relay card as native-only instead of pretending it works.

### Not Included In This Build

These are deliberately **not** claimed in the UI, README, deck or video:

- Native two-phone Nearby/Wi-Fi Direct relay (marked `2-phone: off` and `Pair` disabled).
- Offline on-device ASR or a SQLite/local model cache.
- Volume-key push-to-talk and a separate two-phone mode.
- Any specific count of “Opus clips” or live Wispr benchmark numbers. The Wispr path is verified with a mocked API transport; no live key was available.

---

## ✅ Verification & Test Suite

With the app served via Node server (`server.mjs`, with `.env.local` keys unset so device speech stubs run):

```bash
npm test
```

| Suite | Checks | What It Verifies |
| :--- | :---: | :--- |
| [tests/smoke.mjs](tests/smoke.mjs) | **135** | Two-panel walkie layout, green/orange panel colours, control strip (`status · flip · guides · SOS`), four tabs, eight local and five worker language pickers, 180° flip, Settings sheet & dark theme, picture-guide tiles, 2-second SOS hold, all-guides sheet, offline text trial, spoken Hindi number words (`750`), compound intents, Hinglish urgent matching, `"Did you mean?"` guard (silent no-auto-speak), chitchat rejection, AI success/failure fallback, multi-turn AI history & entity pills, fullscreen Billboard, Shift Ledger spoken summary & WhatsApp share, both 6-turn sample conversations, `?demo=1` preload, two-way PTT, in-flight cancellation, `390×844`, `360×640`, `1280×900`, and zero console errors |
| [tests/wispr.mjs](tests/wispr.mjs) | **24** | Wispr key persistence, `POST` request shape (`Bearer` auth, language mapping, 16 kHz `RIFF` WAV, `VaniSetu` app context), exclusive mic ownership (`__recognitionStarts === 0`), Bharat code-switched `Site terms` pills, latency badge, Tamil TTS output, 401 rejected-key handling, Odia auto-detect retry, and transient outage auto-downgrade to Device speech |
| [tests/proxy.mjs](tests/proxy.mjs) | **15** | `/api/health`, `/api/wispr`, `/api/translate`, `/api/whisper`, and `/api/tts` proxy routes, server-key injection, conversation history & entity forwarding, CORS header bypass (`x-wispr-key`), `503`/`400`/`404` handling, SPA static routing, and `30 req/min/IP` rate limiter |

### Interactive Readiness Checklist

- [x] Zero-key startup works on web & Docker (`Guided only` + `Device` mode)
- [x] Server-side `/api/*` key proxy + neural TTS (`/api/tts`) + `30 req/min/IP` rate limiting implemented for Vercel & Docker
- [x] `localStorage` conversation persistence + structured Shift Ledger (spoken readout & WhatsApp share) + eager-mounted sheets for reliable open/close transitions
- [x] Localized native-script UI cues, status-pill Settings, `?demo=1` preload, picture guides, and 1-tap quick replies across all 11 languages
- [x] Capacitor 8 Android shell configured for `ai.vanisetu.app` / `VaniSetu` and synced via `npm run android:sync`
- [x] 174 / 174 automated checks passing (`smoke.mjs` + `wispr.mjs` + `proxy.mjs`)
- [ ] Optional: add `WISPR_API_KEY` / `LLM_API_KEY` server keys to switch the status pill from `Offline · guided` to `Wispr + AI on`; the app is fully usable without them

---

## 🗂️ Workspace Map

<details>
<summary><strong>Click to browse all project directories and files</strong></summary>

```text
vanisetu/
├── .env.example                 Documented build-time VITE_* variables
├── capacitor.config.ts          Capacitor 8 appId (ai.vanisetu.app), appName (VaniSetu), plugins
├── Dockerfile                   Multi-stage Node 22 build -> Node runtime (port 3000)
├── docker-compose.yml           Maps 3000:3000 with zero required environment secrets
├── vercel.json                  SPA rewrite & security/cache headers
├── src/
│   ├── App.tsx                  View state, voice turns, sheet wiring, demo runner, SOS
│   ├── components/
│   │   ├── WalkieScreen.tsx     Two-panel home, control strip, quick phrases, demo ribbon
│   │   ├── GuidesScreen.tsx     Picture-guide grid, offline banner, relay card, SOS hold
│   │   ├── TabBar.tsx           Walkie / Guides / Log / Settings navigation
│   │   ├── TalkButton.tsx       Full-width hold-to-talk button with native hints & waveform
│   │   ├── LanguagePicker.tsx   Panel language trigger + native-script popover
│   │   ├── ChatFeed.tsx         Log cards, field-term pills, latency badge, quick replies
│   │   ├── BillboardModal.tsx   Fullscreen high-contrast placard for noisy environments
│   │   ├── ShiftLogModal.tsx    Categorized session log with clipboard copy & .txt receipt
│   │   ├── GuidesSheet.tsx      Work / Health / Pay picture guide tabs
│   │   ├── SettingsDrawer.tsx   Wispr/LLM keys, voice check, text trial, shift tools
│   │   ├── SimulateModal.tsx    Two 6-turn sample conversations
│   │   └── EmergencyOverlay.tsx Fullscreen SOS + alarm + 108/112 dialing
│   ├── data/
│   │   ├── languages.ts         11 languages, TTS/STT locales, native hints, welcome & SOS prompts
│   │   ├── uiStrings.ts         Native-script zero-literacy UI strings across all 11 languages
│   │   ├── replies.ts           Contextual 1-tap quick-reply mappings
│   │   ├── scenarioExtra.ts     Telugu + English phrases for all 40 scenarios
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
│   ├── smoke.mjs                135 E2E browser checks
│   ├── wispr.mjs                24 Wispr Flow API, Odia retry & outage fallback checks
│   └── proxy.mjs                15 server proxy (/api/*) & rate-limiter checks
├── submission/
│   ├── pitch-deck.html          Text-selectable 16:9 HTML pitch deck
│   ├── judge-script.md          Judge walkthrough + offline backup plan
│   ├── make-deck.mjs            Playwright 16:9 PDF generator
│   ├── record-demo.mjs          Captioned 3-minute Playwright demo recorder
│   ├── vanisetu-1.0.apk         Signed release APK (Android 7.0+)
│   ├── vanisetu-demo.mp4        Recorded walkthrough of the final UI
│   ├── screenshots/             Final web + Android emulator captures
│   └── vanisetu-pitch-deck.pdf  Generated 16:9 PDF pitch deck
└── android/                     Synced Capacitor 8 Android Gradle project (ai.vanisetu.app)
```

</details>

---

### Safety & Privacy Notes

- **Emergency calls are user-triggered**: SOS plays a sweep tone and speaks the emergency phrase, but never auto-dials; the user taps **108** or **112**.
- **Audio privacy**: Microphone audio is uploaded only while holding Talk when a Wispr Flow or Whisper key is configured; offline scenarios, picture guides, quick replies, and sample conversations never transmit audio.
- **Medical & legal disclaimer**: VaniSetu is a communication bridge, not a medical or legal authority.
