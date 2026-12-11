import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

beforeEach(() => {
  vi.stubEnv('VITE_AUTH_MODE', 'demo')
  vi.stubEnv('VITE_CATALOG_DATA_MODE', 'demo')
  vi.stubEnv('VITE_CART_DATA_MODE', 'demo')
})

afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '')
  }
}

if (!HTMLDialogElement.prototype.close) {
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open')
  }
}
