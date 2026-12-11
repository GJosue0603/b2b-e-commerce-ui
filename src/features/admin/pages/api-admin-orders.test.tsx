import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearApiAccessToken } from '../../../api/access-token-store'
import { renderTestApp } from '../../../test/renderApp'
import { apiOrder, apiOrderPage, enableApiOrdersSession, installOrderFetch, jsonApiResponse } from '../../../test/apiOrders'

afterEach(() => {
  clearApiAccessToken()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('Pedidos administrativos en modo API', () => {
  it('lista por la ruta administrativa, filtra, pagina, muestra detalle y actualiza la transición permitida', async () => {
    const token = enableApiOrdersSession('ADMINISTRADOR')
    const requests: Array<{ readonly url: string; readonly init?: RequestInit }> = []
    const filteredOrder = apiOrder({ id: 'admin-order-2', estado: 'Enviado' })
    const delivered = { ...filteredOrder, estado: 'Entregado' as const, fechaModificacion: '2026-12-11T12:00:00Z' }
    let currentOrder = filteredOrder
    installOrderFetch(async (input, init) => {
      const url = new URL(String(input), 'http://localhost')
      requests.push({ url: `${url.pathname}${url.search}`, init })
      if (url.pathname === '/v1/pedidos/administracion/admin-order-2/estado' && init?.method === 'PUT') {
        currentOrder = delivered
        return jsonApiResponse(delivered)
      }
      if (url.pathname === '/v1/pedidos/administracion') {
        const pageNumber = Number(url.searchParams.get('numeroDePagina'))
        const status = url.searchParams.get('estado')
        return jsonApiResponse(apiOrderPage([status === 'Enviado' ? currentOrder : apiOrder({ id: `admin-page-${pageNumber}` })], pageNumber, 30))
      }
      if (url.pathname === '/v1/pedidos/administracion/admin-order-2') return jsonApiResponse(currentOrder)
      return jsonApiResponse('No encontrado', 404)
    })
    const user = userEvent.setup()
    renderTestApp('/admin/pedidos')

    expect(await screen.findByRole('heading', { name: 'Supervisión de Pedidos' })).toBeVisible()
    expect(await screen.findByRole('cell', { name: 'admin-page-1' })).toBeVisible()
    const search = screen.getByLabelText('Buscar en esta página')
    await user.type(search, 'sin-resultados')
    expect(await screen.findByRole('heading', { name: 'No se encontraron pedidos' })).toBeVisible()
    await user.clear(search)
    expect(await screen.findByRole('cell', { name: 'admin-page-1' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Ir a la página 2' }))
    expect(await screen.findByRole('cell', { name: 'admin-page-2' })).toBeVisible()
    await user.selectOptions(screen.getByLabelText('Filtrar por estado'), 'Enviado')
    expect(await screen.findByRole('cell', { name: 'admin-order-2' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Detalle' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pedido admin-order-2' })
    expect(within(screen.getByRole('table')).queryByRole('button', { name: 'Marcar Entregado' })).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Marcar Entregado' }))
    expect(await screen.findByRole('cell', { name: 'Entregado' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Marcar Pagado' })).toBeNull()
    expect(await within(dialog).findByText('ID del usuario')).toBeVisible()

    expect(requests.map(({ url, init }) => [url, init?.method])).toContainEqual([
      '/v1/pedidos/administracion/admin-order-2/estado', 'PUT',
    ])
    expect(requests.map(({ url }) => url)).toContain('/v1/pedidos/administracion?numeroDePagina=2&cantidadPorPagina=25')
    expect(requests.map(({ url }) => url)).toContain('/v1/pedidos/administracion?estado=Enviado&numeroDePagina=1&cantidadPorPagina=25')
    const updateRequest = requests.find(({ init }) => init?.method === 'PUT')
    expect(updateRequest?.init?.body).toBe(JSON.stringify({ estado: 'Entregado' }))
    expect(new Headers(updateRequest?.init?.headers).get('Authorization')).toBe(`Bearer ${token}`)
    expect(requests.some(({ url }) => url.startsWith('/v1/pedidos?'))).toBe(false)
  })

  it('muestra el conflicto 409 y recarga sin simular la transición', async () => {
    enableApiOrdersSession('ADMINISTRADOR')
    let listCalls = 0
    let currentOrder = apiOrder({ estado: 'Pagado' })
    installOrderFetch(async (input, init) => {
      const url = new URL(String(input), 'http://localhost')
      if (url.pathname === '/v1/pedidos/administracion/order-123/estado' && init?.method === 'PUT') {
        currentOrder = apiOrder({ estado: 'Enviado' })
        return jsonApiResponse('La transición no es válida.', 409)
      }
      if (url.pathname === '/v1/pedidos/administracion') {
        listCalls += 1
        return jsonApiResponse(apiOrderPage([currentOrder]))
      }
      if (url.pathname === '/v1/pedidos/administracion/order-123') return jsonApiResponse(currentOrder)
      return jsonApiResponse('No encontrado', 404)
    })
    const user = userEvent.setup()
    renderTestApp('/admin/pedidos')

    await user.click(await screen.findByRole('button', { name: 'Detalle' }))
    const dialog = await screen.findByRole('dialog', { name: 'Pedido order-123' })
    await user.click(within(dialog).getByRole('button', { name: 'Marcar Enviado' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('El estado cambió antes de guardar.')
    expect(await screen.findByRole('cell', { name: 'Enviado' })).toBeVisible()
    expect(await within(dialog).findByRole('button', { name: 'Marcar Entregado' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Marcar Pagado' })).toBeNull()
    expect(listCalls).toBe(2)
  })

  it('muestra 403 de permisos sin cargar pedidos demo', async () => {
    enableApiOrdersSession('ADMINISTRADOR')
    installOrderFetch(async (input) => {
      if (String(input).startsWith('/v1/pedidos')) return jsonApiResponse('Sin permisos', 403)
      return jsonApiResponse('No encontrado', 404)
    })
    renderTestApp('/admin/pedidos')

    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permisos para consultar o actualizar estos pedidos.')
    expect(screen.queryByText('DEMO-PAY-PYME-001')).toBeNull()
  })
})
