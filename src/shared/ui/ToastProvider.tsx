import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Alert } from './Alert'
import { ToastContext, type ToastMessage } from './toast-context'

const defaultToastDurationMs = 5_000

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
    const timer = window.setTimeout(() => setToast(undefined), toast.durationMs ?? defaultToastDurationMs)
    return () => window.clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext.Provider value={context}>
      {children}
      {toast && createPortal(
        <div className={`ui-toast${toast.wide ? ' ui-toast--wide' : ''}`}>
          <Alert onDismiss={() => setToast(undefined)} title={toast.title} variant={toast.variant}>
            {toast.message}
          </Alert>
        </div>,
        modals.at(-1) ?? document.body,
      )}
    </ToastContext.Provider>
  )
}

export function Notification({ durationMs, message, title, variant, wide }: ToastMessage) {
  const notify = useContext(ToastContext)?.notify
  useEffect(() => {
    notify?.({ durationMs, message, title, variant, wide })
  }, [durationMs, message, notify, title, variant, wide])

  return !notify ? <ToastProvider><Notification durationMs={durationMs} message={message} title={title} variant={variant} wide={wide} /></ToastProvider> : null
}
