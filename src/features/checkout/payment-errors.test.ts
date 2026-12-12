import { describe, expect, it } from 'vitest'
import { ApiHttpError, ApiNetworkError } from '../../api/http-client'
import { isPaymentSessionExpired, paymentErrorMessage } from './payment-errors'

describe('errores de pagos API', () => {
  it.each([
    [400, /UUID de idempotencia/],
    [403, /no tiene permiso/],
    [404, /No se encontró/],
    [409, /cambió/],
    [503, /temporalmente indisponible/],
  ])('presenta una explicación recuperable para HTTP %s', (status, expected) => {
    expect(paymentErrorMessage(new ApiHttpError(status, 'Error', 'detalle'), 'create'))
      .toMatch(expected)
  })

  it('reconoce 401 para invalidar la sesión y diferencia fallos de red por operación', () => {
    const unauthorized = new ApiHttpError(401, 'Unauthorized', undefined)
    expect(isPaymentSessionExpired(unauthorized)).toBe(true)
    expect(paymentErrorMessage(unauthorized, 'capture')).toMatch(/sesión expiró/)
    expect(paymentErrorMessage(new ApiNetworkError('offline'), 'create'))
      .toMatch(/misma clave de idempotencia/)
    expect(paymentErrorMessage(new ApiNetworkError('offline'), 'capture'))
      .toMatch(/se conserva/)
  })
})
