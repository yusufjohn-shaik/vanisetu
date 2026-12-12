import { useEffect, useRef, type ReactNode } from 'react'
import { AnimatePresence, useDragControls } from 'motion/react'
import * as m from 'motion/react-m'
import { EASE_OUT, SPRING_SHEET } from './MotionProvider'
import { hapticTap } from '../lib/haptics'

interface BottomSheetProps {
  open: boolean
  panelClassName: string
  overlayClassName?: string
  ariaLabelledBy: string
  onClose: () => void
  header: ReactNode
  children: ReactNode
}

/**
 * Shared spring bottom sheet with swipe-down-to-dismiss on the grabber/header,
 * Escape support, and scroll-safe inner content.
 */
export function BottomSheet({
  open,
  panelClassName,
  overlayClassName = '',
  ariaLabelledBy,
  onClose,
  header,
  children,
}: BottomSheetProps) {
  const dragControls = useDragControls()
  const panelRef = useRef<HTMLElement | null>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current
      if (!panel || panel.contains(document.activeElement)) return
      panel.querySelector<HTMLElement>('.close-btn, button, input')?.focus()
    }, 90)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((node) => node.offsetParent !== null)
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(focusTimer)
      window.removeEventListener('keydown', onKey)
      restoreFocusRef.current?.focus?.()
    }
  }, [open])

  return (
    <AnimatePresence>
      {open && (
        <m.div
          className={`overlay sheet-overlay ${overlayClassName}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          onMouseDown={onClose}
        >
          <m.section
            ref={panelRef}
            className={`sheet-panel ${panelClassName}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby={ariaLabelledBy}
            onMouseDown={(event) => event.stopPropagation()}
            initial={{ y: '100%', opacity: 0.92 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: '100%', opacity: 0.92 }}
            transition={SPRING_SHEET}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.45 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 96 || info.velocity.y > 520) {
                void hapticTap('light')
                onClose()
              }
            }}
          >
            <div
              className="sheet-drag-zone"
              onPointerDown={(event) => {
                // Only start sheet drag if user isn't pressing a button inside the header.
                if ((event.target as HTMLElement).closest('button')) return
                dragControls.start(event)
              }}
            >
              <div className="sheet-grabber" aria-hidden="true" />
              {header}
            </div>
            {children}
          </m.section>
        </m.div>
      )}
    </AnimatePresence>
  )
}
