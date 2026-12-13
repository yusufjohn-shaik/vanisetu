# VaniSetu — 60-Second Judge Walkthrough

## Before the demo: verify the public deployment

Deploy the current branch to the chosen public host, then verify the exact URL from a separate network/device:

```bash
PUBLIC_URL="https://<public-app-url>"
curl -fsS "$PUBLIC_URL/"
curl -fsS "$PUBLIC_URL/api/health"
```

`/api/health` reports provider configuration, not successful credentials: configured keys are `not-tested` until an explicit Settings preflight. Use **Test configured server providers** for a low-cost Wispr auth check, one-token LLM check, and Whisper host check. TTS stays `not-tested` unless exercised in a real turn. Do not describe a provider as live based only on a saved key, scripted sample, or public page load.

**Deployment status checked for this work:** the linked `vanisetu-theta.vercel.app` URL responds, but currently serves the previous bundle and its health endpoint returns only legacy key booleans (no `providers` states). Redeploy this revision and repeat the checks before presenting the meeting agent as live.

## One-minute story: a meeting becomes work

1. **0–10s — Open the app.** Use the public app with `?demo=1` to preload a Bhojpuri ↔ Tamil conversation, then tap **Meeting → tasks**. The first open is visible from the conversation action bar.
2. **10–20s — Show the safe fallback.** Tap **Run 1-minute scripted demo**. Keep the **Scripted sample** label visible; it is a written scenario, not live audio or a Wispr result.
3. **20–40s — Review execution details.** Point out the ₹750 decision, proposed action items, speaker/owner, deadline, and urgency. Save the reviewed items to the on-device tracker.
4. **40–50s — Show memory.** Tap **Try scripted wage-change follow-up**, save it, and show that the changed ₹850 decision is flagged against the earlier meeting. The weekly digest groups open work by person.
5. **50–60s — Demonstrate consent.** Tap **Export**. Explain that no external tracker is connected; the JSON is downloaded only after **Confirm export**.

## Live voice and offline path

For an unscripted capture, close the panel and take turns with the existing **Worker** and **Local** hold-to-talk controls, then reopen **Meeting → tasks** and choose **Extract from conversation**. Use Settings to test configured provider credentials. A live Wispr label appears only when the Wispr API returned that transcript; the Demo menu's Wispr preview remains explicitly scripted. Wispr failure proceeds through configured Whisper and then device speech. Without network or keys, use the built-in guided phrases and on-device speech.

## Evidence checklist

- [ ] Confirm the public app URL and `/api/health` response from a second device/network immediately before presenting.
- [ ] Record genuine screenshots/video and unscripted provider results only if actually captured; none are implied by this script.
- [ ] Run `npm test` on the submitted revision and report its actual result.
- [ ] State clearly that meeting history/tasks are local to the device and external tracker posting is not implemented.
