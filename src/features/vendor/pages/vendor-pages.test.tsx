import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderTestApp } from '../../../test/renderApp'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('gestión de catálogo del Vendedor', () => {
  it.each([
    ['/vendedor/productos', 'seller', 'Productos e inventario', 'Gestión comercial'],
    ['/vendedor/productos/nuevo', 'seller', 'Nuevo producto', 'Catálogo compartido'],
    ['/admin/productos', 'administrator', 'Supervisión de productos', 'Supervisión administrativa'],
  ] as const)(
    'muestra %s sin rótulos sobre el título',
    async (path, scenario, heading, removedLabel) => {
      renderTestApp(path, scenario)

      expect(await screen.findByRole('heading', { name: heading })).toBeVisible()
      expect(screen.queryByText(removedLabel)).toBeNull()
    },
  )

  it('crea un producto y lo refleja en listado y catálogo público sin recargar', async () => {
    const user = userEvent.setup()
    const { router } = renderTestApp('/vendedor/productos/nuevo', 'seller')

    await screen.findByRole('dialog')
    expect(screen.getByRole('heading', { name: 'Nuevo producto' })).toBeVisible()
    await user.type(screen.getByLabelText('Nombre*'), 'Base USB-C Demo')
    await user.selectOptions(screen.getByLabelText('Categoría*'), 'demo-categoria-accesorios-oficina')
    await user.type(screen.getByLabelText('Descripción*'), 'Base creada desde la gestión demostrativa.')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Precio regular (₡)*'), '25000')
    await user.type(screen.getByLabelText('Precio PYME (₡)*'), '22500')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('heading', { name: 'Existencias iniciales' })).toBeVisible()
    await user.type(screen.getByLabelText('Existencias iniciales*'), '8')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('URL o recurso local*'), '/images/demo/base-usb.webp')
    await user.click(screen.getByRole('button', { name: 'Crear producto' }))

    expect(await screen.findByText('Base USB-C Demo')).toBeVisible()
    expect(router.state.location.pathname).toBe('/vendedor/productos')

    await router.navigate('/catalogo')
    await screen.findByRole('heading', { name: 'Catálogo de Tecnología' })
    expect(await screen.findByText('Base USB-C Demo')).toBeVisible()
  })

  it('combina búsqueda y filtros y muestra empty state', async () => {
    const user = userEvent.setup()
    renderTestApp('/vendedor/productos', 'seller')

    await screen.findByText('Teclado mecánico inalámbrico')
    await user.type(screen.getByLabelText('Buscar productos'), 'resultado inexistente')
    expect(await screen.findByRole('heading', { name: 'No hay productos que coincidan' })).toBeVisible()
  })

  it('edita un producto en un modal por pasos sin abandonar el listado', async () => {
    const user = userEvent.setup()
    const { router } = renderTestApp('/vendedor/productos', 'seller')

    await screen.findByText('Teclado mecánico inalámbrico')
    const firstEditButton = screen.getAllByRole('button', { name: 'Editar' }).at(0)
    if (!firstEditButton) throw new Error('No se encontró una acción de edición.')
    await user.click(firstEditButton)

    expect(screen.getByRole('dialog')).toBeVisible()
    expect(screen.getByRole('heading', { name: /Editar producto:/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Información general' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/vendedor/productos')

    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('heading', { name: 'Estructura de precios' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('heading', { name: 'Visibilidad y catálogo' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(screen.getByRole('heading', { name: 'Estructura de precios' })).toBeVisible()
  })

  it('abre la creación de productos en el mismo listado mediante un modal por pasos', async () => {
    const user = userEvent.setup()
    const { router } = renderTestApp('/vendedor/productos', 'seller')

    await screen.findByText('Teclado mecánico inalámbrico')
    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }))

    expect(screen.getByRole('dialog')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Nuevo producto' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Información general' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/vendedor/productos')
  })

  it('permite editar y desactivar productos desde administración', async () => {
    renderTestApp('/admin/productos', 'administrator')

    await screen.findByRole('heading', { name: 'Supervisión de productos' })
    expect(screen.getByRole('button', { name: 'Nuevo producto' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Supervisión de productos' }).parentElement?.parentElement).toContainElement(screen.getByRole('button', { name: 'Nuevo producto' }))
    const [edit] = await screen.findAllByRole('button', { name: 'Editar' })
    if (!edit) throw new Error('Falta la acción de editar')
    expect(screen.getAllByRole('button', { name: 'Desactivar' }).length).toBeGreaterThan(0)
    await userEvent.click(edit)
    expect(await screen.findByRole('heading', { name: /Editar producto:/ })).toBeVisible()
  })

  it('abre y cierra el asistente de creación desde supervisión administrativa', async () => {
    const user = userEvent.setup()
    renderTestApp('/admin/productos', 'administrator')
    await screen.findByRole('heading', { name: 'Supervisión de productos' })
    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }))
    expect(await screen.findByRole('dialog')).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Información general' })).toBeVisible()
    await user.type(screen.getByLabelText('Nombre*'), 'Producto administrativo')
    await user.selectOptions(screen.getByLabelText('Categoría*'), 'demo-categoria-accesorios-oficina')
    await user.type(screen.getByLabelText('Descripción*'), 'Descripción para la prueba')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('heading', { name: 'Estructura de precios' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cerrar diálogo' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('envía el contrato exacto en API y asocia imágenes al ID creado', async () => {
    const user = userEvent.setup()
    vi.stubEnv('VITE_API_BASE_URL', '/v1')
    vi.stubEnv('VITE_CATALOG_DATA_MODE', 'api')
    vi.stubEnv('VITE_AUTH_MODE', 'demo')
    vi.stubEnv('VITE_CART_DATA_MODE', 'demo')
    const category = { id: '507f1f77bcf86cd799439012', nombre: 'Accesorios API', descripcion: 'Activa' }
    const calls: Array<{ path: string; init?: RequestInit }> = []
    let imageAttempts = 0
    const fetcher = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = new URL(String(input), 'http://localhost').pathname
      calls.push({ path, init })
      if (path === '/v1/categorias') return new Response(JSON.stringify({ cantidadTotalDeItems: 1, items: [category], numeroDePagina: 1, cantidadPorPagina: 100, totalDePaginas: 1 }), { headers: { 'Content-Type': 'application/json' } })
      if (path === '/v1/productos' && init?.method === 'POST') return new Response(JSON.stringify({ id: '507f1f77bcf86cd799439099' }), { status: 201, headers: { 'Content-Type': 'application/json' } })
      if (path.endsWith('/imagenes')) {
        imageAttempts += 1
        if (imageAttempts === 1) return new Response('Error', { status: 500 })
        return new Response('[]', { headers: { 'Content-Type': 'application/json' } })
      }
      return new Response(JSON.stringify({ cantidadTotalDeItems: 0, items: [], numeroDePagina: 1, cantidadPorPagina: 8, totalDePaginas: 0 }), { headers: { 'Content-Type': 'application/json' } })
    })
    renderTestApp('/admin/productos', 'administrator')
    await screen.findByRole('heading', { name: 'Supervisión de productos' })
    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }))
    await screen.findByRole('option', { name: 'Accesorios API' })
    await user.type(screen.getByLabelText('Nombre*'), 'Soporte API')
    await user.selectOptions(screen.getByLabelText('Categoría*'), category.id)
    await user.type(screen.getByLabelText('Descripción*'), 'Soporte para equipos')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.type(screen.getByLabelText('Precio regular (₡)*'), '12000')
    await user.type(screen.getByLabelText('Precio PYME (₡)*'), '10000')
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('heading', { name: 'Existencias iniciales' })).toBeVisible()
    await user.type(screen.getByLabelText('Existencias iniciales*'), '4')
    await user.keyboard('{Enter}')
    expect(calls.filter(({ path, init }) => path === '/v1/productos' && init?.method === 'POST')).toHaveLength(0)
    expect(screen.getByRole('heading', { name: 'Existencias iniciales' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    const image = new File(['imagen'], 'soporte.webp', { type: 'image/webp' })
    expect(screen.getByRole('button', { name: 'Crear producto' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Seleccionar imágenes' }))
    await user.upload(screen.getByLabelText('Archivos de imagen del producto'), image)
    expect(screen.getByText(/soporte.webp/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Crear producto' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Crear producto' }))
    expect(await screen.findByText(/El producto se creó, pero las imágenes quedaron pendientes/)).toBeVisible()
    expect(screen.queryByText('El producto se creó correctamente.')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Crear producto' }))
    expect(await screen.findByText('El producto se creó correctamente.')).toBeVisible()
    expect(calls.filter(({ path, init }) => path === '/v1/productos' && init?.method === 'POST')).toHaveLength(1)
    const createCall = calls.find(({ path, init }) => path === '/v1/productos' && init?.method === 'POST')
    expect(JSON.parse(String(createCall?.init?.body))).toEqual({
      categoriaId: category.id,
      descripcion: 'Soporte para equipos',
      existencias: 4,
      nombre: 'Soporte API',
      precioPyme: 10000,
      precioRegular: 12000,
    })
    const imageCall = calls.find(({ path }) => path.endsWith('/imagenes'))
    expect(imageCall?.path).toBe('/v1/productos/507f1f77bcf86cd799439099/imagenes')
    expect(imageCall?.init?.body).toBeInstanceOf(FormData)
    expect((imageCall?.init?.body as FormData).getAll('imagenes')).toHaveLength(1)
    expect((imageCall?.init?.headers as Headers).get('Content-Type')).toBeNull()
    expect(fetcher).toHaveBeenCalled()
  })

  it('mantiene bloqueada la creación si falla la carga de categorías y permite reintentar', async () => {
    const user = userEvent.setup()
    vi.stubEnv('VITE_API_BASE_URL', '/v1')
    vi.stubEnv('VITE_CATALOG_DATA_MODE', 'api')
    vi.stubEnv('VITE_AUTH_MODE', 'demo')
    vi.stubEnv('VITE_CART_DATA_MODE', 'demo')
    let categoryAttempts = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = new URL(String(input), 'http://localhost').pathname
      if (path === '/v1/categorias') {
        categoryAttempts += 1
        if (categoryAttempts === 2) return new Response('Error', { status: 503 })
        return new Response(JSON.stringify({ cantidadTotalDeItems: 1, items: [{ id: '507f1f77bcf86cd799439012', nombre: 'Accesorios API', descripcion: 'Activa' }], numeroDePagina: 1, cantidadPorPagina: 100, totalDePaginas: 1 }), { headers: { 'Content-Type': 'application/json' } })
      }
      return new Response(JSON.stringify({ cantidadTotalDeItems: 0, items: [], numeroDePagina: 1, cantidadPorPagina: 8, totalDePaginas: 0 }), { headers: { 'Content-Type': 'application/json' } })
    })
    renderTestApp('/admin/productos', 'administrator')
    await screen.findByRole('heading', { name: 'Supervisión de productos' })
    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }))
    expect(await screen.findByText('No se pudieron cargar las categorías')).toBeVisible()
    expect(screen.getByLabelText('Categoría*')).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Reintentar carga de categorías' }))
    expect(await screen.findByRole('option', { name: 'Accesorios API' })).toBeVisible()
    expect(screen.getByLabelText('Categoría*')).toBeEnabled()
    expect(categoryAttempts).toBe(3)
  })

  it('reserva la gestión de categorías al área administrativa', async () => {
    renderTestApp('/admin/categorias', 'administrator')

    expect(await screen.findByRole('heading', { name: 'Categorías de productos' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Nueva categoría' })).toBeVisible()
  })

  it.each([
    ['/admin/productos', 'administrator', true],
    ['/vendedor/productos', 'seller', false],
  ] as const)('gestiona productos con API en %s según los precios disponibles', async (path, role, hasPrices) => {
    const user = userEvent.setup()
    vi.stubEnv('VITE_API_BASE_URL', '/v1')
    vi.stubEnv('VITE_CATALOG_DATA_MODE', 'api')
    vi.stubEnv('VITE_AUTH_MODE', 'demo')
    vi.stubEnv('VITE_CART_DATA_MODE', 'demo')

    const category = {
      id: '507f1f77bcf86cd799439012',
      nombre: 'Categoría académica API',
      descripcion: 'Categoría devuelta por la API',
    }
    const product = {
      id: '507f1f77bcf86cd799439011',
      nombre: 'Producto académico API',
      descripcion: 'Producto devuelto por la API',
      categoria: category,
      precioAplicable: 10000,
      ...(hasPrices ? { precioRegular: 10000, precioPyme: 8500 } : {}),
      existencias: 3,
      disponible: true,
      imagenes: [{ id: '507f1f77bcf86cd799439014', url: '/images/api/producto.jpg' }],
      activo: true,
    }
    const fetcher = vi.spyOn(globalThis, 'fetch').mockImplementation(
      async (input) => {
        const path = new URL(String(input), 'http://localhost').pathname
        const items = path === '/v1/productos' ? [product] : [category]
        return new Response(
          JSON.stringify({
            cantidadTotalDeItems: items.length,
            items,
            numeroDePagina: 1,
            cantidadPorPagina: 100,
            totalDePaginas: 1,
          }),
          { headers: { 'Content-Type': 'application/json' } },
        )
      },
    )
    const { router } = renderTestApp(path, role)

    expect(await screen.findByText('Producto académico API')).toBeVisible()
    if (role === 'administrator') {
      expect(screen.getByRole('link', { name: product.nombre })).toHaveAttribute('href', `/producto/${product.id}`)
    }
    expect(screen.queryByText('Teclado mecánico inalámbrico')).toBeNull()
    expect(screen.getByRole('button', { name: 'Nuevo producto' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Editar' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Desactivar' })).toBeVisible()
    if (hasPrices) {
      expect(screen.getByText('₡10.000')).toBeVisible()
      expect(screen.getByText('₡8.500')).toBeVisible()
    } else {
      expect(screen.getAllByText('—')).toHaveLength(2)
    }
    expect(
      fetcher.mock.calls.some(
        ([input]) =>
          new URL(String(input), 'http://localhost').searchParams.get('gestion') === 'true',
      ),
    ).toBe(true)

    await user.click(screen.getByRole('button', { name: 'Editar' }))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    if (hasPrices) {
      const regular = screen.getByLabelText('Precio regular (₡)*')
      const pyme = screen.getByLabelText('Precio PYME (₡)*')
      const discount = screen.getByLabelText('Descuento PYME (%)')
      expect(regular).toHaveValue(10000)
      expect(pyme).toHaveValue(8500)
      expect(discount).toHaveValue(15)
      await user.clear(pyme)
      await user.type(pyme, '8000')
      expect(discount).toHaveValue(20)
      await user.clear(discount)
      await user.type(discount, '-5')
      await user.click(screen.getByRole('button', { name: 'Siguiente' }))
      expect(screen.getByText(/El descuento debe ser mayor/)).toBeVisible()
      expect(pyme).toHaveValue(null)
      await user.clear(discount)
      await user.type(discount, '10')
      expect(pyme).toHaveValue(9000)
      await user.clear(regular)
      await user.type(regular, '11000')
      expect(pyme).toHaveValue(9900)
    }
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(screen.getByRole('img', { name: 'Imagen actual' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Retirar' })).toBeVisible()
    const saveButton = screen.getByRole('button', { name: 'Guardar cambios' })
    if (hasPrices) {
      const image = new File(['imagen'], 'nueva.webp', { type: 'image/webp' })
      await user.upload(screen.getByLabelText('Archivos de imagen del producto'), image)
      expect(screen.getByText(/nueva.webp/)).toBeVisible()
      expect(fetcher.mock.calls.some(([, init]) => init?.method === 'PUT' || init?.method === 'POST')).toBe(false)
      await user.click(saveButton)
      expect(await screen.findByText('Los cambios del producto se guardaron correctamente.')).toBeVisible()
      const update = fetcher.mock.calls.find(([, init]) => init?.method === 'PUT')
      expect(JSON.parse(String(update?.[1]?.body))).toMatchObject({
        precioRegular: 11000, precioPyme: 9900, existencias: null,
      })
      return
    }
    expect(saveButton).toBeDisabled()
    await user.click(saveButton)
    expect(fetcher.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false)

    await router.navigate('/vendedor/productos')
    await user.click(screen.getByRole('button', { name: 'Nuevo producto' }))
    expect(await screen.findByRole('heading', { name: 'Nuevo producto' })).toBeVisible()
    expect(screen.getByLabelText('Nombre*')).toBeVisible()
    expect(await screen.findByRole('option', { name: 'Categoría académica API' })).toBeVisible()
  })
})
