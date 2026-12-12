import { describe, expect, it, vi } from 'vitest'
import type { ApiPaymentCaptured, ApiPaymentCreated } from '../contracts/payments'
import { ApiClient } from '../http-client'
import { createPaymentsApi } from './payments'

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
  })
}

const created: ApiPaymentCreated = {
  pagoId: 'pago/10',
  estado: 'pendiente',
  montoCrc: 15000,
  montoUsd: 29.25,
  colonesPorDolar: 512.82,
  fechaTipoDeCambio: '2026-12-11T00:00:00Z',
  fuenteTipoDeCambio: 'Hacienda',
  urlAprobacionPayPal: 'https://www.sandbox.paypal.com/checkoutnow?token=abc',
}

const captured: ApiPaymentCaptured = {
  pagoId: 'pago/10',
  pedidoId: null,
  capturaPayPalId: 'capture-1',
  estado: 'capturado',
  montoUsd: 29.25,
}

describe('servicio HTTP de pagos', () => {
  it('inicia el pago sin body y con UUID, bearer, y mapea respuesta camelCase', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(created))
    const api = createPaymentsApi(new ApiClient({
      baseUrl: '/v1',
      fetcher,
      getAccessToken: () => 'buyer-token',
    }))

    await expect(api.createPayment('c3c8cd60-23b0-4d37-a657-9710b91b2184'))
      .resolves.toEqual(created)

    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe('/v1/pagos')
    expect(init?.method).toBe('POST')
    expect(init).not.toHaveProperty('body')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer buyer-token')
    expect(new Headers(init?.headers).get('Idempotency-Key'))
      .toBe('c3c8cd60-23b0-4d37-a657-9710b91b2184')
  })

  it('captura un pago con ID codificado, sin body ni header idempotency, y mapea pedido null', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(captured))
    const api = createPaymentsApi(new ApiClient({
      baseUrl: '/v1',
      fetcher,
      getAccessToken: () => 'buyer-token',
    }))

    await expect(api.capturePayment('pago/10', {
      headers: { 'Idempotency-Key': 'must-be-removed' },
    })).resolves.toEqual(captured)

    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe('/v1/pagos/pago%2F10/captura')
    expect(init?.method).toBe('POST')
    expect(init).not.toHaveProperty('body')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer buyer-token')
    expect(new Headers(init?.headers).has('Idempotency-Key')).toBe(false)
  })

  it('rechaza respuestas que no cumplen el contrato en vez de tratar el pago como válido', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ pagoId: 'pago-1' }))
    const api = createPaymentsApi(new ApiClient({ baseUrl: '/v1', fetcher }))

    await expect(api.createPayment('c3c8cd60-23b0-4d37-a657-9710b91b2184'))
      .rejects.toThrow('respuesta de pago incompleta')
  })
})
