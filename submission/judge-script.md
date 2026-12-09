# VaniSetu — Judge Walkthrough

**Live app:** https://vanisetu-theta.vercel.app/?demo=1
**Mirror:** https://vanisetu-app.vercel.app/?demo=1
**Android APK:** `submission/vanisetu-1.0.apk` (4.4 MB, signed, Android 7.0+)
**Code:** https://github.com/yusufjohn-shaik/vanisetu
**Demo video:** `submission/vanisetu-demo.mp4` (3 minutes, captioned)

---

## Pre-Stage Checklist (assume venue Wi-Fi fails)

- [ ] Laptop/phone on a personal hotspot, not venue Wi-Fi.
- [ ] Public URL open once, then keep the tab alive. The app is a static SPA and keeps working if the network drops after load.
- [ ] Local backup: `docker compose up --build` → **http://localhost:3000**.
- [ ] Volume at 90%+; tap **Replay** once to confirm the device voice is audible.
- [ ] Android fallback: `adb install -r submission/vanisetu-1.0.apk` (signed, Android 7.0+) and open **VaniSetu**.
- [ ] Optional: check `/api/health`. With no server keys it correctly reports `wispr:false`, `ai:false`, `tts:false`; that is the zero-key demo mode, not an error.

---

## The 90-Second Story (Bhojpuri worker ↔ Tamil supervisor)

### 1. Hook (15s)

> "India's construction crews speak fluently, but every digital tool assumes English reading and typing. VaniSetu is a two-panel walkie-talkie: the worker speaks Bhojpuri, the supervisor hears Tamil, and neither person reads a menu."

Show the home screen. Point out the **green Tamil panel**, the **orange Bhojpuri panel**, and the single control strip between them.

### 2. Picture guide, one tap (15s)

- Stay on **Walkie**.
- Tap the **பாதுகாப்பு / सुरक्षा** (Safety) chip (or open **Guides** and tap **Helmet needed**).
- The local panel speaks the Tamil translation and the Log records the turn.
- Tap the Tamil card to open the fullscreen **billboard**; tap it again to close.

Expected: Tamil audio, large Tamil script, Roman phonetics, no page reload.

### 3. Six-turn sample conversation (25s)

- Tap the **status pill** (top of the control strip) → **Play sample** → choose the first sample.
- Six bilingual turns run automatically in about 13 seconds, alternating Tamil and Hindi voices.
- Switch to **Log** to show every card with **Replay**, **Show**, thumbs feedback and native quick replies.
- Tap **Replay** on one card; the speaking chip animates, then clears.

Expected: exactly six cards, both languages spoken, no console errors.

### 4. Safety and accountability (20s)

- Open **Settings** from the status pill or the Settings tab.
- Show **Shift log** → spoken summary + WhatsApp receipt link.
- Close it; show **180° FLIP** (local panel rotates for table-top use).
- On **Guides**, hold **SOS 112** for two seconds. Emergency Mode opens with spoken local-language alerts and `tel:108` / `tel:112` links. Close it.

Expected: short SOS taps cancel; only a full 2-second hold opens Emergency Mode.

### 5. Honest close (15s)

> "No keys, no signal, no reading: the app still translates, speaks, logs and calls for help. When a Wispr Flow or LLM key is added server-side, the same UI upgrades to cloud dictation and free-form translation. The web build does not pretend to have the native two-phone relay — that button is visibly disabled."

Stop on the **Guides** screen with the offline banner and the disabled **Pair** button visible.

---

## Judge Q&A Counters

1. **"Why not Google Translate conversation mode?"**
   Google Translate assumes literacy, typing and connectivity. VaniSetu has a native-script two-panel UI, picture guides, a spoken shift ledger, an offline confirmation guard that never auto-speaks a low-confidence guess, and a 21-term Bharat dictionary on the Wispr path.

2. **"What happens when the internet drops?"**
   The web app is already loaded and keeps running. Without keys it uses the offline phrasebook and device TTS; the status pill says **Offline · guided**. Wispr failures fall back to Whisper or device speech before the offline matcher. There is no offline ASR claim.

3. **"Does the two-phone relay work?"**
   Not in this web build. It needs the native Android Nearby/Wi-Fi Direct implementation. The button is disabled and labelled **native-only**; the home panel says **2-phone: off**. We chose an honest disabled state over a fake demo.

4. **"How is this verified?"**
   174 automated Playwright checks: 135 UI, 24 Wispr transport/fallback, 15 proxy/rate-limit. The Docker build runs with no `.env` and no secrets. The same suite passes against the Docker container on port 3000.

5. **"Which languages are supported?"**
   Eleven: Bhojpuri, Hindi, Odia, Bengali and Telugu on the worker side; Tamil, Kannada, Malayalam, Marathi, Gujarati, Telugu, Hindi and English on the local side. Telugu and Hindi are selectable on either panel.

6. **"What is not built yet?"**
   Native two-phone relay, offline ASR, a SQLite/model cache, volume-key PTT, and a live Wispr accuracy benchmark. None of these are claimed in the UI, README, deck or video.

---

## Offline Backup Plan

1. `docker compose up --build` on the laptop (port 3000).
2. Open `http://localhost:3000/?demo=1`.
3. If audio is unavailable, the captions, cards, phonetics and Log still demonstrate the full flow.
4. The recorded `submission/vanisetu-demo.mp4` is the last-resort backup.
