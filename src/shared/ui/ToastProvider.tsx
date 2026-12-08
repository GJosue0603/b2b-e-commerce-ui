import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Alert } from './Alert'
import { ToastContext, type ToastMessage } from './toast-context'

const toastDurationMs = 5_000

export function ToastProvider({ children }: { readonly children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage>()
  const [modals, setModals] = useState<readonly HTMLDialogElement[]>([])
  const notify = useCallback((message: ToastMessage) => setToast({ ...message }), [])
  const registerModal = useCallback((modal: HTMLDialogElement) => {
    setModals((current) => [...current, modal])
    return () => setModals((current) => current.filter((item) => item !== modal))
  }, [])
  const context = useMemo(() => ({ notify, registerModal }), [notify, registerModal])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(undefined), toastDurationMs)
    return () => window.clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext.Provider value={context}>
      {children}
      {toast && createPortal(
        <div className="ui-toast">
          <Alert onDismiss={() => setToast(undefined)} title={toast.title} variant={toast.variant}>
            {toast.message}
          </Alert>
        </div>,
        modals.at(-1) ?? document.body,
      )}
    </ToastContext.Provider>
  )
}

export function Notification({ message, title, variant }: ToastMessage) {
  const notify = useContext(ToastContext)?.notify
  useEffect(() => {
    notify?.({ message, title, variant })
  }, [message, notify, title, variant])

  return !notify ? <ToastProvider><Notification message={message} title={title} variant={variant} /></ToastProvider> : null
}
