import { describe, expect, it, vi } from 'vitest'
import { ApiAbortError, ApiClient } from '../http-client'
import { createCatalogApi } from './catalog'

function response(body: unknown = undefined, status = 200) {
  return new Response(body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body), {
    headers: typeof body === 'string' ? {} : { 'Content-Type': 'application/json' }, status,
  })
}

const input = { nombre: 'Monitor', descripcion: null, categoriaId: 'cat/1', precioRegular: 100, precioPyme: 90, existencias: 2 }

describe('servicio HTTP de productos', () => {
  it('consulta detalle y listado público con ID/query exactos y Authorization opcional', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ id: 'p/1', nombre: 'Monitor' }))
      .mockResolvedValueOnce(response({ items: [], cantidadTotalDeItems: 0, numeroDePagina: 3, cantidadPorPagina: 8, totalDePaginas: 0 }))
    const api = createCatalogApi(new ApiClient({ baseUrl: '/v1', fetcher, getAccessToken: () => 'buyer-token' }))
    await api.getProductById('p/1')
    await api.listProducts({ activo: true, busqueda: 'monitor', categoriaId: 'cat/1', numeroDePagina: 3, cantidadPorPagina: 8, gestion: false })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/v1/productos/p%2F1',
      '/v1/productos?activo=true&numeroDePagina=3&cantidadPorPagina=8&busqueda=monitor&categoriaId=cat%2F1&gestion=false',
    ])
    expect(fetcher.mock.calls.map(([, init]) => new Headers(init?.headers).get('Authorization')))
      .toEqual(['Bearer buyer-token', 'Bearer buyer-token'])
  })

  it('envía búsqueda, categoría, paginación y los modos público/gestión', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => response({ items: [], cantidadTotalDeItems: 0, numeroDePagina: 2, cantidadPorPagina: 4, totalDePaginas: 0 }))
    const api = createCatalogApi(new ApiClient({ baseUrl: '/v1', fetcher, getAccessToken: () => 'vendor-token' }))
    await api.listProducts({ activo: true, busqueda: 'monitor 4k', categoriaId: 'cat/1', numeroDePagina: 2, cantidadPorPagina: 4, gestion: false })
    await api.listManagedProducts({ activo: false })
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/v1/productos?activo=true&numeroDePagina=2&cantidadPorPagina=4&busqueda=monitor+4k&categoriaId=cat%2F1&gestion=false',
      '/v1/productos?activo=false&gestion=true',
    ])
  })

  it('crea, actualiza y desactiva usando IDs codificados', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ id: 'p1' }, 201))
      .mockResolvedValueOnce(response('actualizado'))
      .mockResolvedValueOnce(response('desactivado'))
    const api = createCatalogApi(new ApiClient({ baseUrl: '/v1', fetcher, getAccessToken: () => 'vendor-token' }))
    await expect(api.createProduct(input)).resolves.toEqual({ id: 'p1' })
    await api.updateProduct('p/1', { ...input, existencias: null })
    await api.deactivateProduct('p/1')
    expect(fetcher.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['/v1/productos', 'POST'], ['/v1/productos/p%2F1', 'PUT'], ['/v1/productos/p%2F1', 'DELETE'],
    ])
    expect(fetcher.mock.calls.map(([, init]) => new Headers(init?.headers).get('Authorization')))
      .toEqual(['Bearer vendor-token', 'Bearer vendor-token', 'Bearer vendor-token'])
  })

  it('ajusta inventario y rechaza cero antes de llamar HTTP', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ mensaje: 'ok', existencias: 4 }))
    const api = createCatalogApi(new ApiClient({ fetcher }))
    await expect(api.adjustInventory('p1', { cantidad: 2 })).resolves.toMatchObject({ existencias: 4 })
    await expect(api.adjustInventory('p1', { cantidad: 0 })).rejects.toBeInstanceOf(RangeError)
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('carga multipart con campos repetidos imagenes y elimina por ID', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response([])).mockResolvedValueOnce(response('retirada'))
    const api = createCatalogApi(new ApiClient({ fetcher }))
    const images = [new File(['a'], 'a.jpg', { type: 'image/jpeg' }), new File(['b'], 'b.webp', { type: 'image/webp' })]
    await api.uploadImages('p1', images)
    await api.deleteImage('p1', 'i/1')
    const form = fetcher.mock.calls[0]?.[1]?.body
    expect(form).toBeInstanceOf(FormData)
    expect(Array.from((form as FormData).keys())).toEqual(['imagenes', 'imagenes'])
    expect(new Headers(fetcher.mock.calls[0]?.[1]?.headers).has('Content-Type')).toBe(false)
    expect(fetcher.mock.calls[1]?.[0]).toBe('/v1/productos/p1/imagenes/i%2F1')
  })

  it('conserva AbortSignal y reporta cancelación', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new DOMException('cancelada', 'AbortError'))
    const api = createCatalogApi(new ApiClient({ fetcher }))
    const controller = new AbortController()
    controller.abort()
    await expect(api.getProductById('p1', { signal: controller.signal })).rejects.toBeInstanceOf(ApiAbortError)
    expect(fetcher.mock.calls[0]?.[1]?.signal).toBe(controller.signal)
  })
})
