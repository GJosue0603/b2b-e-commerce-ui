import { act, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Modal, Notification, ToastProvider } from './index'

afterEach(() => vi.useRealTimers())

it('muestra el aviso sobre el modal y lo retira después de cinco segundos', () => {
  vi.useFakeTimers()
  render(
    <ToastProvider>
      <Modal onClose={() => {}} open title="Mi solicitud">
        <Notification message="Ya tienes una acreditación vigente." variant="danger" />
      </Modal>
    </ToastProvider>,
  )

  const modal = screen.getByRole('dialog', { name: 'Mi solicitud' })
  const view = within(modal)
  expect(view.getByRole('alert')).toHaveTextContent('Ya tienes una acreditación vigente.')

  act(() => vi.advanceTimersByTime(4_999))
  expect(view.getByRole('alert')).toBeVisible()

  act(() => vi.advanceTimersByTime(1))
  expect(view.queryByRole('alert')).toBeNull()
  expect(modal).toBeVisible()
})

it('admite una notificación amplia con duración personalizada', () => {
  vi.useFakeTimers()
  render(
    <ToastProvider>
      <Notification durationMs={7_000} message="Aviso prolongado" wide />
    </ToastProvider>,
  )

  const notification = screen.getByRole('status')
  expect(notification.parentElement).toHaveClass('ui-toast--wide')

  act(() => vi.advanceTimersByTime(6_999))
  expect(notification).toBeVisible()

  act(() => vi.advanceTimersByTime(1))
  expect(screen.queryByRole('status')).toBeNull()
})
