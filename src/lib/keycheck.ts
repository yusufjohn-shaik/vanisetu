import type { ApiSettings } from './translate'
import { WISPR_ENDPOINT } from './wispr'

export type KeyKind = 'llm' | 'speech' | 'wispr'

export type KeyCheckState = 'ok' | 'bad' | 'unavailable' | 'not-tested'

export interface KeyCheckResult {
  state: KeyCheckState
  detail: string
}

const REQUEST_TIMEOUT_MS = 12000
const DEFAULT_BASE_URL = 'https://api.openai.com/v1'

/**
 * Strip the resource path some users paste instead of the API root, so the
 * probe can reuse the same address the translator already calls.
 */
function apiRoot(baseUrl: string): string {
  const trimmed = (baseUrl.trim() || DEFAULT_BASE_URL).replace(/\/+$/, '')
  return trimmed.replace(/\/(chat\/completions|audio\/transcriptions)$/i, '')
}

function clean(value: string, limit = 150): string {
  return value.replace(/\s+/g, ' ').trim().slice(0, limit)
}

function providerMessage(body: string): string {
  if (!body) return ''
  try {
    const parsed = JSON.parse(body) as unknown
    const item = (Array.isArray(parsed) ? parsed[0] : parsed) as {
      error?: { message?: unknown }
      message?: unknown
      detail?: unknown
    } | null
    if (!item || typeof item !== 'object') return ''
    const message = item.error?.message ?? item.message ?? item.detail
    return typeof message === 'string' ? clean(message) : ''
  } catch {
    return ''
  }
}

async function probe(url: string, init: RequestInit): Promise<{ response: Response; body: string }> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const response = await fetch(url, { ...init, cache: 'no-store', signal: controller.signal })
    const body = await response.text().catch(() => '')
    return { response, body }
  } finally {
    window.clearTimeout(timer)
  }
}

function networkFailure(error: unknown): KeyCheckResult {
  if (error instanceof DOMException && error.name === 'AbortError') {
    return { state: 'unavailable', detail: 'The provider did not answer in time.' }
  }
  return { state: 'unavailable', detail: 'Could not reach the provider. Check the API address and network.' }
}

function rejected(status: number, message: string): KeyCheckResult {
  return {
    state: 'bad',
    detail: message || `The provider rejected this key (HTTP ${status}).`,
  }
}

/**
 * LLM keys are checked with a one-token completion. A models list is cheaper,
 * but several OpenAI-compatible providers either hide it or answer it without
 * validating the key, which would make a broken key look healthy.
 */
export async function checkLlmKey(settings: ApiSettings): Promise<KeyCheckResult> {
  const key = settings.apiKey.trim()
  if (!key) return { state: 'not-tested', detail: 'No LLM key saved.' }
  const model = settings.model.trim() || 'gpt-4o-mini'
  try {
    const { response, body } = await probe(`${apiRoot(settings.baseUrl)}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
        stream: false,
      }),
    })
    if (response.ok) return { state: 'ok', detail: `${model} accepted the key.` }
    if (response.status === 401 || response.status === 403) {
      return rejected(response.status, providerMessage(body))
    }
    const message = providerMessage(body)
    return {
      state: response.status >= 500 ? 'unavailable' : 'not-tested',
      detail: message
        ? `Provider replied: ${message}`
        : `Provider replied HTTP ${response.status}; the key itself was not rejected.`,
    }
  } catch (error) {
    return networkFailure(error)
  }
}

/**
 * Speech keys live on an OpenAI-compatible host. The models endpoint rejects a
 * bad OpenAI/Groq key without spending audio credits.
 */
export async function checkSpeechKey(settings: ApiSettings): Promise<KeyCheckResult> {
  const key = settings.speechKey.trim()
  if (!key) return { state: 'not-tested', detail: 'No speech key saved.' }
  try {
    const { response, body } = await probe(`${apiRoot(settings.baseUrl)}/models`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${key}` },
    })
    if (response.ok) return { state: 'ok', detail: 'The speech host accepted the key.' }
    if (response.status === 401 || response.status === 403) {
      return rejected(response.status, providerMessage(body))
    }
    if (response.status === 404) {
      return {
        state: 'not-tested',
        detail: 'This API address has no /models endpoint, so the key could not be checked.',
      }
    }
    return {
      state: response.status >= 500 ? 'unavailable' : 'not-tested',
      detail: providerMessage(body) || `The speech host replied HTTP ${response.status}.`,
    }
  } catch (error) {
    return networkFailure(error)
  }
}

/**
 * Wispr has no free account endpoint. An empty POST with the key is enough:
 * a rejected key answers 401, while an accepted key only complains that the
 * audio is missing. No transcription credit is spent.
 */
export async function checkWisprKey(settings: ApiSettings): Promise<KeyCheckResult> {
  const key = settings.wisprKey.trim()
  if (!key) return { state: 'not-tested', detail: 'No Wispr key saved.' }
  try {
    const { response, body } = await probe(WISPR_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: '{}',
    })
    if (response.ok) return { state: 'ok', detail: 'Wispr Flow accepted the key.' }
    if (response.status === 401 || response.status === 403) {
      return rejected(response.status, providerMessage(body))
    }
    // 400/422 mean auth passed and only the empty audio body was rejected.
    if (response.status === 400 || response.status === 422) {
      return { state: 'ok', detail: 'Wispr Flow accepted the key.' }
    }
    if (response.status === 429) {
      return { state: 'unavailable', detail: 'Wispr Flow is rate limiting checks right now.' }
    }
    return {
      state: response.status >= 500 ? 'unavailable' : 'not-tested',
      detail: providerMessage(body) || `Wispr Flow replied HTTP ${response.status}.`,
    }
  } catch (error) {
    return networkFailure(error)
  }
}
