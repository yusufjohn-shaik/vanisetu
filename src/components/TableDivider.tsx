import { RotateCw } from 'lucide-react'

interface TableDividerProps {
  flipped: boolean
  onToggle: () => void
}

export function TableDivider({ flipped, onToggle }: TableDividerProps) {
  return (
    <div className={`table-divider ${flipped ? 'is-flipped' : ''}`}>
      <span className="divider-line" aria-hidden="true" />
      <button
        type="button"
        className="table-toggle"
        onClick={onToggle}
        aria-pressed={flipped}
        aria-label="Flip the local area 180 degrees for face-to-face table conversation"
        title="Flip the local side for face-to-face table talk"
      >
        <RotateCw size={15} className={flipped ? 'rotate-icon is-on' : 'rotate-icon'} />
        <span className="table-toggle-text">
          <span className="table-toggle-kicker">TABLE-TOP</span>
          <span className="table-toggle-label">Face-to-face</span>
        </span>
        <span className={`switch-track ${flipped ? 'on' : ''}`} aria-hidden="true">
          <span className="switch-thumb" />
        </span>
      </button>
      <span className="divider-hint" aria-hidden="true">
        {flipped ? 'LOCAL SIDE FLIPPED 180°' : 'FLIP LOCAL SIDE FOR TABLE TALK'}
      </span>
      <span className="divider-line" aria-hidden="true" />
    </div>
  )
}
