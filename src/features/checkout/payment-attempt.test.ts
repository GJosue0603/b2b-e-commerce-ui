import { afterEach, describe, expect, it } from 'vitest'
import {
  clearPaymentAttempt,
  createIdempotencyKey,
  isRecognizedPaymentCancellation,
  readPaymentAttempt,
  savePaymentAttempt,
} from './payment-attempt'

const userId = 'buyer/10'
const idempotencyKey = 'c3c8cd60-23b0-4d37-a657-9710b91b2184'

afterEach(() => clearPaymentAttempt(userId))

describe('intento de pago persistido por usuario', () => {
  it('genera UUIDs y conserva clave, pagoId y montos sin guardar la URL de aprobación', () => {
    const key = createIdempotencyKey()
    expect(key).toMatch(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i)
    savePaymentAttempt({
      userId,
      idempotencyKey,
      pagoId: 'pago-10',
      payment: {
        pagoId: 'pago-10', estado: 'pendiente', montoCrc: 15000,
        montoUsd: 29.25, colonesPorDolar: 512.82,
        fechaTipoDeCambio: '2026-12-11T00:00:00Z', fuenteTipoDeCambio: 'Hacienda',
      },
    })

    expect(readPaymentAttempt(userId)).toEqual({
      status: 'valid',
      attempt: {
        userId,
        idempotencyKey,
        pagoId: 'pago-10',
        payment: {
          pagoId: 'pago-10', estado: 'pendiente', montoCrc: 15000,
          montoUsd: 29.25, colonesPorDolar: 512.82,
          fechaTipoDeCambio: '2026-12-11T00:00:00Z', fuenteTipoDeCambio: 'Hacienda',
        },
      },
    })
    expect(readPaymentAttempt('another-user')).toEqual({ status: 'missing' })
  })

  it('no acepta una clave almacenada dañada y elimina el intento solo al solicitarlo', () => {
    sessionStorage.setItem('nexotech.payment-attempt.buyer%2F10', '{bad json')
    expect(readPaymentAttempt(userId)).toEqual({ status: 'invalid' })
    clearPaymentAttempt(userId)
    expect(readPaymentAttempt(userId)).toEqual({ status: 'missing' })
  })

  it('reconoce únicamente marcadores explícitos de cancelación como cancelación', () => {
    expect(isRecognizedPaymentCancellation(new URLSearchParams('cancel=true&token=paypal-token'))).toBe(true)
    expect(isRecognizedPaymentCancellation(new URLSearchParams('resultado=cancelado'))).toBe(true)
    expect(isRecognizedPaymentCancellation(new URLSearchParams('resultado=aprobado&PayerID=abc&token=xyz'))).toBe(false)
  })
})
