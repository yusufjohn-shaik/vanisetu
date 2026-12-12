import { isDeviceOffline } from './platform'

export interface ServerCapabilities {
  available: boolean
  wispr: boolean
  ai: boolean
  whisper: boolean
  tts: boolean
}

const DEFAULT_CAPS: ServerCapabilities = {
  available: false,
  wispr: false,
  ai: false,
  whisper: false,
  tts: false,
}

/**
 * Probe /api/health when running in a web browser so Vercel / Docker
 * deployments with server-side API keys work without exposing secrets to
 * the browser bundle. Static previews (returning HTML) resolve to available=false.
 */
export async function fetchServerCapabilities(): Promise<ServerCapabilities> {
  if (typeof window === 'undefined' || isDeviceOffline()) return DEFAULT_CAPS
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 1500)
  try {
    const response = await fetch('/api/health', { cache: 'no-store', signal: controller.signal })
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
    }
    return {
      available: Boolean(data.ok ?? true),
      wispr: Boolean(data.wispr),
      ai: Boolean(data.ai),
      whisper: Boolean(data.whisper),
      tts: Boolean(data.tts),
    }
  } catch {
    return DEFAULT_CAPS
  } finally {
    window.clearTimeout(timer)
  }
}
