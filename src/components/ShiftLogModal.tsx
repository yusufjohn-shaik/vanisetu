import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  IndianRupee,
  MessageCircle,
  Pencil,
  Save,
  ShieldAlert,
  Square,
  Volume2,
  X,
} from 'lucide-react'
import { LANGUAGES, type LangCode } from '../data/languages'
import { CATEGORY_META, type GuideCategory } from '../data/scenarioTypes'
import { UI_STRINGS } from '../data/uiStrings'
import type { ChatMessage, WageVerificationStatus } from '../lib/chat'
import { hapticTap } from '../lib/haptics'
import {
  createWageVerification,
  buildNativeSpokenSummary,
  buildShiftReceiptText,
  buildWhatsAppShareUrl,
  summarizeShiftLedger,
} from '../lib/ledger'
import { tts } from '../lib/tts'
import { BottomSheet } from './BottomSheet'

interface ShiftLogModalProps {
  open: boolean
  messages: ChatMessage[]
  workerLang: LangCode
  uiLang: LangCode
  onClose: () => void
  onNotify: (message: string, tone: 'success' | 'info' | 'warning') => void
  onWageStatus: (id: string, status: 'confirmed' | 'paid') => void
  onCorrectWage: (id: string, correction: { amountInr?: number; overtimeHours?: number; paymentMethod?: string }) => void
  onSupervisorAcknowledge: (id: string) => void
}

const GROUPS: GuideCategory[] = ['work', 'pay', 'health']

function formatClock(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function ShiftLogModal({
  open,
  messages,
  workerLang,
  uiLang,
  onClose,
  onNotify,
  onWageStatus,
  onCorrectWage,
  onSupervisorAcknowledge,
}: ShiftLogModalProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const [speakingSummary, setSpeakingSummary] = useState(false)
  const [editingWageId, setEditingWageId] = useState<string | null>(null)
  const [wageDraft, setWageDraft] = useState({ amountInr: '', overtimeHours: '', paymentMethod: '' })

  useEffect(() => {
    if (!open) {
      tts.stop()
      setSpeakingSummary(false)
      return
    }
    const timer = window.setTimeout(() => closeRef.current?.focus(), 120)
    return () => window.clearTimeout(timer)
  }, [open])

  const summary = summarizeShiftLedger(messages)
  const ui = UI_STRINGS[uiLang]
  const uncategorized = messages.filter((message) => !message.category)
  const displayAmount = summary.confirmedAmountInr || summary.latestPayInr
  const wageItems = messages.filter(
    (message) => message.wageVerification || message.entities?.amountInr || message.entities?.overtimeHours,
  )

  const wageStatus = (message: ChatMessage): WageVerificationStatus =>
    (message.wageVerification ?? createWageVerification(message.entities))?.status ?? 'discussed'

  const startWageCorrection = (message: ChatMessage) => {
    setEditingWageId(message.id)
    setWageDraft({
      amountInr: message.entities?.amountInr?.toString() ?? '',
      overtimeHours: message.entities?.overtimeHours?.toString() ?? '',
      paymentMethod: message.wageVerification?.paymentMethod ?? message.entities?.paymentMethod ?? '',
    })
  }

  const saveWageCorrection = (message: ChatMessage) => {
    const amount = wageDraft.amountInr.trim() ? Number(wageDraft.amountInr) : undefined
    const overtime = wageDraft.overtimeHours.trim() ? Number(wageDraft.overtimeHours) : undefined
    if (
      (amount !== undefined && (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000)) ||
      (overtime !== undefined && (!Number.isFinite(overtime) || overtime < 0 || overtime > 24)) ||
      (amount === undefined && overtime === undefined)
    ) {
      onNotify('Enter a wage amount or overtime value; use a positive amount and 0–24 hours.', 'warning')
      return
    }
    onCorrectWage(message.id, {
      amountInr: amount,
      overtimeHours: overtime,
      paymentMethod: wageDraft.paymentMethod.trim() || undefined,
    })
    setEditingWageId(null)
    onNotify('Correction saved as discussed. Confirm it separately if both sides agree.', 'success')
  }

  const speakSummary = async () => {
    if (speakingSummary) {
      tts.stop()
      setSpeakingSummary(false)
      return
    }
    const spoken = buildNativeSpokenSummary(messages, workerLang)
    setSpeakingSummary(true)
    const ok = await tts.speak(spoken, workerLang, {
      onStart: () => setSpeakingSummary(true),
      onEnd: () => setSpeakingSummary(false),
    })
    if (!ok) {
      setSpeakingSummary(false)
      onNotify(spoken, 'info')
    }
  }

  const copySummary = async () => {
    const text = buildShiftReceiptText(messages)
    try {
      await navigator.clipboard.writeText(text)
      void hapticTap('light')
      onNotify('Shift log copied to clipboard.', 'success')
    } catch {
      onNotify('Could not access clipboard on this browser. Use Save receipt instead.', 'warning')
    }
  }

  const downloadReceipt = () => {
    const text = buildShiftReceiptText(messages)
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `vanisetu-shift-log-${new Date().toISOString().slice(0, 10)}.txt`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    void hapticTap('light')
    onNotify('Shift log saved.', 'success')
  }

  return (
    <BottomSheet
      open={open}
      panelClassName="shift-log-panel"
      ariaLabelledBy="shift-log-title"
      onClose={onClose}
      header={
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-title-icon">
              <FileText size={20} />
            </span>
            <div>
              <h2 id="shift-log-title">Shift Safety &amp; Pay Log</h2>
              <p>
                {messages.length} {messages.length === 1 ? 'record' : 'records'} · {summary.confirmedCount} confirmed
              </p>
            </div>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn close-btn"
            onClick={onClose}
            aria-label="Close shift log"
          >
            <X size={20} />
          </button>
        </header>
      }
    >
      <div className="shift-log-scroll">
        <div className="shift-log-stats">
          <div className="shift-stat-card">
            <ClipboardCheck size={16} />
            <div>
              <strong>{summary.totalTurns}</strong>
              <span>Translated turns</span>
            </div>
          </div>
          <div className="shift-stat-card is-agreed">
            <CheckCircle2 size={16} />
            <div>
              <strong>{summary.confirmedCount}</strong>
              <span>Marked understood</span>
            </div>
          </div>
          <div className="shift-stat-card is-money">
            <IndianRupee size={16} />
            <div>
              <strong>{displayAmount ? `₹${displayAmount}` : '—'}</strong>
              <span>
                {summary.confirmedAmountInr ? 'Pay agreed' : 'Pay noted'}
                {summary.overtimeHours ? ` · ${summary.overtimeHours}h OT` : ''}
              </span>
            </div>
          </div>
          <div className={`shift-stat-card ${summary.urgentCount ? 'is-urgent' : ''}`}>
            <ShieldAlert size={16} />
            <div>
              <strong>{summary.safetyCount}</strong>
              <span>
                Safety logs{summary.urgentCount ? ` · ${summary.urgentCount} urgent` : ''}
              </span>
            </div>
          </div>
        </div>

        {wageItems.length > 0 && (
          <section className="shift-log-group wage-verification-group" aria-label="Wage verification ledger">
            <h3 className="shift-group-head">
              <span className="shift-group-dot" />
              Wage verification ({wageItems.length})
            </h3>
            <ul className="shift-log-list">
              {wageItems.map((item) => {
                const status = wageStatus(item)
                const verification = item.wageVerification ?? createWageVerification(item.entities)
                const isEditing = editingWageId === item.id
                return (
                  <li key={item.id} className="shift-log-item wage-verification-item">
                    <div className="shift-item-meta">
                      <span>{formatClock(item.createdAt)} · discussed in conversation</span>
                      <span className={`wage-status-pill is-${status}`}>{status}</span>
                    </div>
                    <p className="shift-item-title">
                      {item.entities?.amountInr ? `Daily wage: ₹${item.entities.amountInr}` : 'Daily wage: not detected'}
                      {item.entities?.overtimeHours !== undefined ? ` · Overtime: ${item.entities.overtimeHours}h` : ''}
                    </p>
                    <p className="shift-item-translated">
                      Payment method: {verification?.paymentMethod ?? 'not specified'} · Payment is not verified by conversation text.
                    </p>
                    {verification?.paymentMention && (
                      <p className="wage-payment-mention">
                        Transcript mentions payment as {verification.paymentMention === 'paid-reported' ? 'received' : 'pending'}; this is not proof of payment.
                      </p>
                    )}
                    {verification?.supervisorAcknowledged && (
                      <p className="wage-supervisor-ack">Supervisor acknowledgement recorded on this device; identity is not verified.</p>
                    )}
                    {isEditing ? (
                      <div className="wage-correction-form" role="group" aria-label="Correct wage details">
                        <label>
                          Daily wage (₹)
                          <input
                            aria-label="Correct daily wage"
                            inputMode="numeric"
                            value={wageDraft.amountInr}
                            onChange={(event) => setWageDraft((draft) => ({ ...draft, amountInr: event.target.value }))}
                          />
                        </label>
                        <label>
                          Overtime (hours)
                          <input
                            aria-label="Correct overtime hours"
                            inputMode="decimal"
                            value={wageDraft.overtimeHours}
                            onChange={(event) => setWageDraft((draft) => ({ ...draft, overtimeHours: event.target.value }))}
                          />
                        </label>
                        <label>
                          Payment method
                          <input
                            aria-label="Correct payment method"
                            value={wageDraft.paymentMethod}
                            onChange={(event) => setWageDraft((draft) => ({ ...draft, paymentMethod: event.target.value }))}
                          />
                        </label>
                        <div className="wage-action-row">
                          <button type="button" className="ghost-btn" onClick={() => setEditingWageId(null)}>Cancel</button>
                          <button type="button" className="save-btn" onClick={() => saveWageCorrection(item)}>
                            <Save size={14} /> Save correction
                          </button>
                        </div>
                        <small>Saving resets the record to Discussed; it will not mark it confirmed or paid.</small>
                      </div>
                    ) : (
                      <div className="wage-action-row">
                        <button type="button" className="ghost-btn" onClick={() => startWageCorrection(item)}>
                          <Pencil size={14} /> Correct
                        </button>
                        {status === 'discussed' && (
                          <button type="button" className="save-btn" onClick={() => onWageStatus(item.id, 'confirmed')}>
                            Confirm details
                          </button>
                        )}
                        {status === 'confirmed' && (
                          <button type="button" className="save-btn" onClick={() => onWageStatus(item.id, 'paid')}>
                            Mark paid
                          </button>
                        )}
                        {!verification?.supervisorAcknowledged && (
                          <button type="button" className="ghost-btn" onClick={() => onSupervisorAcknowledge(item.id)}>
                            Supervisor acknowledge
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            <p className="wage-ledger-note">Discussed → Confirmed → Paid are separate. “Paid” is recorded only after an explicit in-app action.</p>
          </section>
        )}

        <button
          type="button"
          className={`shift-speak-btn ${speakingSummary ? 'is-speaking' : ''}`}
          onClick={() => void speakSummary()}
          aria-label="Hear shift summary aloud"
        >
          {speakingSummary ? <Square size={15} fill="currentColor" /> : <Volume2 size={16} />}
          <span>{speakingSummary ? 'Stop summary' : `${ui.hearShiftSummary} · Hear summary (${LANGUAGES[workerLang].native})`}</span>
        </button>

        {GROUPS.map((category) => {
          const items = messages.filter((message) => message.category === category)
          if (!items.length) return null
          const meta = CATEGORY_META[category]
          return (
            <section className="shift-log-group" key={category}>
              <h3 className="shift-group-head" style={{ color: meta.color }}>
                <span className="shift-group-dot" style={{ background: meta.color }} />
                {meta.label} ({items.length})
              </h3>
              <ul className="shift-log-list">
                {items.map((item) => {
                  const src = LANGUAGES[item.sourceLang]
                  const dst = LANGUAGES[item.targetLang]
                  return (
                    <li key={item.id} className="shift-log-item">
                      <div className="shift-item-meta">
                        <span>
                          {src.tag} → {dst.tag} · {formatClock(item.createdAt)}
                        </span>
                        {item.feedback === 'up' && <span className="shift-agreed-pill">Agreed</span>}
                      </div>
                      <p className="shift-item-title">{item.title ?? item.sourceText}</p>
                      <p className="shift-item-translated">{item.translatedText}</p>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}

        {uncategorized.length > 0 && (
          <section className="shift-log-group">
            <h3 className="shift-group-head">
              <span className="shift-group-dot" />
              Conversation ({uncategorized.length})
            </h3>
            <ul className="shift-log-list">
              {uncategorized.map((item) => {
                const src = LANGUAGES[item.sourceLang]
                const dst = LANGUAGES[item.targetLang]
                return (
                  <li key={item.id} className="shift-log-item">
                    <div className="shift-item-meta">
                      <span>
                        {src.tag} → {dst.tag} · {formatClock(item.createdAt)}
                      </span>
                      {item.feedback === 'up' && <span className="shift-agreed-pill">Agreed</span>}
                    </div>
                    <p className="shift-item-title">{item.sourceText}</p>
                    <p className="shift-item-translated">{item.translatedText}</p>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <div className="shift-log-actions">
          <a
            className="save-btn shift-whatsapp-link"
            href={buildWhatsAppShareUrl(messages)}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={16} /> {ui.whatsappShare}
          </a>
          <button type="button" className="ghost-btn" onClick={() => void copySummary()}>
            <Copy size={16} /> Copy
          </button>
          <button type="button" className="ghost-btn" onClick={downloadReceipt}>
            <Download size={16} /> .txt
          </button>
        </div>
      </div>
    </BottomSheet>
  )
}
