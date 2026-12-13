import { createServer } from 'node:http'
import { checkDailyCap, checkRateLimit, resetRateLimitsForTest } from '../api/_proxy.js'
import { createAppServer } from '../server.mjs'

const passes = []
const failures = []

function check(name, condition, detail = '') {
  if (condition) {
    passes.push(name)
    console.log(`  PASS  ${name}`)
  } else {
    failures.push(`${name}${detail ? ` — ${detail}` : ''}`)
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const originalFetch = globalThis.fetch
const originalEnv = { ...process.env }

const appServer = createAppServer()
await new Promise((resolve) => appServer.listen(0, '127.0.0.1', resolve))
const port = appServer.address().port
const base = `http://127.0.0.1:${port}`

// Mock upstream LLM & Sarvam TTS server on localhost
const upstreamCalls = []
const llmServer = createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const raw = Buffer.concat(chunks).toString('utf8')
  const parsedBody = req.headers['content-type']?.includes('application/json') ? JSON.parse(raw) : raw
  upstreamCalls.push({
    url: req.url,
    auth: req.headers.authorization,
    body: parsedBody,
  })
  res.writeHead(200, { 'Content-Type': 'application/json' })
  if (req.url?.includes('/audio/transcriptions')) {
    res.end(JSON.stringify({ text: 'मुझे आज का पैसा चाहिए' }))
    return
  }
  res.end(
    JSON.stringify({
      choices: [
        {
          message: {
            content: JSON.stringify({
              translation: 'சேஃப்டி ஹெல்மெட் தேவை.',
              phonetic: 'Safety helmet thevai.',
              entities: { amountInr: 750, category: 'pay', topic: 'Daily wage' },
            }),
          },
        },
      ],
    }),
  )
})
await new Promise((resolve) => llmServer.listen(0, '127.0.0.1', resolve))
const llmBase = `http://127.0.0.1:${llmServer.address().port}/v1`

try {
  console.log('\n== Server proxy & rate limit ==')
  delete process.env.WISPR_API_KEY
  delete process.env.LLM_API_KEY
  delete process.env.SPEECH_API_KEY
  delete process.env.SARVAM_API_KEY
  delete process.env.TTS_API_KEY

  const healthOff = await originalFetch(`${base}/api/health`)
  const healthOffJson = await healthOff.json()
  check(
    'health reports false when no server keys set',
    healthOff.status === 200 &&
      !healthOffJson.wispr &&
      !healthOffJson.ai &&
      !healthOffJson.whisper &&
      !healthOffJson.tts &&
      healthOffJson.providers?.wispr === 'unconfigured' &&
      healthOffJson.providers?.ai === 'unconfigured',
  )

  const wispr503 = await originalFetch(`${base}/api/wispr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: 'UklGRg==', language: ['hi'] }),
  })
  check('wispr proxy returns 503 when key missing', wispr503.status === 503)

  const translate503 = await originalFetch(`${base}/api/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'helmet', sourceLang: 'bho', targetLang: 'tam' }),
  })
  check('translate proxy returns 503 when key missing', translate503.status === 503)

  const whisper503 = await originalFetch(`${base}/api/whisper`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: 'UklGRg==', lang: 'bho' }),
  })
  check('whisper proxy returns 503 when key missing', whisper503.status === 503)

  const tts503 = await originalFetch(`${base}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'வணக்கம்', lang: 'tam' }),
  })
  check('tts proxy returns 503 when key missing', tts503.status === 503)

  process.env.WISPR_API_KEY = 'wsk_server_secret'
  process.env.LLM_API_KEY = 'sk_server_secret'
  process.env.SPEECH_API_KEY = 'sk_speech_secret'
  process.env.SARVAM_API_KEY = 'srv_tts_secret'
  process.env.LLM_BASE_URL = llmBase

  const healthOn = await originalFetch(`${base}/api/health`)
  const healthOnJson = await healthOn.json()
  check(
    'health reports true when server keys configured',
    healthOnJson.wispr === true &&
      healthOnJson.ai === true &&
      healthOnJson.whisper === true &&
      healthOnJson.tts === true &&
      healthOnJson.providers?.wispr === 'not-tested' &&
      healthOnJson.providers?.ai === 'not-tested',
  )

  // Intercept outbound Wispr and Sarvam fetches while allowing local test traffic to pass through
  const wisprHeaders = []
  let healthProbeMode = false
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://platform-api.wisprflow.ai/')) {
      wisprHeaders.push(init?.headers ?? {})
      if (healthProbeMode) {
        return new Response(JSON.stringify({ detail: 'Audio is required.' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(JSON.stringify({ text: 'मुझे हेलमेट चाहिए', detected_language: 'hi' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (healthProbeMode && String(url).endsWith('/chat/completions')) {
      return new Response(JSON.stringify({ error: { message: 'invalid test key' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (healthProbeMode && String(url).endsWith('/models')) {
      return new Response(JSON.stringify({ error: { message: 'upstream unavailable' } }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    if (String(url).startsWith('https://api.sarvam.ai/')) {
      return new Response(JSON.stringify({ audios: ['UklGRg=='] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return originalFetch(url, init)
  }

  healthProbeMode = true
  const preflightHealth = await originalFetch(`${base}/api/health?preflight=1`)
  healthProbeMode = false
  const preflightJson = await preflightHealth.json()
  check(
    'explicit provider preflight distinguishes working, invalid, unavailable, and not-tested',
    preflightHealth.status === 200 &&
      preflightJson.providers?.wispr === 'working' &&
      preflightJson.providers?.ai === 'invalid' &&
      preflightJson.providers?.whisper === 'unavailable' &&
      preflightJson.providers?.tts === 'not-tested',
    JSON.stringify(preflightJson.providers),
  )

  const wisprBad = await originalFetch(`${base}/api/wispr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ language: ['hi'] }),
  })
  check('wispr proxy rejects missing audio with 400', wisprBad.status === 400)

  const wisprOk = await originalFetch(`${base}/api/wispr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: 'UklGRg==', language: ['hi'] }),
  })
  const wisprOkJson = await wisprOk.json()
  check(
    'wispr proxy injects server key and returns transcript',
    wisprOk.status === 200 &&
      wisprOkJson.text === 'मुझे हेलमेट चाहिए' &&
      wisprHeaders[0]?.Authorization === 'Bearer wsk_server_secret',
    JSON.stringify({ status: wisprOk.status, wisprOkJson, wisprHeaders }),
  )

  const translateOk = await originalFetch(`${base}/api/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: 'मुझे हेलमेट चाहिए',
      sourceLang: 'bho',
      targetLang: 'tam',
      history: [{ role: 'labour', sourceText: 'दिहाड़ी 750 है?', translatedText: 'கூலி 750?' }],
    }),
  })
  const translateOkJson = await translateOk.json()
  check(
    'translate proxy injects server key, forwards history, and returns entities',
    translateOk.status === 200 &&
      translateOkJson.translation.includes('சேஃப்டி ஹெல்மெட்') &&
      translateOkJson.entities?.amountInr === 750 &&
      upstreamCalls[0]?.auth === 'Bearer sk_server_secret' &&
      JSON.stringify(upstreamCalls[0]?.body).includes('Recent conversation:'),
    JSON.stringify({ status: translateOk.status, translateOkJson }),
  )

  const whisperOk = await originalFetch(`${base}/api/whisper`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio: 'UklGRg==', lang: 'bho' }),
  })
  const whisperOkJson = await whisperOk.json()
  check(
    'whisper proxy forwards WAV audio and returns transcript',
    whisperOk.status === 200 && whisperOkJson.text.includes('पैसा'),
    JSON.stringify({ status: whisperOk.status, whisperOkJson }),
  )

  const ttsOk = await originalFetch(`${base}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'வணக்கம்', lang: 'tam' }),
  })
  const ttsOkJson = await ttsOk.json()
  check(
    'tts proxy returns neural audio payload when configured',
    ttsOk.status === 200 && ttsOkJson.provider === 'sarvam' && ttsOkJson.audioBase64 === 'UklGRg==',
    JSON.stringify({ status: ttsOk.status, ttsOkJson }),
  )

  delete process.env.WISPR_API_KEY
  const wisprHeaderCorsOk = await originalFetch(`${base}/api/wispr`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-wispr-key': 'wsk_client_cors_bypass' },
    body: JSON.stringify({ audio: 'UklGRg==', language: ['hi'] }),
  })
  check(
    'wispr proxy accepts x-wispr-key header when server key unset',
    wisprHeaderCorsOk.status === 200 && wisprHeaders.at(-1)?.Authorization === 'Bearer wsk_client_cors_bypass',
  )

  const spa = await originalFetch(`${base}/some-spa-route`)
  const spaText = await spa.text()
  check('unknown non-api route serves SPA index.html', spa.status === 200 && spaText.includes('VaniSetu'))

  const api404 = await originalFetch(`${base}/api/does-not-exist`)
  check('unknown /api/ route returns 404', api404.status === 404)

  resetRateLimitsForTest()
  let allowedCount = 0
  for (let i = 0; i < 30; i += 1) {
    if (checkRateLimit('10.0.0.99', 1000).allowed) allowedCount += 1
  }
  const blocked = checkRateLimit('10.0.0.99', 1000)
  check('rate limiter allows 30 requests and blocks the 31st', allowedCount === 30 && !blocked.allowed && blocked.retryAfterSec >= 1)

  resetRateLimitsForTest()
  const capIp1 = checkDailyCap('10.0.0.10', 2000, 2, 5)
  const capIp2 = checkDailyCap('10.0.0.10', 2000, 2, 5)
  const capIpBlocked = checkDailyCap('10.0.0.10', 2000, 2, 5)
  check(
    'daily per-IP spend cap blocks once limit reached',
    capIp1.allowed && capIp2.allowed && !capIpBlocked.allowed && capIpBlocked.scope === 'ip',
  )

  const capOther1 = checkDailyCap('10.0.0.11', 2000, 2, 5)
  const capOther2 = checkDailyCap('10.0.0.11', 2000, 2, 5)
  const capOther3 = checkDailyCap('10.0.0.12', 2000, 2, 5)
  const capGlobalBlocked = checkDailyCap('10.0.0.13', 2000, 2, 5)
  check(
    'daily global spend cap blocks across IPs once total reached',
    capOther1.allowed &&
      capOther2.allowed &&
      capOther3.allowed &&
      !capGlobalBlocked.allowed &&
      capGlobalBlocked.scope === 'global',
  )

  resetRateLimitsForTest()
  process.env.PROXY_DAILY_IP_LIMIT = '1'
  const firstDailyReq = await originalFetch(`${base}/api/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-real-ip': '203.0.113.77' },
    body: JSON.stringify({ text: 'helmet', sourceLang: 'bho', targetLang: 'tam' }),
  })
  const secondDailyReq = await originalFetch(`${base}/api/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-real-ip': '203.0.113.77' },
    body: JSON.stringify({ text: 'helmet', sourceLang: 'bho', targetLang: 'tam' }),
  })
  const secondDailyJson = await secondDailyReq.json()
  check(
    'live /api/translate enforces PROXY_DAILY_IP_LIMIT with 429',
    firstDailyReq.status === 200 &&
      secondDailyReq.status === 429 &&
      secondDailyJson.error?.message?.includes('Daily device quota reached'),
    JSON.stringify({ first: firstDailyReq.status, second: secondDailyReq.status, secondDailyJson }),
  )
  delete process.env.PROXY_DAILY_IP_LIMIT
  resetRateLimitsForTest()
} catch (error) {
  failures.push(`fatal: ${error instanceof Error ? error.stack ?? error.message : String(error)}`)
  console.error('\nFATAL:', error)
} finally {
  globalThis.fetch = originalFetch
  process.env = originalEnv
  await new Promise((resolve) => appServer.close(resolve))
  await new Promise((resolve) => llmServer.close(resolve))
}

console.log(`\n${passes.length} passed, ${failures.length} failed`)
if (failures.length) {
  console.log('\nFailures:')
  for (const failure of failures) console.log(` - ${failure}`)
  process.exit(1)
}
