const WISPR_ENDPOINT = 'https://platform-api.wisprflow.ai/api/v1/dash/api'
const SARVAM_TTS_ENDPOINT = 'https://api.sarvam.ai/text-to-speech'
const RATE_WINDOW_MS = 60_000
const RATE_LIMIT_MAX = 30
const DAILY_WINDOW_MS = 86_400_000
const DEFAULT_DAILY_IP_LIMIT = 300
const DEFAULT_DAILY_GLOBAL_LIMIT = 3000
const UPSTREAM_TIMEOUT_MS = 12_000

const rateBuckets = new Map()
const dailyIpBuckets = new Map()
let dailyGlobalBucket = { count: 0, resetAt: Date.now() + DAILY_WINDOW_MS }

const STYLE_GUIDE = `You are a warm, patient interpreter and field assistant for low-literacy workers in India.
Translate the speaker's meaning into the listener's language, using conversation history when provided to resolve follow-up questions.
Rules:
- Use easy, everyday spoken language, never formal or literary language.
- Keep the speaker's tone, urgency, code-mixing and field words (dihadi, overtime, ration, scaffold, UPI, etc.).
- Keep numbers, medicine names, times and units exactly as spoken.
- For health or pay, never add advice that was not said; be precise.
- Do not add explanations, greetings or quotation marks in the translation field.
- The phonetic field must be simple Roman-script pronunciation for the translated sentence, readable by an Indian speaker.
- Also extract optional structured field entities if clearly present:
  - amountInr: numeric rupee amount (integer or null)
  - overtimeHours: numeric overtime hours (number or null)
  - leaveDays: numeric leave days (integer or null)
  - category: "work" | "health" | "pay" | null
  - topic: short 2-5 word English summary of the intent or null
  - urgency: "urgent" | "normal" | null
Return ONLY valid JSON: {"translation":"...","phonetic":"...","entities":{"amountInr":null,"overtimeHours":null,"leaveDays":null,"category":null,"topic":null,"urgency":null}}`

const LANG_NAMES = {
  bho: 'Bhojpuri',
  hin: 'Hindi',
  ori: 'Odia',
  ben: 'Bengali',
  tam: 'Tamil',
  tel: 'Telugu',
  kan: 'Kannada',
  mal: 'Malayalam',
  mar: 'Marathi',
  guj: 'Gujarati',
  eng: 'English',
}

const SARVAM_LANG_MAP = {
  bho: 'hi-IN',
  hin: 'hi-IN',
  ori: 'od-IN',
  ben: 'bn-IN',
  tam: 'ta-IN',
  tel: 'te-IN',
  kan: 'kn-IN',
  mal: 'ml-IN',
  mar: 'mr-IN',
  guj: 'gu-IN',
  eng: 'en-IN',
}

const WHISPER_LANG_MAP = {
  bho: 'hi',
  hin: 'hi',
  ori: 'or',
  ben: 'bn',
  tam: 'ta',
  tel: 'te',
  kan: 'kn',
  mal: 'ml',
  mar: 'mr',
  guj: 'gu',
  eng: 'en',
}

export function getServerConfig() {
  const str = (v) => (typeof v === 'string' ? v.trim() : '')
  const llmKey = str(process.env.LLM_API_KEY)
  const llmBaseUrl = str(process.env.LLM_BASE_URL) || 'https://api.openai.com/v1'
  const speechKey = str(process.env.SPEECH_API_KEY)
  const ttsKey = str(process.env.TTS_API_KEY)
  const sarvamKey = str(process.env.SARVAM_API_KEY)
  const openaiAudioCapable = Boolean(llmKey) && /api\.openai\.com/i.test(llmBaseUrl)
  return {
    wisprKey: str(process.env.WISPR_API_KEY),
    llmKey,
    llmBaseUrl,
    llmModel: str(process.env.LLM_MODEL) || 'gpt-4o-mini',
    speechKey: speechKey || (openaiAudioCapable ? llmKey : ''),
    ttsKey: ttsKey || (openaiAudioCapable ? llmKey : ''),
    ttsModel: str(process.env.TTS_MODEL) || 'gpt-4o-mini-tts',
    ttsVoice: str(process.env.TTS_VOICE) || 'coral',
    sarvamKey,
  }
}

export function getClientIp(req) {
  // Prefer edge-set headers. A client can spoof x-forwarded-for, but Vercel
  // overwrites x-real-ip / x-vercel-forwarded-for at the platform edge.
  const real = req.headers['x-real-ip']
  if (typeof real === 'string' && real.trim()) return real.trim()
  const vercel = req.headers['x-vercel-forwarded-for']
  if (typeof vercel === 'string' && vercel.trim()) return vercel.split(',')[0].trim()
  const forwarded = req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim()
  }
  return req.socket?.remoteAddress || 'unknown'
}

export function checkRateLimit(ip, now = Date.now(), limit = RATE_LIMIT_MAX) {
  if (rateBuckets.size > 500) {
    for (const [key, entry] of rateBuckets.entries()) {
      if (now >= entry.resetAt) rateBuckets.delete(key)
    }
  }
  const current = rateBuckets.get(ip)
  if (!current || now >= current.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS })
    return { allowed: true, remaining: limit - 1, retryAfterSec: 0 }
  }
  if (current.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    }
  }
  current.count += 1
  return { allowed: true, remaining: limit - current.count, retryAfterSec: 0 }
}

function positiveIntEnv(name, fallback) {
  const parsed = Number.parseInt(process.env[name] ?? '', 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

export function checkDailyCap(
  ip,
  now = Date.now(),
  ipLimit = positiveIntEnv('PROXY_DAILY_IP_LIMIT', DEFAULT_DAILY_IP_LIMIT),
  globalLimit = positiveIntEnv('PROXY_DAILY_GLOBAL_LIMIT', DEFAULT_DAILY_GLOBAL_LIMIT),
) {
  if (now >= dailyGlobalBucket.resetAt) {
    dailyGlobalBucket = { count: 0, resetAt: now + DAILY_WINDOW_MS }
    dailyIpBuckets.clear()
  }
  if (dailyGlobalBucket.count >= globalLimit) {
    return {
      allowed: false,
      scope: 'global',
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((dailyGlobalBucket.resetAt - now) / 1000)),
    }
  }
  if (dailyIpBuckets.size > 1000) {
    for (const [key, entry] of dailyIpBuckets.entries()) {
      if (now >= entry.resetAt) dailyIpBuckets.delete(key)
    }
  }
  const current = dailyIpBuckets.get(ip)
  if (!current || now >= current.resetAt) {
    dailyIpBuckets.set(ip, { count: 1, resetAt: now + DAILY_WINDOW_MS })
    dailyGlobalBucket.count += 1
    return { allowed: true, scope: 'ip', remaining: ipLimit - 1, retryAfterSec: 0 }
  }
  if (current.count >= ipLimit) {
    return {
      allowed: false,
      scope: 'ip',
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    }
  }
  current.count += 1
  dailyGlobalBucket.count += 1
  return { allowed: true, scope: 'ip', remaining: ipLimit - current.count, retryAfterSec: 0 }
}

export function resetRateLimitsForTest() {
  rateBuckets.clear()
  dailyIpBuckets.clear()
  dailyGlobalBucket = { count: 0, resetAt: Date.now() + DAILY_WINDOW_MS }
}

async function fetchWithTimeout(url, options, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

function isAbortError(error) {
  return Boolean(error && typeof error === 'object' && error.name === 'AbortError')
}

export function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(body)
}

export async function readJsonBody(req, maxBytes) {
  if (req.body && typeof req.body === 'object') return req.body
  const chunks = []
  let total = 0
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    total += buf.length
    if (total > maxBytes) {
      const err = new Error('Payload too large.')
      err.statusCode = 413
      throw err
    }
    chunks.push(buf)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  return JSON.parse(raw)
}

function enforceRateLimit(req, res) {
  const ip = getClientIp(req)
  const status = checkRateLimit(ip)
  if (!status.allowed) {
    sendJson(
      res,
      429,
      { error: { message: 'Too many requests. Please wait a moment and try again.' } },
      { 'Retry-After': String(status.retryAfterSec) },
    )
    return false
  }
  const daily = checkDailyCap(ip)
  if (!daily.allowed) {
    const message =
      daily.scope === 'global'
        ? 'Daily server quota reached. Offline phrasebook remains active.'
        : 'Daily device quota reached. Offline phrasebook remains active.'
    sendJson(res, 429, { error: { message } }, { 'Retry-After': String(daily.retryAfterSec) })
    return false
  }
  return true
}

async function probeProvider(url, init, { allowEmptyAudio = false } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal, cache: 'no-store' })
    if (response.status === 401 || response.status === 403) return 'invalid'
    if (response.ok || (allowEmptyAudio && (response.status === 400 || response.status === 422))) return 'working'
    if (response.status === 429 || response.status >= 500) return 'unavailable'
    return 'not-tested'
  } catch {
    return 'unavailable'
  } finally {
    clearTimeout(timer)
  }
}

export async function handleHealth(req, res) {
  const cfg = getServerConfig()
  const providerState = (configured) => (configured ? 'not-tested' : 'unconfigured')
  const preflight = new URL(req.url ?? '/', 'http://localhost').searchParams.get('preflight') === '1'
  if (preflight && !enforceRateLimit(req, res)) return
  const providers = {
    wispr: providerState(Boolean(cfg.wisprKey)),
    ai: providerState(Boolean(cfg.llmKey)),
    whisper: providerState(Boolean(cfg.speechKey)),
    tts: providerState(Boolean(cfg.sarvamKey || cfg.ttsKey)),
  }
  if (preflight) {
    const checks = []
    if (cfg.wisprKey) {
      checks.push(
        probeProvider(
          WISPR_ENDPOINT,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.wisprKey}` },
            body: '{}',
          },
          { allowEmptyAudio: true },
        ).then((status) => { providers.wispr = status }),
      )
    }
    if (cfg.llmKey) {
      checks.push(
        probeProvider(`${cfg.llmBaseUrl.replace(/\/+$/, '')}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.llmKey}` },
          body: JSON.stringify({
            model: cfg.llmModel,
            messages: [{ role: 'user', content: 'ping' }],
            max_tokens: 1,
            stream: false,
          }),
        }).then((status) => { providers.ai = status }),
      )
    }
    if (cfg.speechKey) {
      checks.push(
        probeProvider(`${cfg.llmBaseUrl.replace(/\/+$/, '')}/models`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${cfg.speechKey}` },
        }).then((status) => { providers.whisper = status }),
      )
    }
    await Promise.all(checks)
  }
  sendJson(res, 200, {
    ok: true,
    wispr: Boolean(cfg.wisprKey),
    ai: Boolean(cfg.llmKey),
    whisper: Boolean(cfg.speechKey),
    tts: Boolean(cfg.sarvamKey || cfg.ttsKey),
    providers,
  })
}

export async function handleWisprProxy(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { detail: 'Method not allowed.' })
    return
  }
  if (!enforceRateLimit(req, res)) return

  const cfg = getServerConfig()
  const headerKey = typeof req.headers['x-wispr-key'] === 'string' ? req.headers['x-wispr-key'].trim() : ''
  const wisprKey = cfg.wisprKey || headerKey
  if (!wisprKey) {
    sendJson(res, 503, { detail: 'Server Wispr Flow key is not configured.' })
    return
  }

  let body
  try {
    body = await readJsonBody(req, 6 * 1024 * 1024)
  } catch (error) {
    const status = error?.statusCode === 413 ? 413 : 400
    sendJson(res, status, { detail: status === 413 ? 'Audio clip too large.' : 'Invalid JSON payload.' })
    return
  }

  if (typeof body.audio !== 'string' || !body.audio.trim()) {
    sendJson(res, 400, { detail: 'Missing audio payload.' })
    return
  }
  const hasLanguageArray = Array.isArray(body.language)
  const language = hasLanguageArray
    ? body.language.filter((item) => typeof item === 'string' && /^[a-z]{2,3}$/i.test(item)).slice(0, 2)
    : ['hi']

  const payload = {
    audio: body.audio,
    context: body.context ?? { app: { name: 'VaniSetu', type: 'other' } },
  }
  if (language.length > 0) {
    payload.language = language
  }

  try {
    const upstream = await fetchWithTimeout(WISPR_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${wisprKey}`,
      },
      body: JSON.stringify(payload),
    })
    const text = await upstream.text()
    let parsed = {}
    try {
      parsed = text ? JSON.parse(text) : {}
    } catch {
      parsed = {}
    }
    sendJson(res, upstream.status, parsed)
  } catch (error) {
    const status = isAbortError(error) ? 504 : 502
    sendJson(res, status, {
      detail: status === 504 ? 'Wispr Flow upstream timed out.' : 'Could not reach Wispr Flow upstream.',
    })
  }
}

function extractJson(content) {
  const cleaned = String(content).replace(/```json/gi, '').replace(/```/g, '').trim()
  const start = cleaned.indexOf('{')
  const end = cleaned.lastIndexOf('}')
  if (start === -1 || end === -1 || end <= start) throw new Error('Unreadable AI response.')
  return JSON.parse(cleaned.slice(start, end + 1))
}

function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return []
  return rawHistory
    .slice(-6)
    .filter((item) => item && typeof item === 'object')
    .map((item) => {
      const role = item.role === 'local' ? 'Local' : 'Worker'
      const said = typeof item.sourceText === 'string' ? item.sourceText.trim().slice(0, 220) : ''
      const translated = typeof item.translatedText === 'string' ? item.translatedText.trim().slice(0, 220) : ''
      if (!said && !translated) return ''
      return `- ${role}: "${said}" -> "${translated}"`
    })
    .filter(Boolean)
}

function sanitizeEntities(raw) {
  if (!raw || typeof raw !== 'object') return undefined
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined)
  const category = ['work', 'health', 'pay'].includes(raw.category) ? raw.category : undefined
  const topic = typeof raw.topic === 'string' && raw.topic.trim() ? raw.topic.trim().slice(0, 60) : undefined
  const urgency = raw.urgency === 'urgent' ? 'urgent' : undefined
  const out = {
    ...(num(raw.amountInr) ? { amountInr: Math.round(raw.amountInr) } : {}),
    ...(num(raw.overtimeHours) ? { overtimeHours: raw.overtimeHours } : {}),
    ...(num(raw.leaveDays) ? { leaveDays: Math.round(raw.leaveDays) } : {}),
    ...(category ? { category } : {}),
    ...(topic ? { topic } : {}),
    ...(urgency ? { urgency } : {}),
  }
  return Object.keys(out).length ? out : undefined
}

export async function handleTranslateProxy(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: { message: 'Method not allowed.' } })
    return
  }
  if (!enforceRateLimit(req, res)) return

  const cfg = getServerConfig()
  if (!cfg.llmKey) {
    sendJson(res, 503, { error: { message: 'Server LLM key is not configured.' } })
    return
  }

  let body
  try {
    body = await readJsonBody(req, 64 * 1024)
  } catch (error) {
    const status = error?.statusCode === 413 ? 413 : 400
    sendJson(res, status, { error: { message: status === 413 ? 'Request too large.' : 'Invalid JSON payload.' } })
    return
  }

  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1200) : ''
  const sourceName = LANG_NAMES[body.sourceLang]
  const targetName = LANG_NAMES[body.targetLang]
  const hint = typeof body.hint === 'string' ? body.hint.trim().slice(0, 200) : ''
  const historyLines = sanitizeHistory(body.history)
  if (!text || !sourceName || !targetName) {
    sendJson(res, 400, { error: { message: 'Invalid translation request.' } })
    return
  }

  const endpoint = /\/chat\/completions\/?$/.test(cfg.llmBaseUrl)
    ? cfg.llmBaseUrl
    : `${cfg.llmBaseUrl.replace(/\/+$/, '')}/chat/completions`

  try {
    const upstream = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.llmKey}`,
      },
      body: JSON.stringify({
        model: cfg.llmModel,
        temperature: 0.2,
        messages: [
          { role: 'system', content: STYLE_GUIDE },
          {
            role: 'user',
            content: [
              `Speaker language: ${sourceName}`,
              `Listener language: ${targetName}`,
              hint ? `Likely topic: ${hint}` : '',
              historyLines.length ? `Recent conversation:\n${historyLines.join('\n')}` : '',
              `Speaker said: ${text}`,
            ]
              .filter(Boolean)
              .join('\n'),
          },
        ],
      }),
    })

    if (!upstream.ok) {
      let detail = `AI service error ${upstream.status}.`
      try {
        const errBody = await upstream.json()
        if (errBody?.error?.message) detail = errBody.error.message
      } catch {
        // Keep status message.
      }
      sendJson(res, upstream.status, { error: { message: detail } })
      return
    }

    const data = await upstream.json()
    const content = data?.choices?.[0]?.message?.content
    if (!content) {
      sendJson(res, 502, { error: { message: 'The AI returned an empty answer.' } })
      return
    }
    const parsed = extractJson(content)
    if (typeof parsed.translation !== 'string' || !parsed.translation.trim()) {
      sendJson(res, 502, { error: { message: 'The AI did not return a translation.' } })
      return
    }
    const entities = sanitizeEntities(parsed.entities)
    sendJson(res, 200, {
      translation: parsed.translation.trim(),
      phonetic: typeof parsed.phonetic === 'string' ? parsed.phonetic.trim() : '',
      ...(entities ? { entities } : {}),
    })
  } catch (error) {
    const status = isAbortError(error) ? 504 : 502
    sendJson(res, status, {
      error: { message: status === 504 ? 'AI service timed out.' : 'Could not reach the AI service.' },
    })
  }
}

export async function handleWhisperProxy(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: { message: 'Method not allowed.' } })
    return
  }
  if (!enforceRateLimit(req, res)) return

  const cfg = getServerConfig()
  const headerKey = typeof req.headers['x-speech-key'] === 'string' ? req.headers['x-speech-key'].trim() : ''
  const speechKey = cfg.speechKey || headerKey
  if (!speechKey) {
    sendJson(res, 503, { error: { message: 'Server Whisper speech key is not configured.' } })
    return
  }

  let body
  try {
    body = await readJsonBody(req, 6 * 1024 * 1024)
  } catch (error) {
    const status = error?.statusCode === 413 ? 413 : 400
    sendJson(res, status, { error: { message: status === 413 ? 'Audio clip too large.' : 'Invalid JSON payload.' } })
    return
  }

  const audioBase64 = typeof body.audio === 'string' ? body.audio.trim() : ''
  const lang = WHISPER_LANG_MAP[body.lang]
  if (!audioBase64 || !lang) {
    sendJson(res, 400, { error: { message: 'Invalid Whisper request.' } })
    return
  }

  const endpoint = /\/audio\/transcriptions\/?$/.test(cfg.llmBaseUrl)
    ? cfg.llmBaseUrl
    : `${cfg.llmBaseUrl.replace(/\/+$/, '')}/audio/transcriptions`

  try {
    const buffer = Buffer.from(audioBase64, 'base64')
    const form = new FormData()
    form.append('file', new Blob([buffer], { type: 'audio/wav' }), 'speech.wav')
    form.append('model', 'whisper-1')
    form.append('language', lang)
    form.append('response_format', 'json')
    form.append('temperature', '0')

    const upstream = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${speechKey}` },
      body: form,
    })
    if (!upstream.ok) {
      sendJson(res, upstream.status, { error: { message: `Speech API error ${upstream.status}.` } })
      return
    }
    const data = await upstream.json()
    sendJson(res, 200, { text: typeof data?.text === 'string' ? data.text.trim() : '' })
  } catch (error) {
    const status = isAbortError(error) ? 504 : 502
    sendJson(res, status, {
      error: {
        message: status === 504 ? 'Whisper speech service timed out.' : 'Could not reach the Whisper speech service.',
      },
    })
  }
}

export async function handleTtsProxy(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: { message: 'Method not allowed.' } })
    return
  }
  if (!enforceRateLimit(req, res)) return

  const cfg = getServerConfig()
  if (!cfg.sarvamKey && !cfg.ttsKey) {
    sendJson(res, 503, { error: { message: 'Server neural TTS is not configured.' } })
    return
  }

  let body
  try {
    body = await readJsonBody(req, 16 * 1024)
  } catch (error) {
    const status = error?.statusCode === 413 ? 413 : 400
    sendJson(res, status, { error: { message: status === 413 ? 'Text too long.' : 'Invalid JSON payload.' } })
    return
  }

  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 500) : ''
  const sarvamLang = SARVAM_LANG_MAP[body.lang]
  if (!text || !sarvamLang) {
    sendJson(res, 400, { error: { message: 'Invalid TTS request.' } })
    return
  }

  try {
    if (cfg.sarvamKey) {
      const upstream = await fetchWithTimeout(SARVAM_TTS_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'api-subscription-key': cfg.sarvamKey,
        },
        body: JSON.stringify({
          inputs: [text],
          target_language_code: sarvamLang,
          model: 'bulbul:v2',
          speaker: 'anushka',
          pace: 0.94,
          enable_preprocessing: true,
        }),
      })
      if (!upstream.ok) {
        sendJson(res, upstream.status, { error: { message: `Sarvam TTS error ${upstream.status}.` } })
        return
      }
      const data = await upstream.json()
      const audioBase64 = Array.isArray(data?.audios) ? data.audios[0] : ''
      if (!audioBase64) {
        sendJson(res, 502, { error: { message: 'Empty Sarvam TTS response.' } })
        return
      }
      sendJson(res, 200, { audioBase64, mimeType: 'audio/wav', provider: 'sarvam' })
      return
    }

    const endpoint = /\/audio\/speech\/?$/.test(cfg.llmBaseUrl)
      ? cfg.llmBaseUrl
      : `${cfg.llmBaseUrl.replace(/\/+$/, '')}/audio/speech`
    const upstream = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.ttsKey}`,
      },
      body: JSON.stringify({
        model: cfg.ttsModel,
        voice: cfg.ttsVoice,
        input: text,
        response_format: 'mp3',
      }),
    })
    if (!upstream.ok) {
      sendJson(res, upstream.status, { error: { message: `TTS API error ${upstream.status}.` } })
      return
    }
    const audioBase64 = Buffer.from(await upstream.arrayBuffer()).toString('base64')
    sendJson(res, 200, { audioBase64, mimeType: 'audio/mpeg', provider: 'openai' })
  } catch (error) {
    const status = isAbortError(error) ? 504 : 502
    sendJson(res, status, {
      error: {
        message: status === 504 ? 'Neural TTS service timed out.' : 'Could not reach neural TTS service.',
      },
    })
  }
}
