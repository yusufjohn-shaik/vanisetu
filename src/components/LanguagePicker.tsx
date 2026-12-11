import { useEffect, useRef } from 'react'
import { AnimatePresence } from 'motion/react'
import * as m from 'motion/react-m'
import { ChevronDown } from 'lucide-react'
import { LABOUR_LANGS, LOCAL_LANGS, LANGUAGES, SIDE_LABEL, type LangCode, type Side } from '../data/languages'
import { UI_STRINGS } from '../data/uiStrings'
import { EASE_OUT, SPRING_TACTILE } from './MotionProvider'
import { hapticTap } from '../lib/haptics'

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
      <button
        key={code}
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
    )
  }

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
            className={`lang-popover side-${side} align-${align} ${dropDown ? 'drop-down' : ''}`}
            role="listbox"
            aria-label={`${roleLabel} language`}
            initial={{ opacity: 0, y: dropDown ? -6 : 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: dropDown ? -4 : 4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: EASE_OUT }}
          >
            <div className="lang-popover-head">
              {roleLabel} {ui.speakerSpeaksSuffix}
            </div>
            <div className="lang-popover-list">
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
