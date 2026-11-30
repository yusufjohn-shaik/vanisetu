# VaniSetu — बोल सेतु

**A voice bridge for every worker.**

VaniSetu is a voice-first, bi-directional walkie-talkie for low-literacy workers in India. A worker holds one big button and speaks in Bhojpuri, Hindi, Odia or Bengali. The local person hears easy Tamil, Kannada, Malayalam, Marathi or Gujarati — spoken aloud and shown as large, simple text with phonetics.

No reading. No typing. No API key needed. It runs as a website and as a native Android app.

---

## What it does

- **Two-sided push-to-talk** — a 96 px hold-to-talk button on each side, with a live ring animation, elapsed timer, and a microphone spectrum.
- **Nine languages** — worker side: Bhojpuri, Hindi, Odia, Bengali. Local side: Tamil, Kannada, Malayalam, Marathi, Gujarati. Bhojpuri is voiced with a Hindi voice.
- **34 built-in real-life scenarios** — work and safety, health, pay, leave and ration. 29 appear as picture guides; 5 are extra conversation replies.
- **Offline dialect matcher** — normalises the recognised sentence, compares it against every phrase in all worker/local languages using bigram similarity, token overlap, keyword hits and English title matching. No network required.
- **Optional AI translator** — any OpenAI-compatible `/chat/completions` endpoint. The prompt is tuned to keep field words such as *dihadi*, *overtime*, *scaffold*, *UPI* and *ration*, and to return easy spoken language plus Roman phonetics. If the AI fails, the offline phrasebook answers instead.
- **Speech out** — the Android system voice in the app, or the browser's Indian-locale voices on the web, with visual "Speaking" feedback and Replay Audio on every card.
- **Speech in** — Wispr Flow cloud dictation when a key is saved, otherwise Android's own recogniser in the app or Web Speech in a browser, with an optional Whisper-compatible backup.
- **Picture guides** — Work & Safety, Health, Pay & Leave. One tap translates and speaks the phrase in the local language.
- **Simulate Sample Conversation** — two six-turn lifelike conversations with automatic cards, spectrum animation and speech. Use it for demos, assessors, or any device without a microphone.
- **Emergency mode** — full-screen red SOS screen, urgent local-language speech, English and local-language messages, and tap-to-dial **108** (ambulance) and **112** (national emergency).
- **Table-top mode** — the central switch rotates the local side 180° so two people can sit face to face.
- **Feedback** — thumbs up / down on every translation, saved locally.
- **Mobile-native shell** — Capacitor Android app with launcher icon, splash screen, safe-area insets, Android back button handling and system TTS.
- **Responsive** — tested from 320 × 568 to desktop, with a 100dvh mobile shell.

---

## Hackathon submission (Round 2)

This repository is the hackathon prototype. It is a real, working app — not a slide deck.

### Start with one command

```bash
docker compose up --build
```

Open **http://localhost:3000**. The app shows its main screen immediately. No `.env`
file and no API keys are needed. Optional keys are entered in the app's Settings
drawer and are stored only in that browser. If a key is missing, the app stays in
offline/device mode and shows `OFFLINE` or `DEVICE` in Settings instead of failing.

A `.env.example` is included for documentation only; the prototype does not read it.

### Submission checklist

| Requirement | Where |
| --- | --- |
| Public GitHub code | Repository URL to be supplied after `git init` / push |
| `docker-compose.yml` | Repository root, maps `3000:3000` |
| App on the opened port | http://localhost:3000 after `docker compose up --build` |
| Starts without secrets | Yes — offline phrasebook and device speech are the defaults |
| `.env.example` | Repository root |
| 300+ lines of original code | `src/`, `tests/`, and Android shell; see `src/lib/` and `src/App.tsx` |
| Demo video (≤ 3 min) | `submission/vanisetu-demo.mp4` |
| Pitch deck PDF | `submission/vanisetu-pitch-deck.pdf` |
| Live link (optional) | Not included; the judges can run the Docker command |

### Verify the prototype

```bash
npm test
```

`npm test` runs 80 browser checks and 18 Wispr API/audio checks. The Wispr tests
mock the network, so no Wispr key is needed.

---

## Run it on the web

```bash
cd /home/john/vanisetu
npm install
npm run dev
```

Open the printed URL (usually `http://localhost:5173`). For a production build:

```bash
npm run build
npm run preview
```

The preview server serves the built app on `http://localhost:4173`.

### Best browser

Chrome on Android or desktop gives the best Indian speech voices and Web Speech recognition. Safari/iOS supports speech synthesis and may support recognition. If live speech is unavailable, every picture guide and both sample conversations still work.

Microphone permission is required for live push-to-talk. If it is blocked, the app explains what to do and points to the guides.

---

## Build the Android app

The app is wrapped with Capacitor 8. The Android project lives in `android/` and uses application ID `ai.vanisetu.app`.

### Requirements

- Node 20+ and the project dependencies (`npm install`)
- JDK **21** (Capacitor 8 compiles its Android library with Java 21; JDK 17 is too old)
- Android SDK with platform 36 and build-tools 34+
- `ANDROID_HOME` pointing at the SDK

### Debug APK

```bash
export JAVA_HOME=/path/to/jdk-21
export ANDROID_HOME=/path/to/Android/sdk

npm run android:apk
```

On this machine JDK 21 is at `/home/john/.gradle/jdks/jdk-21.0.13.1+2` and the SDK is at `/home/john/Android/sdk`.

That runs the web build, `cap sync android`, and Gradle `assembleDebug`. The APK is written to:

```
android/app/build/outputs/apk/debug/app-debug.apk
```

To install it on a USB-connected phone with debugging enabled:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Or copy the APK to the phone and open it (allow "install unknown apps" for the file manager).

### Release build

Create a signing key, configure it in `android/app/build.gradle`, then:

```bash
cd android
./gradlew assembleRelease
```

The debug APK is for testing only and is not signed for the Play Store.

### What the native shell adds

- **Android speech recognition** — `@capacitor-community/speech-recognition`, with runtime microphone permission and a Hindi fallback for languages the phone lacks.
- **Android text-to-speech** — `@capacitor-community/text-to-speech`, so replies are spoken even when WebView has no speech synthesis. Missing voices can be installed in Android Settings → Text-to-speech output.
- **Safe areas** — status bar, notch and gesture-bar insets are applied to the header, stage, sheets, toast and emergency screen.
- **Back button** — closes the emergency screen or a sheet first, cancels a live recording, stops a demo, then exits the app.
- **Splash and status bar** — dark `#0F172A` splash, icon and launcher assets generated from `resources/`.

---

## Wispr Flow speech (recommended)

VaniSetu integrates the [Wispr Flow Voice API](https://api-docs.wisprflow.ai/) for high-accuracy dictation in noisy sites.

1. Get an API key from the Wispr Flow developer platform.
2. Open **Settings** in VaniSetu → **Wispr Flow speech**.
3. Paste the key and press **Save settings**.

When a Wispr key is saved:

- Holding the talk button records mono 16 kHz PCM WAV and sends it to `https://platform-api.wisprflow.ai/api/v1/dash/api`.
- The request carries the matching ISO language (`hi` for Bhojpuri and Hindi, `or`, `bn`, `ta`, `kn`, `ml`, `mr`, `gu`) and a small site dictionary so names such as *mistri*, *thekedar* and *haspataal* survive.
- Wispr takes exclusive use of the microphone; Android's own recogniser is not started at the same time, which avoids audio-input conflicts.
- If Wispr fails (bad key, quota, network), VaniSetu shows a short reason and can fall back to the Whisper-compatible key if one is configured. The offline phrasebook and picture guides always keep working.

**Security:** this prototype stores the Wispr key in the phone's `localStorage` and calls the API directly, as the Wispr browser quickstart does. That is fine for a pilot with your own device, but a shipped app should request short-lived tokens from a backend instead of embedding a long-lived key. See the client-auth pages in the Wispr docs.

**CORS:** Wispr's browser sample calls the REST endpoint from a web page, so cross-origin requests are expected to work. If a future Wispr policy blocks the Capacitor origin (`https://localhost`), move the call behind a small backend proxy.

---

## Optional API keys

Open **Settings** (gear icon):

1. **AI translator** — paste an OpenAI-compatible key, API address (for example `https://api.openai.com/v1`) and model. Stored only in this device's `localStorage`.
2. **Wispr Flow speech** — the recommended cloud dictation key (see above).
3. **Whisper fallback** — optional Whisper-compatible key. Used when Wispr is unavailable, or as the cloud path when no Wispr key is set.

Keys are never sent anywhere unless you save one and use free-form speech or the assessor text trial. The built-in scenarios, guides and samples never need a key.

---

## Tests

Two Playwright suites run against the built app:

- `tests/smoke.mjs` — layout, sample playback, both PTT directions, picture guides, feedback, replay, emergency dialling, settings persistence, AI success and failure fallback, and cancellation of an in-flight translation.
- `tests/wispr.mjs` — key storage, Wispr request shape (bearer auth, language, 16 kHz WAV, context), transcript card and Tamil speech, no device recognition while Wispr is on, and the rejected-key path.

With a preview server already running on port 4173:

```bash
npm run build
npm test
```

The suites use the system Chrome at `/usr/bin/google-chrome`, stub speech synthesis and recognition, and mock the Wispr endpoint (no real key is needed). Screenshots go to `/tmp/vanisetu-shots`.

Latest run: **80 smoke checks + 18 Wispr checks passed, 0 failed** at 390 × 844, 360 × 640 and 1280 × 900.

The debug APK was also installed and exercised on an Android 15 (API 35) emulator with KVM: launch, WebView rendering, the six-turn sample conversation with Android system TTS, picture guides, saving a Wispr key in Settings, emergency mode with hardware back-button handling, microphone permission and native speech start were all verified. The status and gesture bars are dark, safe areas are clear, and there are no app console errors.

Two things remain for a real pilot: no live Wispr API key was available here (only a mocked endpoint), and an emulator has no real microphone, so recognition accuracy, voices and permission prompts should be checked on a physical Android phone.

---

## Project map

```
src/
  App.tsx                  voice turns, samples, guides, settings, emergency orchestration
  components/
    TalkZone.tsx           96 px hold-to-talk, language pills, spectrum
    ChatFeed.tsx           bilingual cards, replay, feedback, live bubbles
    GuidesSheet.tsx        Work / Health / Pay picture guides
    SettingsDrawer.tsx     Wispr/Whisper keys, voice check, assessor text trial
    SimulateModal.tsx      sample conversation picker
    EmergencyOverlay.tsx   full-screen SOS, 108 / 112
    TableDivider.tsx       face-to-face flip switch
  data/
    languages.ts           nine languages, locales, emergency phrases
    scenariosWork.ts       10 work and safety scenarios
    scenariosHealth.ts     13 health scenarios
    scenariosPay.ts        11 pay, leave and ration scenarios
    samples.ts             two six-turn sample conversations
  lib/
    translate.ts           offline matcher, AI translator, fallback
    recognition.ts         Android recogniser, Web Speech, Whisper
    wispr.ts               Wispr Flow REST client and 16 kHz recorder
    wav.ts                 WAV encode, resample, base64
    platform.ts            native-shell detection
    audio.ts               microphone, analyser, alarm, tones
    tts.ts                 Android TTS and browser voice selection
    storage.ts             local preferences and feedback
  styles/                  base, zones, chat, sheets, emergency, responsive
tests/
  smoke.mjs                end-to-end browser checks
  wispr.mjs                Wispr Flow integration checks
android/                   Capacitor Android project
resources/                 icon, mark and splash source images
```

---

## Safety notes

- Emergency mode plays an alarm and speaks the emergency sentence, but it does **not** place a call automatically. The user must tap **108** or **112**.
- The offline phrasebook is a communication aid, not a medical or legal service. For urgent health or safety needs, call the emergency number.
- Speech recognition quality depends on the service, the device microphone and the dialect. Use the picture guides when recognition struggles.
- Audio leaves the phone only when a Wispr Flow or Whisper key is saved and the user holds the talk button. The picture guides and offline phrasebook never upload anything.
