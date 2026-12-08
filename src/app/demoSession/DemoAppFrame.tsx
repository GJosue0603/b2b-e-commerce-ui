import { Outlet } from 'react-router-dom'
import { ToastProvider } from '../../shared/ui'

export function DemoAppFrame() {
  return <ToastProvider><Outlet /></ToastProvider>
}
