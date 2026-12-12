import { API_SESSION_STORAGE_KEY, clearApiAccessToken } from '../api/access-token-store'
import type { ApiOrder } from '../api/contracts/orders'
import { vi } from 'vitest'

export type ApiRole = 'COMPRADOR' | 'ADMINISTRADOR'

export function apiOrder(overrides: Partial<ApiOrder> = {}): ApiOrder {
  return {
    id: 'order-123',
    usuarioId: 'user-api-1',
    estado: 'Pagado',
    items: [{ productoId: 'product-1', nombreProducto: 'Teclado de prueba', cantidad: 2, precioUnitarioCrc: 12500 }],
    montoCrc: 25000,
    esPyme: true,
    fechaCreacion: '2026-12-10T12:00:00Z',
    fechaModificacion: '2026-12-10T12:00:00Z',
    ...overrides,
  }
}

export function apiOrderPage(items: readonly ApiOrder[], pageNumber = 1, totalItems = items.length, pageSize = 25) {
  return {
    cantidadTotalDeItems: totalItems,
    items,
    numeroDePagina: pageNumber,
    cantidadPorPagina: pageSize,
    totalDePaginas: Math.ceil(totalItems / pageSize),
  }
}

export function enableApiOrdersSession(role: ApiRole): string {
  clearApiAccessToken()
  vi.stubEnv('VITE_AUTH_MODE', 'api')
  vi.stubEnv('VITE_CATALOG_DATA_MODE', 'demo')
  vi.stubEnv('VITE_CART_DATA_MODE', 'demo')
  const encode = (value: string) => btoa(value).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
  const token = `${encode('{"alg":"none"}')}.${encode(JSON.stringify({
    activo: true,
    email: 'api-user@example.test',
    exp: Math.floor(Date.now() / 1000) + 300,
    rol: role,
    sub: 'user-api-1',
  }))}.signature`
  sessionStorage.setItem(API_SESSION_STORAGE_KEY, JSON.stringify({ token, expiresAt: Date.now() + 300_000 }))
  return token
}

export function jsonApiResponse(body: unknown, status = 200): Response {
  const isText = typeof body === 'string'
  return new Response(isText ? body : JSON.stringify(body), {
    headers: isText ? {} : { 'Content-Type': 'application/json' },
    status,
  })
}

export function installOrderFetch(
  handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
) {
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    if (String(input) === '/v1/usuarios/user-api-1') {
      return jsonApiResponse({
        id: 'user-api-1',
        nombre: 'Usuario',
        apellido1: 'De prueba',
        apellido2: '',
        correo: 'api-user@example.test',
        telefono: '+50688888888',
        rol: 'COMPRADOR',
        activo: true,
        fechaCreacion: '2026-12-08T00:00:00Z',
        fechaModificacion: null,
      })
    }
    return handler(input, init)
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}
