import { ApiHttpError, ApiNetworkError, ApiResponseError } from '../../api/http-client'

export function orderApiErrorMessage(reason: unknown): string {
  if (reason instanceof ApiHttpError) {
    switch (reason.status) {
      case 400: return 'La API rechazó los datos de consulta o actualización del pedido.'
      case 401: return 'La sesión expiró. Inicia sesión nuevamente.'
      case 403: return 'No tienes permisos para consultar o actualizar estos pedidos.'
      case 404: return 'El pedido no existe o no está disponible para esta cuenta.'
      case 409: return 'El estado del pedido cambió y esa transición ya no es válida.'
      default:
        if (reason.status >= 500 || reason.status === 408 || reason.status === 429) {
          return 'El servicio de pedidos está temporalmente indisponible. Inténtalo nuevamente.'
        }
        return `No se pudo completar la operación de pedidos (HTTP ${reason.status}).`
    }
  }
  if (reason instanceof ApiNetworkError) return 'No se pudo conectar con el servicio de pedidos. Comprueba la conexión e inténtalo nuevamente.'
  if (reason instanceof ApiResponseError) return reason.message
  return 'No se pudo completar la operación de pedidos. Inténtalo nuevamente.'
}

export function isOrderSessionExpired(reason: unknown): boolean {
  return reason instanceof ApiHttpError && reason.status === 401
}
