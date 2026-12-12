import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearApiAccessToken, setApiAccessToken } from '../../../api/access-token-store'
import { AppServicesProvider } from '../../../app/services'
import { DemoSessionProvider } from '../../../app/demoSession'
import { routeDefinitions } from '../../../app/router/routes'
import { createMockServices } from '../../../mocks/repositories'
import { renderTestApp } from '../../../test/renderApp'
import { AuthProvider } from '../../auth/state'
import { CartProvider } from './CartProvider'

afterEach(() => {
  clearApiAccessToken()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

function renderProductDetail() {
  const router = createMemoryRouter(routeDefinitions, {
    initialEntries: ['/producto/demo-producto-teclado-mecanico'],
  })
  render(
    <AppServicesProvider services={createMockServices({ latencyMs: 0 })}>
      <DemoSessionProvider>
        <AuthProvider>
          <CartProvider>
            <RouterProvider router={router} />
          </CartProvider>
        </AuthProvider>
      </DemoSessionProvider>
    </AppServicesProvider>,
  )
}

describe('integración del carrito', () => {
  it('en modo API agrega desde el catálogo, suma desde el detalle y edita desde el carrito', async () => {
    vi.stubEnv('VITE_AUTH_MODE', 'api')
    vi.stubEnv('VITE_CATALOG_DATA_MODE', 'api')
    vi.stubEnv('VITE_CART_DATA_MODE', 'api')
    const expiration = Math.floor(Date.now() / 1000) + 60
    const payload = btoa(JSON.stringify({
      activo: true, email: 'buyer@example.test', exp: expiration, rol: 'COMPRADOR', sub: 'buyer-api',
    }))
    setApiAccessToken(`eyJhbGciOiJub25lIn0.${payload}.signature`, expiration * 1000)

    const date = '2026-12-08T00:00:00Z'
    const category = {
      id: '65f012345678901234567891', nombre: 'Accesorios', descripcion: 'Accesorios de prueba',
      activo: true, fechaCreacion: date,
      creadoPor: { id: '65f012345678901234567892', nombre: 'Administrador', rol: 'ADMINISTRADOR' },
    }
    const product = {
      id: '65f012345678901234567890', nombre: 'Teclado de prueba', descripcion: 'Teclado API',
      activo: true, categoria: category, creadoPor: category.creadoPor, fechaCreacion: date,
      precioRegular: 1500, precioPyme: 1400, existencias: 3, imagenUrl: '/prueba.jpg',
    }
    const page = (item: unknown) => ({
      items: [item], cantidadTotalDeItems: 1, numeroDePagina: 1, cantidadPorPagina: 100, totalDePaginas: 1,
    })
    let quantity = 0
    const mutations: { method: string; path: string; body?: unknown }[] = []
    const json = (body: unknown, status = 200) => Response.json(body, { status })
    const fetcher = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input), 'http://localhost').pathname
      const method = init?.method ?? 'GET'
      if (path === '/v1/productos') return json(page(product))
      if (path === '/v1/categorias') return json(page(category))
      if (path === `/v1/productos/${product.id}`) return json(product)
      if (path === `/v1/categorias/${category.id}`) return json(category)
      if (path === '/v1/carrito/items' || path === `/v1/carrito/items/${product.id}`) {
        const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
        mutations.push({ method, path, body })
        quantity = method === 'DELETE' ? 0 : body.cantidad
      } else if (path !== '/v1/carrito') {
        return json('Ruta no esperada en la prueba.', 404)
      }
      return json({
        usuario: { nombre: 'Ana', apellido1: 'García', apellido2: 'Solís' },
        items: quantity ? [{
          productoId: product.id, nombreProducto: product.nombre, cantidad: quantity,
          disponible: true, precioUnitario: 1200, subtotal: 1200 * quantity,
        }] : [],
        total: 1200 * quantity,
      }, method === 'POST' ? 201 : 200)
    })
    vi.stubGlobal('fetch', fetcher)

    const user = userEvent.setup()
    const view = renderTestApp('/catalogo')
    await screen.findByRole('link', { name: 'Carrito, 0 productos' })
    await user.click(await screen.findByRole('button', { name: 'Agregar al carrito' }))
    await screen.findByRole('link', { name: 'Carrito, 1 producto' })
    await user.click(screen.getByRole('link', { name: product.nombre }))
    await screen.findByRole('heading', { name: product.nombre, level: 1 })
    await user.click(screen.getByRole('button', { name: 'Agregar al carrito' }))
    await user.click(await screen.findByRole('link', { name: 'Carrito, 2 productos' }))

    const cartItems = within(await screen.findByRole('region', { name: 'Productos en el carrito' }))
    expect(cartItems.getAllByRole('article')).toHaveLength(1)
    await user.click(cartItems.getByRole('button', { name: 'Aumentar cantidad' }))
    expect(await cartItems.findByText('₡3.600')).toBeVisible()
    expect(within(screen.getByRole('complementary', { name: 'Resumen del carrito' })).getByText('₡3.600')).toBeVisible()
    expect(mutations).toEqual([
      { method: 'POST', path: '/v1/carrito/items', body: { productoId: product.id, cantidad: 1 } },
      { method: 'PUT', path: `/v1/carrito/items/${product.id}`, body: { cantidad: 2 } },
      { method: 'PUT', path: `/v1/carrito/items/${product.id}`, body: { cantidad: 3 } },
    ])

    view.unmount()
    renderTestApp('/carrito')
    expect(await screen.findByRole('spinbutton', { name: `Cantidad de ${product.nombre}` })).toHaveValue(3)
    expect(screen.getByText('Ana García Solís')).toBeVisible()
    await user.click(screen.getByRole('button', { name: `Eliminar ${product.nombre} del carrito` }))
    expect(await screen.findByText('Tu carrito está vacío')).toBeVisible()
    expect(mutations.at(-1)).toMatchObject({ method: 'DELETE', path: `/v1/carrito/items/${product.id}` })
  })

  it('agrega la cantidad seleccionada y actualiza el contador del Header', async () => {
    const user = userEvent.setup()
    renderProductDetail()
    await screen.findByRole('link', { name: 'Carrito, 0 productos' })
    await screen.findByRole('heading', { name: 'Teclado mecánico inalámbrico' })

    await user.click(screen.getByRole('button', { name: 'Aumentar cantidad' }))
    await user.click(screen.getByRole('button', { name: 'Agregar al carrito' }))

    expect(await screen.findByText('Carrito actualizado')).toBeVisible()
    expect(
      screen.getByRole('link', { name: 'Carrito, 2 productos' }),
    ).toBeVisible()
  })

  it('bloquea el CTA de un producto agotado', async () => {
    const router = createMemoryRouter(routeDefinitions, {
      initialEntries: ['/producto/demo-producto-monitor-27'],
    })
    render(
      <AppServicesProvider services={createMockServices({ latencyMs: 0 })}>
        <DemoSessionProvider>
          <AuthProvider>
            <CartProvider>
              <RouterProvider router={router} />
            </CartProvider>
          </AuthProvider>
        </DemoSessionProvider>
      </AppServicesProvider>,
    )

    expect(
      await screen.findByRole('button', { name: 'Agregar al carrito' }),
    ).toBeDisabled()
  })
})
