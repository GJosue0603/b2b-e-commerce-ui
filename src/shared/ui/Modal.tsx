import {
  useEffect,
  useContext,
  useId,
  useRef,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { ToastContext } from './toast-context'

export type ModalSize = 'sm' | 'md' | 'lg'

export interface ModalProps {
  children: ReactNode
  className?: string
  closeLabel?: string
  closeOnBackdrop?: boolean
  description?: string
  dismissible?: boolean
  footer?: ReactNode
  onClose: () => void
  open: boolean
  size?: ModalSize
  title: string
}

export function Modal({
  children,
  className,
  closeLabel = 'Cerrar diálogo',
  closeOnBackdrop = true,
  description,
  dismissible = true,
  footer,
  onClose,
  open,
  size = 'md',
  title,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const registerModal = useContext(ToastContext)?.registerModal
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current

    if (!dialog) return

    if (open) {
      if (!dialog.open) dialog.showModal()
      const previousBodyOverflow = document.body.style.overflow
      const previousDocumentOverflow = document.documentElement.style.overflow
      document.body.style.overflow = 'hidden'
      document.documentElement.style.overflow = 'hidden'
      const unregisterModal = registerModal?.(dialog)
      return () => {
        document.body.style.overflow = previousBodyOverflow
        document.documentElement.style.overflow = previousDocumentOverflow
        unregisterModal?.()
      }
    }
    if (dialog.open) dialog.close()
  }, [open, registerModal])

  const handleBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (dismissible && closeOnBackdrop && event.target === event.currentTarget) onClose()
  }

  return (
    <dialog
      aria-describedby={description ? descriptionId : undefined}
      aria-labelledby={titleId}
      className={`ui-modal ui-modal--${size}${className ? ` ${className}` : ''}`}
      onCancel={(event) => {
        event.preventDefault()
        if (dismissible) onClose()
      }}
      onClick={handleBackdropClick}
      ref={dialogRef}
    >
      <div className="ui-modal__panel">
        <header className="ui-modal__header">
          <div>
            <h2 className="ui-modal__title" id={titleId}>
              {title}
            </h2>
            {description && (
              <p className="ui-modal__description" id={descriptionId}>
                {description}
              </p>
            )}
          </div>
          <button
            aria-label={closeLabel}
            className="ui-icon-button"
            disabled={!dismissible}
            onClick={onClose}
            type="button"
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>
        <div className="ui-modal__body">{children}</div>
        {footer && <footer className="ui-modal__footer">{footer}</footer>}
      </div>
    </dialog>
  )
}
