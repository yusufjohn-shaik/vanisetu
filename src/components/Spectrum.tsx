import { useEffect, useRef } from 'react'
import { getAnalyser, readLevels } from '../lib/audio'

interface SpectrumProps {
  active: boolean
  demo?: boolean
  color: string
  bars?: number
  label?: string
}

export function Spectrum({ active, demo = false, color, bars = 22, label }: SpectrumProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const frameRef = useRef<number>(0)
  const sizeRef = useRef({ width: 0, height: 0 })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      sizeRef.current = { width: rect.width, height: rect.height }
      canvas.width = Math.max(1, Math.floor(rect.width * dpr))
      canvas.height = Math.max(1, Math.floor(rect.height * dpr))
      context.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    let time = 0
    const draw = () => {
      frameRef.current = requestAnimationFrame(draw)
      const { width, height } = sizeRef.current
      if (!width || !height) return
      context.clearRect(0, 0, width, height)
      time += 0.035

      const live = active && !demo ? readLevels(getAnalyser(), bars) : []
      const hasSignal = live.some((value) => value > 0.02)
      const barWidth = Math.max(2, (width - (bars - 1) * 2.4) / bars)
      const radius = Math.min(barWidth / 2, 2.4)

      for (let index = 0; index < bars; index += 1) {
        let level: number
        if (active && demo) {
          const wave = Math.sin(time * 2.6 + index * 0.7) * 0.5 + 0.5
          const wave2 = Math.sin(time * 4.2 - index * 0.32) * 0.5 + 0.5
          level = 0.16 + wave * 0.56 * (1 - index / (bars * 2.8)) + wave2 * 0.2
          if (index % 7 === 0) level += 0.18
        } else if (active && hasSignal) {
          level = Math.max(0.08, live[index] ?? 0)
        } else if (active) {
          // Microphone blocked or analyser unavailable: keep a lively synthetic
          // trace so the speaker still sees that the app is listening.
          const wave = Math.sin(time * 3.1 + index * 0.62) * 0.5 + 0.5
          const wave2 = Math.sin(time * 1.7 - index * 0.4) * 0.5 + 0.5
          level = 0.12 + wave * 0.4 * (1 - index / (bars * 3.4)) + wave2 * 0.16
        } else {
          level = 0.06 + (Math.sin(time * 0.8 + index * 0.8) * 0.5 + 0.5) * 0.035
        }
        const barHeight = Math.max(2.5, Math.min(height, level * height))
        const x = index * (barWidth + 2.4)
        const y = (height - barHeight) / 2
        context.fillStyle = active ? color : 'rgba(148,163,184,.26)'
        context.globalAlpha = active ? 0.55 + level * 0.45 : 1
        context.beginPath()
        context.roundRect(x, y, barWidth, barHeight, radius)
        context.fill()
      }
      context.globalAlpha = 1
    }
    draw()

    return () => {
      cancelAnimationFrame(frameRef.current)
      observer.disconnect()
    }
  }, [active, demo, color, bars])

  return (
    <div className={`spectrum-wrap ${active ? 'is-live' : ''}`} aria-hidden="true">
      <canvas ref={canvasRef} className="spectrum-canvas" />
      <span className="spectrum-label">{active ? (demo ? 'DEMO VOICE' : 'LIVE VOICE') : label ?? 'VOICE'}</span>
    </div>
  )
}
