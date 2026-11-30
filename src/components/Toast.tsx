import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'

export interface ToastData {
  id: number
  message: string
  tone: 'info' | 'success' | 'error' | 'warning'
}

export function Toast({ toast, onClose }: { toast: ToastData | null; onClose: () => void }) {
  if (!toast) return null
  const Icon = toast.tone === 'success' ? CheckCircle2 : toast.tone === 'error' || toast.tone === 'warning' ? TriangleAlert : Info
  return (
    <div className={`toast toast-${toast.tone}`} role={toast.tone === 'error' ? 'alert' : 'status'}>
      <span className="toast-icon">
        <Icon size={18} />
      </span>
      <p>{toast.message}</p>
      <button type="button" className="toast-close" onClick={onClose} aria-label="Dismiss message">
        <X size={16} />
      </button>
    </div>
  )
}
