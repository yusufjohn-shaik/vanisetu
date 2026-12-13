import { isDeviceOffline } from './platform'

export type ProviderHealthState = 'unconfigured' | 'not-tested' | 'working' | 'invalid' | 'unavailable'

export interface ServerCapabilities {
  available: boolean
  wispr: boolean
  ai: boolean
  whisper: boolean
  tts: boolean
  providers: {
    wispr: ProviderHealthState
    ai: ProviderHealthState
    whisper: ProviderHealthState
    tts: ProviderHealthState
  }
}

const DEFAULT_CAPS: ServerCapabilities = {
  available: false,
  wispr: false,
  ai: false,
  whisper: false,
  tts: false,
  providers: {
    wispr: 'unavailable',
    ai: 'unavailable',
    whisper: 'unavailable',
    tts: 'unavailable',
  },
}

/**
 * Probe /api/health when running in a web browser so Vercel / Docker
 * deployments with server-side API keys work without exposing secrets to
 * the browser bundle. Static previews (returning HTML) resolve to available=false.
 */
export async function fetchServerCapabilities(preflight = false): Promise<ServerCapabilities> {
  if (typeof window === 'undefined' || isDeviceOffline()) return DEFAULT_CAPS
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), preflight ? 12000 : 1500)
  try {
    const response = await fetch(`/api/health${preflight ? '?preflight=1' : ''}`, {
      cache: 'no-store',
      signal: controller.signal,
    })
    const contentType = response.headers.get('content-type') ?? ''
    if (!response.ok || !contentType.includes('application/json')) {
      return DEFAULT_CAPS
    }
    const data = (await response.json()) as {
      ok?: boolean
      wispr?: boolean
      ai?: boolean
      whisper?: boolean
      tts?: boolean
      providers?: Partial<ServerCapabilities['providers']>
    }
    const state = (
      provider: keyof ServerCapabilities['providers'],
      configured: boolean,
    ): ProviderHealthState => {
      const reported = data.providers?.[provider]
      if (
        reported === 'unconfigured' ||
        reported === 'not-tested' ||
        reported === 'working' ||
        reported === 'invalid' ||
        reported === 'unavailable'
      ) {
        return reported
      }
      return configured ? 'not-tested' : 'unconfigured'
    }
    const wispr = Boolean(data.wispr)
    const ai = Boolean(data.ai)
    const whisper = Boolean(data.whisper)
    const tts = Boolean(data.tts)
    return {
      available: Boolean(data.ok ?? true),
      wispr,
      ai,
      whisper,
      tts,
      providers: {
        wispr: state('wispr', wispr),
        ai: state('ai', ai),
        whisper: state('whisper', whisper),
        tts: state('tts', tts),
      },
    }
  } catch {
    return DEFAULT_CAPS
  } finally {
    window.clearTimeout(timer)
  }
}
