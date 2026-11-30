let audioContext: AudioContext | null = null
let analyser: AnalyserNode | null = null
let stream: MediaStream | null = null
let sourceNode: MediaStreamAudioSourceNode | null = null
let frequencyData: Uint8Array<ArrayBuffer> | null = null

type AudioContextConstructor = new (options?: AudioContextOptions) => AudioContext

function getAudioContext(): AudioContext | null {
  if (audioContext && audioContext.state !== 'closed') return audioContext
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  if (!Ctor) return null
  audioContext = new Ctor({ latencyHint: 'interactive' })
  return audioContext
}

export async function startMicrophone(): Promise<AnalyserNode | null> {
  if (!navigator.mediaDevices?.getUserMedia) return null
  stopMicrophone()
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    })
    const context = getAudioContext()
    if (!context) return null
    if (context.state === 'suspended') await context.resume()
    analyser = context.createAnalyser()
    analyser.fftSize = 256
    analyser.smoothingTimeConstant = 0.72
    sourceNode = context.createMediaStreamSource(stream)
    sourceNode.connect(analyser)
    frequencyData = new Uint8Array(analyser.frequencyBinCount)
    return analyser
  } catch {
    stopMicrophone()
    return null
  }
}

export function getMicrophoneStream(): MediaStream | null {
  return stream
}

export function stopMicrophone(): void {
  try {
    sourceNode?.disconnect()
  } catch {
    // Already disconnected.
  }
  sourceNode = null
  analyser = null
  frequencyData = null
  if (stream) {
    stream.getTracks().forEach((track) => track.stop())
    stream = null
  }
}

export function getAnalyser(): AnalyserNode | null {
  return analyser
}

export function readLevels(node: AnalyserNode | null, barCount: number): number[] {
  if (!node) return new Array(barCount).fill(0)
  if (!frequencyData || frequencyData.length !== node.frequencyBinCount) {
    frequencyData = new Uint8Array(node.frequencyBinCount)
  }
  node.getByteFrequencyData(frequencyData)
  const levels: number[] = []
  const usable = Math.floor(frequencyData.length * 0.62)
  const step = Math.max(1, Math.floor(usable / barCount))
  for (let bar = 0; bar < barCount; bar += 1) {
    let sum = 0
    const start = bar * step
    const end = Math.min(usable, start + step)
    for (let index = start; index < end; index += 1) sum += frequencyData[index]
    const average = sum / Math.max(1, end - start)
    levels.push(Math.min(1, average / 150))
  }
  return levels
}

export function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // Vibration is a nice-to-have.
  }
}

let alarmStop: (() => void) | null = null

export function playAlarm(): () => void {
  const context = getAudioContext()
  if (!context) return () => undefined
  if (context.state === 'suspended') void context.resume()
  stopAlarm()

  const gain = context.createGain()
  gain.gain.value = 0.0001
  gain.connect(context.destination)
  const oscillator = context.createOscillator()
  oscillator.type = 'sawtooth'
  oscillator.frequency.value = 660
  oscillator.connect(gain)
  const start = context.currentTime
  oscillator.start(start)

  // Three urgent rising-falling sweeps.
  for (let cycle = 0; cycle < 3; cycle += 1) {
    const base = start + cycle * 0.85
    gain.gain.setValueAtTime(0.0001, base)
    gain.gain.exponentialRampToValueAtTime(0.12, base + 0.05)
    oscillator.frequency.setValueAtTime(620, base)
    oscillator.frequency.linearRampToValueAtTime(980, base + 0.34)
    oscillator.frequency.linearRampToValueAtTime(620, base + 0.68)
    gain.gain.setValueAtTime(0.12, base + 0.62)
    gain.gain.exponentialRampToValueAtTime(0.0001, base + 0.8)
  }

  const stop = () => {
    try {
      gain.gain.cancelScheduledValues(context.currentTime)
      gain.gain.setValueAtTime(0.0001, context.currentTime)
      oscillator.stop(context.currentTime + 0.02)
    } catch {
      // Already stopped.
    }
    alarmStop = null
  }
  alarmStop = stop
  return stop
}

export function stopAlarm(): void {
  alarmStop?.()
}

export function playConfirmTone(): void {
  const context = getAudioContext()
  if (!context) return
  if (context.state === 'suspended') void context.resume()
  const gain = context.createGain()
  gain.gain.value = 0.0001
  gain.connect(context.destination)
  const oscillator = context.createOscillator()
  oscillator.type = 'sine'
  oscillator.frequency.value = 880
  oscillator.connect(gain)
  const now = context.currentTime
  oscillator.start(now)
  gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18)
  oscillator.stop(now + 0.2)
}
