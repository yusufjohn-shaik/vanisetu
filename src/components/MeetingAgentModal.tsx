import { useEffect, useRef, useState } from 'react'
import { CalendarClock, Check, ClipboardList, Download, FileText, History, TriangleAlert, X } from 'lucide-react'
import type { ChatMessage } from '../lib/chat'
import {
  addMeetingToMemory,
  buildWeeklyDigest,
  extractMeetingRecord,
  FOLLOW_UP_MEETING,
  loadMeetingMemory,
  meetingTurnsFromMessages,
  ONE_MINUTE_MEETING,
  saveMeetingMemory,
  updateMeetingTask,
  type MeetingMemory,
  type MeetingRecord,
} from '../lib/meeting'
import { BottomSheet } from './BottomSheet'

interface MeetingAgentModalProps {
  open: boolean
  messages: ChatMessage[]
  onClose: () => void
  onNotify: (message: string, tone: 'success' | 'info' | 'warning') => void
}

function downloadTracker(memory: MeetingMemory) {
  const blob = new Blob([JSON.stringify(memory, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `vanisetu-meeting-tasks-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export function MeetingAgentModal({ open, messages, onClose, onNotify }: MeetingAgentModalProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const [memory, setMemory] = useState<MeetingMemory>(loadMeetingMemory)
  const [draft, setDraft] = useState<MeetingRecord | null>(null)
  const [confirmExport, setConfirmExport] = useState(false)

  useEffect(() => {
    if (!open) return
    setMemory(loadMeetingMemory())
    setDraft(null)
    setConfirmExport(false)
    const timer = window.setTimeout(() => closeRef.current?.focus(), 100)
    return () => window.clearTimeout(timer)
  }, [open])

  const createDraft = (transcript: typeof ONE_MINUTE_MEETING, scripted = false) => {
    setDraft(extractMeetingRecord(transcript, { scripted }))
    setConfirmExport(false)
  }

  const saveDraft = () => {
    if (!draft) return
    const next = addMeetingToMemory(memory, draft)
    setMemory(next)
    saveMeetingMemory(next)
    setDraft(null)
    onNotify(
      next.meetings.at(-1)?.conflicts.length
        ? 'Saved to your in-app tracker. Conflicting prior decisions are highlighted.'
        : 'Meeting actions saved to your in-app tracker on this device.',
      next.meetings.at(-1)?.conflicts.length ? 'warning' : 'success',
    )
  }

  const setTaskStatus = (taskId: string, status: 'open' | 'done') => {
    const next = updateMeetingTask(memory, taskId, status)
    setMemory(next)
    saveMeetingMemory(next)
  }

  const meetings = [...memory.meetings].reverse()
  const tasks = meetings.flatMap((meeting) => meeting.tasks.map((task) => ({ meeting, task })))
  const conflicts = meetings.flatMap((meeting) => meeting.conflicts.map((conflict) => ({ meeting, conflict })))
  const emptyTranscript = messages.length === 0

  return (
    <BottomSheet
      open={open}
      panelClassName="meeting-agent-panel"
      ariaLabelledBy="meeting-agent-title"
      onClose={onClose}
      header={
        <header className="sheet-head">
          <div className="sheet-title-wrap">
            <span className="sheet-title-icon meeting-agent-icon"><ClipboardList size={20} /></span>
            <div>
              <h2 id="meeting-agent-title">Meeting → action tracker</h2>
              <p>Talk in Worker / Local mode, review the draft, then save it on this device.</p>
            </div>
          </div>
          <button ref={closeRef} type="button" className="icon-btn close-btn" onClick={onClose} aria-label="Close meeting agent">
            <X size={20} />
          </button>
        </header>
      }
    >
      <div className="meeting-agent-scroll">
        <section className="meeting-capture-card" aria-label="Meeting capture">
          <div>
            <strong>Capture a real conversation</strong>
            <p>Use the existing Worker and Local talk buttons for each speaker. Turn-taking transcripts stay on this device until you choose an export.</p>
          </div>
          <button
            type="button"
            className="meeting-action-button"
            disabled={emptyTranscript}
            onClick={() => createDraft(meetingTurnsFromMessages(messages))}
          >
            <ClipboardList size={16} /> Extract from {messages.length} conversation turns
          </button>
          {emptyTranscript && <small>Capture at least one turn first, or try the clearly labeled scripted demo below.</small>}
          <div className="meeting-demo-actions">
            <button type="button" className="meeting-secondary-button" onClick={() => createDraft(ONE_MINUTE_MEETING, true)}>
              Run 1-minute scripted demo
            </button>
            <button type="button" className="meeting-secondary-button" onClick={() => createDraft(FOLLOW_UP_MEETING, true)}>
              Try scripted wage-change follow-up
            </button>
          </div>
          <small className="meeting-script-note">Scripted examples are labeled and are not live speech or provider results.</small>
        </section>

        {draft && (
          <section className="meeting-draft-card" data-testid="meeting-draft">
            <div className="meeting-section-heading">
              <h3>Review extraction</h3>
              <span className={draft.scripted ? 'meeting-source-pill is-scripted' : 'meeting-source-pill'}>
                {draft.scripted ? 'Scripted sample' : 'Captured conversation'}
              </span>
            </div>
            <p className="meeting-transcript-count">{draft.transcript.length} speaker turns · confirm details before saving</p>
            <h4>Decisions</h4>
            {draft.decisions.length ? (
              <ul className="meeting-item-list">
                {draft.decisions.map((decision) => (
                  <li key={decision.id}>
                    <strong>{decision.text}</strong>
                    <small>Detected value: {decision.value}</small>
                  </li>
                ))}
              </ul>
            ) : <p className="meeting-empty-note">No clear decisions detected. Keep the transcript and record actions below.</p>}
            <h4>Proposed action items</h4>
            {draft.tasks.length ? (
              <ul className="meeting-item-list">
                {draft.tasks.map((task) => (
                  <li key={task.id}>
                    <strong>{task.title}</strong>
                    <small>Owner: {task.owner} · Deadline: {task.deadlineLabel ?? 'Not stated'} · Urgency: {task.urgency}</small>
                  </li>
                ))}
              </ul>
            ) : <p className="meeting-empty-note">No action items detected. Nothing will be invented or saved as a task.</p>}
            <details className="meeting-transcript">
              <summary>Review source turns</summary>
              {draft.transcript.map((turn, index) => <p key={`${index}-${turn.speaker}`}><b>{turn.speaker}:</b> {turn.text}</p>)}
            </details>
            <button type="button" className="meeting-action-button" onClick={saveDraft} disabled={!draft.tasks.length && !draft.decisions.length}>
              <Check size={16} /> Save reviewed items to in-app tracker
            </button>
          </section>
        )}

        {conflicts.length > 0 && (
          <section className="meeting-memory-card" aria-label="Decision conflicts">
            <h3><TriangleAlert size={16} /> Cross-meeting conflicts</h3>
            {conflicts.map(({ meeting, conflict }) => (
              <div className="meeting-conflict" key={conflict.id}>
                <small>Earlier ({new Date(meeting.createdAt).toLocaleDateString()}): {conflict.previousText}</small>
                <strong>New decision: {conflict.currentText}</strong>
              </div>
            ))}
          </section>
        )}

        <section className="meeting-memory-card" aria-label="Weekly task tracker">
          <div className="meeting-section-heading">
            <h3><History size={16} /> In-app tracker · {tasks.length} tasks</h3>
            <button type="button" className="meeting-export-button" onClick={() => setConfirmExport(true)} disabled={!memory.meetings.length}>
              <Download size={14} /> Export
            </button>
          </div>
          {tasks.length ? (
            <ul className="meeting-tracker-list">
              {tasks.map(({ meeting, task }) => (
                <li key={task.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={task.status === 'done'}
                      onChange={(event) => setTaskStatus(task.id, event.target.checked ? 'done' : 'open')}
                    />
                    <span className={task.status === 'done' ? 'is-done' : ''}>
                      <strong>{task.title}</strong>
                      <small>{task.owner} · {task.deadlineLabel ?? 'No deadline'} · {task.urgency} · {new Date(meeting.createdAt).toLocaleDateString()}</small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : <p className="meeting-empty-note">Saved meetings and prior decisions will appear here. No external tracker is connected.</p>}
          <h4><CalendarClock size={15} /> Weekly digest by person</h4>
          <pre className="meeting-digest">{buildWeeklyDigest(memory)}</pre>
        </section>

        {confirmExport && (
          <div className="meeting-confirm-box" role="alertdialog" aria-label="Confirm tracker export">
            <strong>Export this in-app tracker?</strong>
            <p>A JSON file containing meeting transcripts, decisions, owners, and tasks will be downloaded. Nothing is posted to an external service.</p>
            <div>
              <button type="button" className="meeting-secondary-button" onClick={() => setConfirmExport(false)}>Cancel</button>
              <button
                type="button"
                className="meeting-action-button"
                onClick={() => {
                  downloadTracker(memory)
                  setConfirmExport(false)
                  onNotify('Tracker export downloaded after confirmation.', 'success')
                }}
              >
                <FileText size={15} /> Confirm export
              </button>
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  )
}
