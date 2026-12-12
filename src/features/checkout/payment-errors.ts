import { ApiHttpError, ApiNetworkError, ApiResponseError } from '../../api/http-client'

export type PaymentOperation = 'create' | 'capture'

export function paymentErrorMessage(reason: unknown, operation: PaymentOperation): string {
  if (reason instanceof ApiHttpError) {
    switch (reason.status) {
      case 400:
        return operation === 'create'
          ? 'La API rechazó la solicitud. Comprueba que el UUID de idempotencia y el carrito sean válidos.'
          : 'PayPal o la API rechazaron la captura. El intento se conserva para que puedas volver a verificarlo.'
      case 401:
        return 'La sesión expiró. Inicia sesión nuevamente antes de continuar.'
      case 403:
        return 'Esta cuenta no tiene permiso para continuar con este pago.'
      case 404:
        return operation === 'create'
          ? 'No se encontró el carrito asociado a tu cuenta.'
          : 'No se encontró el pago pendiente asociado a esta sesión.'
      case 409:
        return 'El estado del carrito o del pago cambió. El mismo intento se conserva para reintentar de forma segura.'
      default:
        if (reason.status >= 500 || reason.status === 408 || reason.status === 429) {
          return 'El servicio de pagos está temporalmente indisponible. El intento se conserva; vuelve a intentarlo.'
        }
        return `La API no pudo completar el pago (HTTP ${reason.status}). El intento se conserva.`
    }
  }
  if (reason instanceof ApiNetworkError) {
    return operation === 'create'
      ? 'No se pudo confirmar si la API recibió la solicitud. Puedes reintentar: se reutilizará la misma clave de idempotencia.'
      : 'No se pudo confirmar el resultado de PayPal. El intento se conserva y la captura se puede reintentar.'
  }
  if (reason instanceof ApiResponseError) return reason.message
  return 'No fue posible completar la operación. El intento de pago se conserva.'
}

export function isPaymentSessionExpired(reason: unknown): boolean {
  return reason instanceof ApiHttpError && reason.status === 401
}
