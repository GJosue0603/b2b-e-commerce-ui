import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_SESSION_STORAGE_KEY, clearApiAccessToken } from '../../../api/access-token-store'
import { renderTestApp } from '../../../test/renderApp'
import { apiOrder, apiOrderPage, enableApiOrdersSession, installOrderFetch, jsonApiResponse } from '../../../test/apiOrders'

afterEach(() => {
  clearApiAccessToken()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Mis pedidos en modo API', () => {
  it('lista solo pedidos propios, filtra y pagina desde el servidor, y carga detalle real', async () => {
    const token = enableApiOrdersSession('COMPRADOR')
    const requests: Array<{ readonly url: string; readonly init?: RequestInit }> = []
    const first = apiOrder()
    const second = apiOrder({ id: 'order-page-2', estado: 'Enviado' })
    const filtered = apiOrder({ id: 'order-filtered', estado: 'Enviado' })
    installOrderFetch(async (input, init) => {
      const url = new URL(String(input), 'http://localhost')
      requests.push({ url: `${url.pathname}${url.search}`, init })
      if (url.pathname === '/v1/pedidos') {
        const pageNumber = Number(url.searchParams.get('numeroDePagina'))
        if (url.searchParams.get('estado') === 'Enviado') return jsonApiResponse(apiOrderPage([filtered]))
        return jsonApiResponse(apiOrderPage(pageNumber === 2 ? [second] : [first], pageNumber, 30))
      }
      if (url.pathname === '/v1/pedidos/order-filtered') return jsonApiResponse(filtered)
      return jsonApiResponse({ message: 'No encontrado' }, 404)
    })
    const user = userEvent.setup()
    renderTestApp('/mis-pedidos')

    expect(await screen.findByRole('columnheader', { name: 'Fecha de creación' })).toBeVisible()
    expect(await screen.findByRole('cell', { name: 'order-123' })).toBeVisible()
    expect(screen.getByRole('cell', { name: '1 artículo' })).toBeVisible()
    const search = screen.getByLabelText('Buscar en esta página')
    await user.type(search, 'no existe')
    expect(await screen.findByRole('heading', { name: 'No se encontraron pedidos' })).toBeVisible()
    expect(requests.filter(({ url }) => url.startsWith('/v1/pedidos?'))).toHaveLength(1)
    await user.clear(search)
    await user.click(screen.getByRole('button', { name: 'Ir a la página 2' }))
    expect(await screen.findByRole('cell', { name: 'order-page-2' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Filtrar por estado Todos los estados' }))
    await user.click(screen.getByRole('option', { name: 'Enviado' }))
    expect(await screen.findByRole('cell', { name: 'order-filtered' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Ver detalle' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pedido order-filtered' })
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(await within(dialog).findByText('Teclado de prueba')).toBeVisible()
    expect(within(dialog).queryByText(/pagoId|descuento/i)).toBeNull()

    const orderRequests = requests.filter(({ url }) => url.startsWith('/v1/pedidos'))
    expect(orderRequests.map(({ url }) => url)).toEqual([
      '/v1/pedidos?numeroDePagina=1&cantidadPorPagina=25',
      '/v1/pedidos?numeroDePagina=2&cantidadPorPagina=25',
      '/v1/pedidos?estado=Enviado&numeroDePagina=1&cantidadPorPagina=25',
      '/v1/pedidos/order-filtered',
    ])
    expect(orderRequests.every(({ init }) => new Headers(init?.headers).get('Authorization') === `Bearer ${token}`)).toBe(true)
    expect(orderRequests.every(({ url }) => !url.includes('usuarioId'))).toBe(true)
  })

  it('muestra un mensaje de permisos cuando el listado propio devuelve 403', async () => {
    enableApiOrdersSession('COMPRADOR')
    installOrderFetch(async (input) => {
      if (String(input).startsWith('/v1/pedidos')) return jsonApiResponse('Sin permisos', 403)
      return jsonApiResponse({ message: 'No encontrado' }, 404)
    })
    renderTestApp('/mis-pedidos')

    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permisos para consultar o actualizar estos pedidos.')
    expect(screen.queryByText(/datos de demostración/i)).toBeNull()
  })

  it('invalida la sesión cuando la API responde 401', async () => {
    enableApiOrdersSession('COMPRADOR')
    installOrderFetch(async (input) => {
      if (String(input).startsWith('/v1/pedidos')) return jsonApiResponse('Sesión expirada', 401)
      return jsonApiResponse('No encontrado', 404)
    })
    renderTestApp('/mis-pedidos')

    await waitFor(() => expect(sessionStorage.getItem(API_SESSION_STORAGE_KEY)).toBeNull())
  })

  it('muestra que el detalle 404 no existe o no está disponible para la cuenta', async () => {
    enableApiOrdersSession('COMPRADOR')
    installOrderFetch(async (input) => {
      if (String(input) === '/v1/pedidos?numeroDePagina=1&cantidadPorPagina=25') {
        return jsonApiResponse(apiOrderPage([apiOrder()]))
      }
      if (String(input) === '/v1/pedidos/order-123') return jsonApiResponse('No encontrado', 404)
      return jsonApiResponse('No encontrado', 404)
    })
    const user = userEvent.setup()
    renderTestApp('/mis-pedidos')

    await user.click(await screen.findByRole('button', { name: 'Ver detalle' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('El pedido no existe o no está disponible para esta cuenta.')
  })

  it('conserva los pedidos demo cuando el modo de autenticación es demo', async () => {
    const fetcher = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetcher)
    renderTestApp('/mis-pedidos', 'buyer-regular')

    expect(await screen.findByText('Solo aparecen compras asociadas a pagos simulados aprobados.')).toBeVisible()
    expect(fetcher).not.toHaveBeenCalled()
  })
})
