import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppServicesProvider } from '../../../app/services'
import { createMockServices } from '../../../mocks/repositories'
import { renderTestApp } from '../../../test/renderApp'
import { CatalogPage } from './CatalogPage'

function renderCatalog(initialEntry = '/catalogo', services = createMockServices({ latencyMs: 0 })) {
  const router = createMemoryRouter(
    [{ path: '/catalogo', element: <CatalogPage /> }],
    { initialEntries: [initialEntry] },
  )

  render(
    <AppServicesProvider services={services}>
      <RouterProvider router={router} />
    </AppServicesProvider>,
  )
  return router
}

describe('CatalogPage', () => {
  it('muestra contador, cinco productos sin paginación', async () => {
    renderCatalog()

    expect(await screen.findAllByRole('article')).toHaveLength(5)
    expect(screen.getByText('Mostrando 5 productos')).toBeVisible()
    expect(
      screen.queryByRole('navigation', { name: 'Paginación del catálogo' }),
    ).toBeNull()
  })

  it('combina filtros desde la UI y actualiza la URL', async () => {
    const user = userEvent.setup()
    const router = renderCatalog()
    const availability = (await screen.findAllByLabelText('Disponibilidad'))[0]
    if (!availability) throw new Error('No se encontró el filtro de disponibilidad.')

    await user.selectOptions(availability, 'out-of-stock')

    expect(await screen.findByText('Mostrando 1 producto')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Monitor de 27 pulgadas' })).toBeVisible()
    expect(router.state.location.search).toContain(
      'disponibilidad=out-of-stock',
    )
  })

  it('conserva la búsqueda al paginar', async () => {
    const user = userEvent.setup()
    const services = createMockServices({ latencyMs: 0 })
    const products = await services.catalog.listProducts()
    const extra = products.slice(0, 2).map((product) => ({ ...product, id: product.id + '-extra' }))
    const router = renderCatalog('/catalogo?q=o', {
      ...services,
      catalog: { ...services.catalog, listProducts: async () => [...products, ...extra] },
    })
    expect(await screen.findAllByRole('article')).toHaveLength(6)

    await user.click(screen.getByRole('button', { name: 'Ir a la página 2' }))

    expect(router.state.location.search).toContain('q=o')
    expect(router.state.location.search).toContain('pagina=2')
    expect(await screen.findAllByRole('article')).toHaveLength(1)
  })

  it('muestra empty state para una búsqueda sin resultados', async () => {
    renderCatalog('/catalogo?q=producto-inexistente')

    expect(
      await screen.findByRole('heading', { name: 'No encontramos productos' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Limpiar filtros' })).toBeEnabled()
  })

  it('abre los filtros móviles en un drawer dialog', async () => {
    const user = userEvent.setup()
    renderCatalog()
    await screen.findByText('Mostrando 5 productos')

    await user.click(screen.getByRole('button', { name: 'Filtros' }))

    expect(
      screen.getByRole('dialog', { name: 'Filtrar productos' }),
    ).toBeVisible()
  })

  it('permite quitar un filtro activo desde su chip', async () => {
    const user = userEvent.setup()
    const router = renderCatalog('/catalogo?q=teclado')
    await screen.findByText('Mostrando 1 producto')

    await user.click(
      screen.getByRole('button', { name: 'Quitar filtro Búsqueda: teclado' }),
    )

    expect(await screen.findByText('Mostrando 5 productos')).toBeVisible()
    expect(router.state.location.search).not.toContain('q=')
  })

  it('agrega desde la card y actualiza el contador compartido del Header', async () => {
    const user = userEvent.setup()
    renderTestApp('/catalogo')
    expect(
      await screen.findByRole('link', { name: 'Carrito, 0 productos' }),
    ).toBeVisible()

    const addButtons = await screen.findAllByRole('button', {
      name: 'Agregar al carrito',
    })
    const firstButton = addButtons[0]
    if (!firstButton) throw new Error('No se encontró un producto disponible.')
    await user.click(firstButton)

    expect(
      screen.getByRole('link', { name: 'Carrito, 1 producto' }),
    ).toBeVisible()

    const quantityButton = screen.getByRole('button', {
      name: /Aumentar cantidad de/,
    })
    await user.click(quantityButton)
    expect(
      screen.getByRole('link', { name: 'Carrito, 2 productos' }),
    ).toBeVisible()
  })
})
