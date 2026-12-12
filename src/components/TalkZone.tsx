import { useState } from 'react'
import { SIDE_LABEL, type LangCode, type Side } from '../data/languages'
import { LanguagePicker } from './LanguagePicker'
import { OrganicWaveform } from './OrganicWaveform'
import { TalkButton } from './TalkButton'

interface TalkZoneProps {
  side: Side
  lang: LangCode
  targetLang: LangCode
  uiLang: LangCode
  listening: boolean
  processing: boolean
  disabled: boolean
  demoActive: boolean
  interim: string
  micError?: string
  wisprReady?: boolean
  /** When the whole zone is rotated 180° (table mode), invert popover direction
   *  so it opens toward the centre of the screen instead of off the top edge. */
  flipped?: boolean
  onLangChange: (lang: LangCode) => void
  onStart: () => void
  onStop: () => void
}

/**
 * Compact capsule zone rendered at top (rotated 180 deg) and bottom when
 * Face-to-Face table mode is active.
 */
export function TalkZone({
  side,
  lang,
  targetLang,
  uiLang,
  listening,
  processing,
  disabled,
  demoActive,
  interim,
  wisprReady = false,
  flipped = false,
  onLangChange,
  onStart,
  onStop,
}: TalkZoneProps) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const accent = side === 'labour' ? '#F59E0B' : '#14B8A6'

  return (
    <section
      id={side === 'labour' && flipped ? 'talk-dock' : undefined}
      className={`talk-zone is-standalone zone-${side} ${listening ? 'is-listening' : ''} ${
        demoActive ? 'is-demo' : ''
      } ${disabled ? 'is-disabled' : ''}`}
      aria-label={`${SIDE_LABEL[side]} area`}
    >
      <div className="dock-live-strip">
        <LanguagePicker
          side={side}
          selectedLang={lang}
          excludeLang={targetLang}
          uiLang={uiLang}
          open={pickerOpen && !listening}
          disabled={disabled || listening}
          align="left"
          dropDown={side === 'local' && !flipped}
          layoutScope={`table-${side}`}
          onToggleOpen={() => setPickerOpen((cur) => !cur)}
          onClose={() => setPickerOpen(false)}
          onChange={onLangChange}
        />
        <span className="dock-live-text">
          {listening
            ? interim
              ? `“${interim}”`
              : wisprReady
                ? 'Listening via Wispr Flow…'
                : 'Listening…'
            : processing
              ? wisprReady
                ? 'Wispr Flow translating…'
                : 'Translating…'
              : demoActive
                ? 'Playing sample…'
                : ''}
        </span>
      </div>

      <div className="zone-standalone-row">
        <TalkButton
          side={side}
          lang={lang}
          targetLang={targetLang}
          listening={listening}
          processing={processing}
          disabled={disabled}
          demoActive={demoActive}
          onStart={onStart}
          onStop={onStop}
        />
        <div className="zone-standalone-wave">
          <OrganicWaveform active={listening || demoActive} demo={demoActive} color={accent} />
        </div>
      </div>
    </section>
  )
}
