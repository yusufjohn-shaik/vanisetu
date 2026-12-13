import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { ChevronDown, Volume2 } from 'lucide-react'
import { LABOUR_LANGS, LOCAL_LANGS, LANGUAGES, SIDE_LABEL, type LangCode, type Side } from '../data/languages'
import { UI_STRINGS } from '../data/uiStrings'
import { EASE_OUT, SPRING_TACTILE } from './MotionProvider'
import { hapticTap } from '../lib/haptics'
import { tts } from '../lib/tts'

interface LanguagePickerProps {
  side: Side
  selectedLang: LangCode
  /** Language used by the opposite speaker; blocked so both sides cannot pick the same one. */
  excludeLang?: LangCode
  uiLang: LangCode
  open: boolean
  disabled: boolean
  align?: 'left' | 'right'
  dropDown?: boolean
  layoutScope: string
  onToggleOpen: () => void
  onClose: () => void
  onChange: (lang: LangCode) => void
}

export function LanguagePicker({
  side,
  selectedLang,
  excludeLang,
  uiLang,
  open,
  disabled,
  align = 'left',
  dropDown = false,
  layoutScope,
  onToggleOpen,
  onClose,
  onChange,
}: LanguagePickerProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const [effectiveDropDown, setEffectiveDropDown] = useState(dropDown)
  const [listMaxHeight, setListMaxHeight] = useState<number | null>(null)
  const primaryLangs = side === 'labour' ? LABOUR_LANGS : LOCAL_LANGS
  const secondaryLangs = side === 'labour' ? LOCAL_LANGS : LABOUR_LANGS
  const current = LANGUAGES[selectedLang]
  const roleLabel = SIDE_LABEL[side]
  const ui = UI_STRINGS[uiLang]

  const renderOption = (code: LangCode) => {
    const item = LANGUAGES[code]
    const selected = code === selectedLang
    const blocked = Boolean(excludeLang && code === excludeLang && !selected)
    return (
      <div
        key={code}
        className={`lang-row ${selected ? 'is-selected' : ''} ${blocked ? 'is-blocked' : ''}`}
      >
        <button
          type="button"
          role="option"
          aria-selected={selected}
          aria-disabled={blocked || undefined}
          disabled={blocked}
          className={`lang-pill ${selected ? 'is-selected' : ''} ${blocked ? 'is-blocked' : ''}`}
          title={blocked ? 'Already the other speaker’s language' : undefined}
          aria-label={`${item.name}, ${item.native}${selected ? ', selected' : ''}${blocked ? ', unavailable: other speaker' : ''}`}
          onClick={() => {
            if (blocked) return
            void hapticTap('light')
            onChange(code)
            onClose()
          }}
        >
          {selected && (
            <m.span
              layoutId={`lang-pill-${side}-${layoutScope}`}
              className="lang-pill-bg"
              transition={SPRING_TACTILE}
              aria-hidden="true"
            />
          )}
          <span className="lang-pill-content">
            <span className="lang-native">{item.native}</span>
            <span className="lang-english">{item.name}</span>
          </span>
        </button>
        {/* No reading needed: the row's own language name is spoken in that
            language, so a non-reader can identify a script before picking it.
            Sits outside the pill so it never selects or closes the list. */}
        <button
          type="button"
          className="lang-pill-speak"
          aria-label={`Hear ${item.name}`}
          title={`Listen: ${item.native}`}
          onClick={() => {
            void hapticTap('light')
            void tts.speak(item.native, code)
          }}
        >
          <Volume2 size={14} strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>
    )
  }

  useLayoutEffect(() => {
    if (!open) {
      setEffectiveDropDown(dropDown)
      setListMaxHeight(null)
      return
    }
    const trigger = triggerRef.current
    if (!trigger) return
    const rect = trigger.getBoundingClientRect()
    const spaceAbove = Math.max(0, rect.top - 12)
    const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 12)
    const isRotated = Boolean(trigger.closest('.local-flip-wrap.is-flipped'))
    // In a 180deg-rotated wrapper, CSS top/bottom invert physically on screen.
    const opensPhysicallyDown = isRotated ? !dropDown : dropDown
    let nextDropDown = dropDown
    let available = opensPhysicallyDown ? spaceBelow : spaceAbove
    if (available < 200) {
      const altSpace = opensPhysicallyDown ? spaceAbove : spaceBelow
      if (altSpace > available) {
        nextDropDown = !dropDown
        available = altSpace
      }
    }
    setEffectiveDropDown(nextDropDown)
    setListMaxHeight(Math.max(150, Math.min(340, Math.floor(available - 56))))
  }, [open, dropDown])

  const wasOpenRef = useRef(false)
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true
      return
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false
      // Silence any language audition the user left playing.
      tts.stop()
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        onClose()
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  return (
    <div ref={wrapRef} className={`lang-chip-wrap is-${side}`}>
      <button
        ref={triggerRef}
        type="button"
        className="lang-trigger"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${roleLabel} language: ${current.native} (${current.name}). Tap to change.`}
        onClick={() => {
          void hapticTap('light')
          onToggleOpen()
        }}
      >
        <span className={`lang-dot is-${side}`} aria-hidden="true">
          {side === 'labour' ? '1' : '2'}
        </span>
        <span className="lang-trigger-role">{roleLabel}</span>
        <span className="lang-trigger-native">{current.native}</span>
        <ChevronDown size={14} strokeWidth={2.2} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <m.div
            className={`lang-popover side-${side} align-${align} ${effectiveDropDown ? 'drop-down' : ''}`}
            role="listbox"
            aria-label={`${roleLabel} language`}
            initial={{ opacity: 0, y: effectiveDropDown ? -6 : 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: effectiveDropDown ? -4 : 4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: EASE_OUT }}
          >
            <div className="lang-popover-head">
              {roleLabel} {ui.speakerSpeaksSuffix}
            </div>
            <div
              className="lang-popover-list"
              style={listMaxHeight ? { maxHeight: `${listMaxHeight}px` } : undefined}
            >
              {primaryLangs.map(renderOption)}
              <div className="lang-popover-subhead">{ui.otherLanguagesLabel}</div>
              {secondaryLangs.map(renderOption)}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
