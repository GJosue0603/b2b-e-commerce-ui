import { describe, expect, it, vi } from 'vitest'
import type { ApiOrder } from '../contracts/orders'
import { ApiClient } from '../http-client'
import { createOrdersApi } from './orders'

function response(body: unknown, status = 200): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    headers: typeof body === 'string' ? {} : { 'Content-Type': 'application/json' },
    status,
  })
}

const order: ApiOrder = {
  id: 'order/1',
  usuarioId: 'user-1',
  estado: 'Pagado',
  items: [{ productoId: 'product-1', nombreProducto: 'Teclado', cantidad: 2, precioUnitarioCrc: 12500 }],
  montoCrc: 25000,
  esPyme: true,
  fechaCreacion: '2026-12-10T12:00:00Z',
  fechaModificacion: '2026-12-10T12:00:00Z',
}

function page(items: readonly ApiOrder[] = [order]) {
  return {
    cantidadTotalDeItems: items.length,
    items,
    numeroDePagina: 2,
    cantidadPorPagina: 10,
    totalDePaginas: Math.ceil(items.length / 10),
  }
}

describe('servicio HTTP de pedidos', () => {
  it('usa listado y detalle propios con query, ID codificado y Bearer', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response(page()))
      .mockResolvedValueOnce(response(order))
    const api = createOrdersApi(new ApiClient({ baseUrl: '/v1', fetcher, getAccessToken: () => 'buyer-token' }))

    await api.listMyOrders({ estado: 'Enviado', numeroDePagina: 2, cantidadPorPagina: 10 })
    await api.getMyOrderById('order/1')

    expect(fetcher.mock.calls.map(([url, init]) => [url, init?.method, new Headers(init?.headers).get('Authorization')])).toEqual([
      ['/v1/pedidos?estado=Enviado&numeroDePagina=2&cantidadPorPagina=10', 'GET', 'Bearer buyer-token'],
      ['/v1/pedidos/order%2F1', 'GET', 'Bearer buyer-token'],
    ])
  })

  it('usa exclusivamente rutas administrativas y actualiza estado con el body permitido', async () => {
    const updated = { ...order, estado: 'Enviado' as const, fechaModificacion: '2026-12-11T12:00:00Z' }
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response(page()))
      .mockResolvedValueOnce(response(order))
      .mockResolvedValueOnce(response(updated))
    const api = createOrdersApi(new ApiClient({ baseUrl: '/v1', fetcher, getAccessToken: () => 'admin-token' }))

    await api.listAdminOrders({ estado: 'Pagado', numeroDePagina: 2, cantidadPorPagina: 10 })
    await api.getAdminOrderById('order/1')
    await expect(api.updateAdminOrderStatus('order/1', { estado: 'Enviado' })).resolves.toEqual(updated)

    expect(fetcher.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['/v1/pedidos/administracion?estado=Pagado&numeroDePagina=2&cantidadPorPagina=10', 'GET'],
      ['/v1/pedidos/administracion/order%2F1', 'GET'],
      ['/v1/pedidos/administracion/order%2F1/estado', 'PUT'],
    ])
    const [url, init] = fetcher.mock.calls[2]!
    expect(url).toBe('/v1/pedidos/administracion/order%2F1/estado')
    expect(JSON.parse(String(init?.body)) as unknown).toEqual({ estado: 'Enviado' })
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer admin-token')
  })

  it('rechaza Pagado como destino de transición antes de llamar HTTP', async () => {
    const fetcher = vi.fn<typeof fetch>()
    const api = createOrdersApi(new ApiClient({ fetcher }))

    // @ts-expect-error Pagado is intentionally outside the update contract.
    await expect(api.updateAdminOrderStatus('order-1', { estado: 'Pagado' })).rejects.toThrow()
    expect(fetcher).not.toHaveBeenCalled()
  })
})
