import { createContext, useContext } from 'react'
import type { AlertVariant } from './Alert'

export interface ToastMessage {
  readonly durationMs?: number
  readonly message: string
  readonly title?: string
  readonly variant?: AlertVariant
  readonly wide?: boolean
}

export const ToastContext = createContext<{
  notify: (message: ToastMessage) => void
  registerModal: (modal: HTMLDialogElement) => () => void
} | null>(null)

export function useToast() {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast requiere ToastProvider.')
  return context.notify
}
