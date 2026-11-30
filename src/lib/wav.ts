/**
 * Small, dependency-free WAV helpers.
 *
 * Wispr Flow wants mono 16 kHz PCM WAV. Phone microphones usually deliver
 * 44.1/48 kHz, and MediaRecorder may hand us WebM/Opus, so every path ends
 * here: decode if needed, mix to mono, resample, then write a PCM16 header.
 */

type OfflineCtor = new (channels: number, length: number, sampleRate: number) => OfflineAudioContext
type AudioCtor = new (options?: AudioContextOptions) => AudioContext

function audioContextConstructor(): AudioCtor | null {
  if (typeof window === 'undefined') return null
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext ??
    null
  )
}

function offlineContextConstructor(): OfflineCtor | null {
  if (typeof window === 'undefined') return null
  return (
    window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext?: OfflineCtor }).webkitOfflineAudioContext ??
    null
  )
}

function writeAscii(view: DataView, offset: number, value: string): void {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index))
  }
}

/** Encode mono float samples as a 16-bit PCM WAV blob. */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const bytesPerSample = 2
  const dataSize = samples.length * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(view, 8, 'WAVE')
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerSample, true)
  view.setUint16(32, bytesPerSample, true)
  view.setUint16(34, 16, true)
  writeAscii(view, 36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] || 0))
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
    offset += bytesPerSample
  }

  return new Blob([buffer], { type: 'audio/wav' })
}

/** Resample mono float samples to 16 kHz. Uses the browser's own resampler. */
export async function resampleTo16k(samples: Float32Array, inputRate: number): Promise<Float32Array> {
  if (!samples.length) return new Float32Array(0)
  if (Math.abs(inputRate - 16000) < 1) return samples

  const Ctor = offlineContextConstructor()
  if (Ctor) {
    const length = Math.max(1, Math.ceil((samples.length * 16000) / inputRate))
    const context = new Ctor(1, length, 16000)
    const buffer = context.createBuffer(1, samples.length, inputRate)
    buffer.copyToChannel(new Float32Array(samples), 0)
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    source.start(0)
    const rendered = await context.startRendering()
    return rendered.getChannelData(0).slice()
  }

  // Very old WebViews: linear interpolation is not studio quality, but it is
  // predictable and keeps the feature usable.
  const length = Math.max(1, Math.floor((samples.length * 16000) / inputRate))
  const output = new Float32Array(length)
  const ratio = inputRate / 16000
  for (let index = 0; index < length; index += 1) {
    const position = index * ratio
    const left = Math.floor(position)
    const right = Math.min(samples.length - 1, left + 1)
    const fraction = position - left
    output[index] = samples[left] * (1 - fraction) + samples[right] * fraction
  }
  return output
}

/** Decode any browser-supported audio blob, mix to mono and return 16 kHz WAV. */
export async function blobToWav16k(blob: Blob): Promise<Blob> {
  const Ctor = audioContextConstructor()
  if (!Ctor) throw new Error('Audio decoding is not available on this device.')

  const context = new Ctor()
  try {
    // decodeAudioData detaches its input in some engines, so pass a copy.
    const decoded = await context.decodeAudioData(await blob.arrayBuffer())
    const length = decoded.length
    const mono = new Float32Array(length)
    const channels = decoded.numberOfChannels
    for (let channel = 0; channel < channels; channel += 1) {
      const data = decoded.getChannelData(channel)
      for (let index = 0; index < length; index += 1) mono[index] += data[index] / channels
    }
    const resampled = await resampleTo16k(mono, decoded.sampleRate)
    return encodeWav(resampled, 16000)
  } finally {
    try {
      await context.close()
    } catch {
      // Already closed.
    }
  }
}

/** Base64 for a Blob, chunked so large recordings do not overflow the stack. */
export async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary)
}
