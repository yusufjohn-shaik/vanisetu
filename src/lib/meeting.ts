import type { ChatMessage } from './chat'

export interface MeetingTurn {
  speaker: string
  text: string
  createdAt?: number
}

export interface MeetingTask {
  id: string
  title: string
  sourceText: string
  owner: string
  deadline?: string
  deadlineLabel?: string
  urgency: 'urgent' | 'normal'
  status: 'open' | 'done'
}

export interface MeetingDecision {
  id: string
  text: string
  topicKey: string
  value: string
}

export interface MeetingConflict {
  id: string
  previousText: string
  currentText: string
}

export interface MeetingRecord {
  id: string
  createdAt: number
  transcript: MeetingTurn[]
  tasks: MeetingTask[]
  decisions: MeetingDecision[]
  conflicts: MeetingConflict[]
  scripted?: boolean
}

export interface MeetingMemory {
  meetings: MeetingRecord[]
}

const STORAGE_KEY = 'vanisetu.meeting-memory.v1'
const AGREEMENT =
  /\b(agree(?:d)?|decid(?:e|ed)|confirm(?:ed)?|will be|settled|approved)\b|मंजूर|तय|सहमति|ठीक\s*है|ஒப்புக்கொண்ட|నిర్ణయించ|ಒಪ್ಪಿಗೆ|मान्य/iu
const ACTION =
  /\b(need to|must|should|will|please|finish|send|bring|repair|fix|check|call|submit|arrange|complete|pay|deliver|share|follow up|inspect|replace|confirm)\b|करना|करेंगे|भेज|लाना|देखना|ठीक करना|बनाना|जाना|कर दीजिए|பார்க்க|செய்ய|அனுப்பு|చేయాలి|పంపాలి|ಮಾಡಬೇಕು|കൊടുക്കണം|पाठवा|करा|આપો/iu
const URGENT = /\b(urgent|urgently|asap|immediately|emergency|critical)\b|तुरंत|अभी|तत्काल|அவசரம்|వెంటనే|ತಕ್ಷಣ|അടിയന്തിര/iu
const DUE_WORDS: Array<[RegExp, (now: Date) => Date, string]> = [
  [/\b(today|tonight)\b|आज|आज ही|आज रात/iu, (now) => now, 'Today'],
  [/\b(tomorrow)\b|कल/iu, (now) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1), 'Tomorrow'],
]

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'he', 'i', 'in', 'is', 'it',
  'me', 'my', 'of', 'on', 'or', 'our', 'please', 'she', 'that', 'the', 'their', 'them', 'they',
  'this', 'to', 'we', 'will', 'with', 'you', 'your', 'agreed', 'agree', 'decided', 'decision',
  'confirmed', 'confirm', 'today', 'tomorrow', 'urgent', 'urgently', 'asap', 'shift',
])

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export const ONE_MINUTE_MEETING: MeetingTurn[] = [
  { speaker: 'Worker', text: 'Agreed, today’s shift wage is ₹750.' },
  { speaker: 'Supervisor', text: 'I will send the wage by tomorrow.' },
  { speaker: 'Worker', text: 'Please check the loose scaffold today; it is urgent.' },
  { speaker: 'Supervisor', text: 'I will arrange the repair before the next shift.' },
]

export const FOLLOW_UP_MEETING: MeetingTurn[] = [
  { speaker: 'Supervisor', text: 'We agreed the shift wage is ₹850 from today.' },
  { speaker: 'Worker', text: 'Please confirm the new wage before tomorrow.' },
]

export function meetingTurnsFromMessages(messages: ChatMessage[]): MeetingTurn[] {
  return messages.map((message) => ({
    speaker: message.side === 'labour' ? 'Worker' : 'Supervisor',
    text: message.sourceText,
    createdAt: message.createdAt,
  }))
}

function dateForText(text: string, now: Date): { date?: string; label?: string } {
  for (const [pattern, dateFactory, label] of DUE_WORDS) {
    if (pattern.test(text)) {
      return { date: dateFactory(now).toISOString().slice(0, 10), label }
    }
  }
  const explicit = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/)
  if (explicit) {
    const date = new Date(Number(explicit[1]), Number(explicit[2]) - 1, Number(explicit[3]))
    if (!Number.isNaN(date.getTime())) return { date: date.toISOString().slice(0, 10), label: date.toLocaleDateString() }
  }
  return {}
}

function decisionDetails(text: string): { topicKey: string; value: string } {
  const value = (text.match(/(?:₹|rs\.?\s*)\s?\d[\d,]*|\b\d+(?:\.\d+)?\s*(?:hours?|hrs?|days?|weeks?|months?)?\b/iu) ?? [])[0]
    ?.replace(/\s+/g, '')
    .toLowerCase() ?? ''
  const topicKey = text
    .toLowerCase()
    .replace(/(?:₹|rs\.?\s*)\s?\d[\d,]*|\b\d+(?:\.\d+)?\s*(?:hours?|hrs?|days?|weeks?|months?)?\b/giu, ' ')
    .replace(/[^\p{L}\p{M}]+/gu, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word))
    .sort()
    .join(' ')
  return { topicKey, value }
}

export function extractMeetingRecord(
  turns: MeetingTurn[],
  options: { createdAt?: number; scripted?: boolean } = {},
): MeetingRecord {
  const createdAt = options.createdAt ?? Date.now()
  const id = uid()
  const tasks: MeetingTask[] = []
  const decisions: MeetingDecision[] = []

  turns.forEach((turn, index) => {
    const text = turn.text.trim()
    if (!text) return
    if (AGREEMENT.test(text)) {
      const { topicKey, value } = decisionDetails(text)
      if (topicKey && value) decisions.push({ id: `${id}-decision-${index}`, text, topicKey, value })
    }
    if (ACTION.test(text)) {
      const due = dateForText(text, new Date(createdAt))
      const owner = text.match(/\bowner\s*:\s*([^,;.]+)/iu)?.[1]?.trim() || turn.speaker
      tasks.push({
        id: `${id}-task-${index}`,
        title: text.replace(/^(?:please|we need to|i will|we will)\s+/iu, '').replace(/[.!?]+$/, ''),
        sourceText: text,
        owner,
        ...(due.date ? { deadline: due.date, deadlineLabel: due.label } : {}),
        urgency: URGENT.test(text) ? 'urgent' : 'normal',
        status: 'open',
      })
    }
  })

  return {
    id,
    createdAt,
    transcript: turns.map((turn) => ({ ...turn })),
    tasks,
    decisions,
    conflicts: [],
    ...(options.scripted ? { scripted: true } : {}),
  }
}

function tokens(value: string): Set<string> {
  return new Set(value.split(/\s+/).filter(Boolean))
}

function overlaps(left: string, right: string): boolean {
  const a = tokens(left)
  const b = tokens(right)
  const common = [...a].filter((word) => b.has(word)).length
  return common > 0 && common / Math.max(a.size, b.size) >= 0.6
}

export function addMeetingToMemory(memory: MeetingMemory, draft: MeetingRecord): MeetingMemory {
  const conflicts = draft.decisions.flatMap((decision) =>
    memory.meetings.flatMap((meeting) =>
      meeting.decisions
        .filter((prior) => prior.value !== decision.value && overlaps(prior.topicKey, decision.topicKey))
        .map((prior) => ({ id: `${prior.id}:${decision.id}`, previousText: prior.text, currentText: decision.text })),
    ),
  )
  const record = { ...draft, conflicts }
  return { meetings: [...memory.meetings, record].slice(-100) }
}

export function updateMeetingTask(
  memory: MeetingMemory,
  taskId: string,
  status: MeetingTask['status'],
): MeetingMemory {
  return {
    meetings: memory.meetings.map((meeting) => ({
      ...meeting,
      tasks: meeting.tasks.map((task) => (task.id === taskId ? { ...task, status } : task)),
    })),
  }
}

export function buildWeeklyDigest(memory: MeetingMemory, now = Date.now()): string {
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000
  const tasks = memory.meetings
    .filter((meeting) => meeting.createdAt >= weekAgo && meeting.createdAt <= now)
    .flatMap((meeting) => meeting.tasks)
  if (!tasks.length) return 'No meeting action items in the past 7 days.'
  const byOwner = new Map<string, MeetingTask[]>()
  for (const task of tasks) byOwner.set(task.owner, [...(byOwner.get(task.owner) ?? []), task])
  return [...byOwner.entries()]
    .map(([owner, ownerTasks]) => `${owner} (${ownerTasks.filter((task) => task.status === 'open').length} open)\n${ownerTasks.map((task) => `- [${task.status}] ${task.title}${task.deadlineLabel ? ` · ${task.deadlineLabel}` : ''}${task.urgency === 'urgent' ? ' · URGENT' : ''}`).join('\n')}`)
    .join('\n\n')
}

export function loadMeetingMemory(): MeetingMemory {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    if (
      value &&
      typeof value === 'object' &&
      Array.isArray((value as MeetingMemory).meetings)
    ) {
      return value as MeetingMemory
    }
  } catch {
    // Keep meeting capture usable when browser storage is unavailable or malformed.
  }
  return { meetings: [] }
}

export function saveMeetingMemory(memory: MeetingMemory): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(memory))
  } catch {
    // In-memory session remains available when persistent storage is blocked.
  }
}
