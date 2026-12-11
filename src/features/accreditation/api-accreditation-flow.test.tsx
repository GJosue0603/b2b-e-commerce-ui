import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_SESSION_STORAGE_KEY, clearApiAccessToken } from '../../api/access-token-store'
import { renderTestApp } from '../../test/renderApp'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status })
}

function stubFetch(
  handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
) {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
    if (String(input) === '/v1/usuarios/user-api-1') {
      return jsonResponse({
        id: 'user-api-1',
        nombre: 'Usuario',
        apellido1: 'De prueba',
        apellido2: '',
        correo: 'test@example.test',
        telefono: '+50688888888',
        rol: 'COMPRADOR',
        activo: true,
        fechaCreacion: '2026-12-08T00:00:00Z',
        fechaModificacion: null,
      })
    }
    return handler(input, init)
  }))
}

function createToken(role: 'ADMINISTRADOR' | 'COMPRADOR') {
  const encode = (value: string) => btoa(value).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${encode('{"alg":"none"}')}.${encode(JSON.stringify({ activo: true, email: 'test@example.test', exp: Math.floor(Date.now() / 1000) + 60, rol: role, sub: 'user-api-1' }))}.signature`
}

function enableApiSession(role: 'ADMINISTRADOR' | 'COMPRADOR') {
  vi.stubEnv('VITE_AUTH_MODE', 'api')
  vi.stubEnv('VITE_CATALOG_DATA_MODE', 'demo')
  vi.stubEnv('VITE_CART_DATA_MODE', 'demo')
  const token = createToken(role)
  sessionStorage.setItem(API_SESSION_STORAGE_KEY, JSON.stringify({ token, expiresAt: Date.now() + 60_000 }))
  return token
}

afterEach(() => {
  clearApiAccessToken()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('flujo PyME en modo API', () => {
  it('permite crear una solicitud desde el historial y conserva el formulario si la API devuelve un conflicto', async () => {
    const token = enableApiSession('COMPRADOR')
    const request = {
      id: '507f1f77bcf86cd799439011',
      estado: 'Pendiente',
      nombreEmpresa: 'Café de prueba',
      fechaCreacion: '2026-12-08T00:00:00Z',
    }
    const page = { numeroDePagina: 1, cantidadPorPagina: 10 }
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ ...page, cantidadTotalDeItems: 0, items: [], totalDePaginas: 0 }))
      .mockResolvedValueOnce(jsonResponse('El comprador ya tiene una acreditación PYME vigente.', 409))
      .mockResolvedValueOnce(jsonResponse(request, 201))
      .mockResolvedValueOnce(jsonResponse({ ...page, cantidadTotalDeItems: 1, items: [request], totalDePaginas: 1 }))
    stubFetch(fetcher)
    const user = userEvent.setup()
    const { router } = renderTestApp('/acreditacion/estado')

    await screen.findByText('Todavía no tienes solicitudes de acreditación registradas.')
    await user.click(screen.getByRole('button', { name: 'Crear solicitud' }))
    const modal = screen.getByRole('dialog', { name: 'Crear solicitud de acreditación PYME' })
    const dialog = within(modal)
    await user.click(modal)
    expect(modal).toHaveAttribute('open')
    const company = dialog.getByLabelText(/Nombre de la empresa/)
    const identification = dialog.getByLabelText(/Identificación de la empresa/)
    const certificate = dialog.getByLabelText(/Constancia PYME/)
    expect(company).toBeRequired()
    expect(identification).toBeRequired()
    expect(certificate).toBeRequired()
    expect(dialog.queryByRole('button', { name: 'Examinar archivos' })).toBeNull()
    const inputClick = vi.fn()
    certificate.addEventListener('click', inputClick)
    await user.click(dialog.getByText('Constancia PYME'))
    expect(inputClick).not.toHaveBeenCalled()
    const openPicker = vi.spyOn(certificate, 'click')
    await user.click(dialog.getByRole('button', { name: 'Haz clic o arrastra tu archivo aquí' }))
    expect(openPicker).toHaveBeenCalledOnce()
    openPicker.mockRestore()
    certificate.removeEventListener('click', inputClick)
    await user.type(company, request.nombreEmpresa)
    await user.type(identification, '3-101')
    const pdf = new File(['%PDF-demo'], 'constancia.pdf', { type: 'application/pdf' })
    await user.upload(certificate, pdf)
    expect(dialog.queryByRole('button', { name: 'Previsualizar' })).toBeNull()
    await user.click(dialog.getByRole('button', { name: 'Retirar constancia.pdf' }))
    expect(dialog.queryByText(pdf.name)).toBeNull()
    expect(dialog.getByRole('button', { name: 'Haz clic o arrastra tu archivo aquí' })).toHaveFocus()
    await user.upload(certificate, pdf)
    await user.click(dialog.getByRole('checkbox'))
    const submit = dialog.getByRole('button', { name: 'Enviar solicitud de acreditación' })
    await user.click(submit)

    expect(await dialog.findByRole('alert')).toHaveTextContent('El comprador ya tiene una acreditación PYME vigente.')
    expect(company).toHaveValue(request.nombreEmpresa)
    await user.click(submit)

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.getByText('Solicitud registrada')).toBeVisible()
    })
    expect(await screen.findByRole('cell', { name: 'Pendiente' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/acreditacion/estado')
    const [url, options] = fetcher.mock.calls[2]!
    expect(url).toBe('/v1/solicitudes-pyme')
    expect(options?.method).toBe('POST')
    expect(options?.body).toBeInstanceOf(FormData)
    expect(new Headers(options?.headers).get('Authorization')).toBe(`Bearer ${token}`)
  })

  it.each([true, false])('permite aprobar desde el modal con PDF disponible: %s', async (hasPdf) => {
    enableApiSession('ADMINISTRADOR')
    const id = '507f1f77bcf86cd799439011'
    const date = '2026-12-08T00:00:00Z'
    const request = {
      id, nombreEmpresa: 'Nexo Café', identificacionEmpresa: '3-101',
      estado: 'Pendiente', fechaCreacion: date, fechaModificacion: date,
    }
    const approved = { ...request, estado: 'Aprobada' }
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({
        items: [request], cantidadTotalDeItems: 1, numeroDePagina: 1, cantidadPorPagina: 10, totalDePaginas: 1,
      }))
      .mockResolvedValueOnce(jsonResponse(request))
      .mockResolvedValueOnce(hasPdf
        ? new Response('%PDF-demo', { headers: { 'Content-Type': 'application/pdf' } })
        : jsonResponse('No se encontró la constancia PYME.', 404))
      .mockResolvedValueOnce(jsonResponse(approved))
      .mockResolvedValueOnce(jsonResponse({
        items: [approved], cantidadTotalDeItems: 1, numeroDePagina: 1, cantidadPorPagina: 10, totalDePaginas: 1,
      }))
      .mockResolvedValueOnce(jsonResponse(approved))
      .mockResolvedValueOnce(jsonResponse('No se encontró la constancia PYME.', 404))
    stubFetch(fetcher)
    const user = userEvent.setup()
    const { router } = renderTestApp('/admin/acreditaciones')

    await user.click(await screen.findByRole('button', { name: 'Revisar' }))
    const dialog = await screen.findByRole('dialog', { name: 'Expediente de acreditación PYME' })
    expect(await within(dialog).findByText('Nexo Café')).toBeVisible()
    if (hasPdf) {
      expect(await within(dialog).findByRole('button', { name: 'Descargar constancia PDF' })).toBeVisible()
    } else {
      await waitFor(() => expect(fetcher.mock.calls[2]?.[0]).toBe(`/v1/solicitudes-pyme/${id}/constancia`))
      expect(within(dialog).queryByRole('button', { name: 'Descargar constancia PDF' })).toBeNull()
    }
    expect(router.state.location.pathname).toBe('/admin/acreditaciones')

    await user.click(within(dialog).getByRole('button', { name: 'Aceptar' }))
    expect(await within(dialog).findByText('La solicitud fue aprobada correctamente.')).toBeVisible()
    expect(within(dialog).queryByRole('heading', { name: 'Decisión administrativa' })).toBeNull()
    expect(fetcher.mock.calls[3]).toEqual([
      `/v1/solicitudes-pyme/${id}/resolucion`,
      expect.objectContaining({ method: 'PUT', body: '{"estado":"Aprobada"}' }),
    ])

    await user.click(within(dialog).getByRole('button', { name: 'Cerrar expediente' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await screen.findByRole('button', { name: 'Ver ficha' })).toBeVisible()
    expect(screen.getByRole('cell', { name: 'Aprobada' })).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Ver ficha' }))
    expect(await within(dialog).findByText('Aprobada')).toBeVisible()
    expect(within(dialog).getByText('Nexo Café')).toBeVisible()
    expect(within(dialog).queryByRole('heading', { name: 'Decisión administrativa' })).toBeNull()
  })

  it('filtra al elegir el estado y busca en sus páginas al escribir', async () => {
    enableApiSession('ADMINISTRADOR')
    const date = '2026-12-08T00:00:00Z'
    const request = {
      id: '507f1f77bcf86cd799439011',
      nombreEmpresa: 'Nexo Café',
      identificacionEmpresa: '3-101',
      estado: 'Pendiente',
      fechaCreacion: date,
    }
    const other = { ...request, id: '507f1f77bcf86cd799439012', nombreEmpresa: 'Otra empresa' }
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const { searchParams } = new URL(String(input), 'http://localhost')
      const page = Number(searchParams.get('numeroDePagina'))
      const size = Number(searchParams.get('cantidadPorPagina'))
      return jsonResponse({
        items: size === 100 ? [page === 1 ? other : request] : [other],
        cantidadTotalDeItems: size === 100 ? 101 : 1,
        numeroDePagina: page,
        cantidadPorPagina: size,
        totalDePaginas: size === 100 ? 2 : 1,
      })
    })
    stubFetch(fetcher)
    const user = userEvent.setup()
    renderTestApp('/admin/acreditaciones')

    await screen.findByText('Otra empresa')
    const statusFilter = screen.getByRole('button', { name: /Filtrar por estado/ })
    await user.click(statusFilter)
    expect(statusFilter).toHaveAttribute('aria-expanded', 'true')
    await user.keyboard('{Escape}')
    expect(statusFilter).toHaveAttribute('aria-expanded', 'false')
    expect(statusFilter).toHaveFocus()
    await user.click(statusFilter)
    await user.click(screen.getByRole('button', { name: 'Pendiente' }))
    expect(statusFilter).toHaveAccessibleName('Filtrar por estado: Pendiente')
    expect(statusFilter).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(fetcher.mock.calls[1]?.[0]).toContain('estado=Pendiente'))
    await screen.findByText('Otra empresa')
    expect(screen.queryByRole('button', { name: 'Filtrar' })).toBeNull()

    const search = screen.getByRole('searchbox', { name: 'Buscar expediente' })
    await user.type(search, 'cafe')

    expect(await screen.findByText('Nexo Café')).toBeVisible()
    expect(screen.queryByText('Otra empresa')).toBeNull()
    expect(fetcher.mock.calls[3]?.[0]).toContain('estado=Pendiente&numeroDePagina=2')

    await user.clear(search)
    await user.click(screen.getByRole('button', { name: 'Buscar' }))
    expect(await screen.findByText('Otra empresa')).toBeVisible()
    expect(screen.queryByText('Nexo Café')).toBeNull()
  })

  it.each([true, false])('abre el modal de una solicitud pendiente con PDF disponible: %s', async (hasPdf) => {
    const token = enableApiSession('COMPRADOR')
    const request = {
      id: '507f1f77bcf86cd799439011',
      nombreEmpresa: 'Nexo Café',
      identificacionEmpresa: '3-101',
      estado: 'Pendiente',
      fechaCreacion: '2026-12-08T00:00:00Z',
      fechaModificacion: '2026-12-08T00:00:00Z',
    }
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({
        cantidadTotalDeItems: 1, items: [request], numeroDePagina: 1, cantidadPorPagina: 10, totalDePaginas: 1,
      }))
      .mockResolvedValueOnce(jsonResponse(request))
      .mockResolvedValueOnce(hasPdf
        ? new Response('%PDF-demo', { headers: { 'Content-Type': 'application/pdf' } })
        : jsonResponse('No se encontró la constancia PYME.', 404))
    stubFetch(fetcher)
    const user = userEvent.setup()
    renderTestApp('/acreditacion/estado')

    await user.click(await screen.findByRole('button', { name: 'Ver detalle' }))
    const dialog = await screen.findByRole('dialog', { name: 'Detalle de la solicitud' })
    expect(await within(dialog).findByText('Tu solicitud está a la espera de revisión administrativa.')).toBeVisible()

    if (hasPdf) {
      expect(await within(dialog).findByRole('button', { name: 'Descargar constancia PDF' })).toBeVisible()
    } else {
      await waitFor(() => {
        expect(fetcher).toHaveBeenCalledTimes(3)
        expect(within(dialog).queryByText('Comprobando disponibilidad de la constancia…')).toBeNull()
      })
      expect(within(dialog).queryByText('La constancia PDF no está disponible.')).toBeNull()
      expect(within(dialog).queryByRole('button', { name: 'Descargar constancia PDF' })).toBeNull()
    }
    const [url, options] = fetcher.mock.calls[2]!
    expect(url).toBe(`/v1/solicitudes-pyme/${request.id}/constancia`)
    expect(new Headers(options?.headers).get('Authorization')).toBe(`Bearer ${token}`)

    await user.click(within(dialog).getByRole('button', { name: 'Cerrar detalle' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Ver detalle' })).toBeVisible()
  })

  it('abre el historial real desde el navbar del comprador', async () => {
    enableApiSession('COMPRADOR')
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse({ cantidadTotalDeItems: 0, items: [], numeroDePagina: 1, cantidadPorPagina: 10, totalDePaginas: 0 }),
    )
    stubFetch(fetcher)
    const user = userEvent.setup()
    const { router } = renderTestApp('/')

    const navigation = await screen.findByRole('navigation', { name: 'Navegación de la tienda' })
    await user.click(within(navigation).getByRole('link', { name: 'Acreditación PYME' }))

    expect(await screen.findByText('Todavía no tienes solicitudes de acreditación registradas.')).toBeVisible()
    expect(router.state.location.pathname).toBe('/acreditacion/estado')
    expect(fetcher.mock.calls[0]?.[0]).toContain('/v1/solicitudes-pyme?mias=true')
  })

  it('estandariza el historial del comprador con búsqueda de página y filtro de estado del servidor', async () => {
    enableApiSession('COMPRADOR')
    const pending = {
      id: 'case-pending', nombreEmpresa: 'Café Central', identificacionEmpresa: '3-101',
      observaciones: null, estado: 'Pendiente', motivoRechazo: null,
      fechaCreacion: '2026-12-08T00:00:00Z', fechaModificacion: '2026-12-08T00:00:00Z',
    }
    const rejected = { ...pending, id: 'case-rejected', nombreEmpresa: 'Café Norte', estado: 'Rechazada', motivoRechazo: 'Falta un documento.' }
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      const url = new URL(String(input), 'http://localhost')
      const items = url.searchParams.get('estado') === 'Rechazada' ? [rejected] : [pending, rejected]
      return jsonResponse({ items, cantidadTotalDeItems: items.length, numeroDePagina: 1, cantidadPorPagina: 25, totalDePaginas: 1 })
    })
    stubFetch(fetcher)
    const user = userEvent.setup()
    renderTestApp('/acreditacion/estado')

    expect(await screen.findByRole('heading', { name: 'Mi acreditación PYME' })).toBeVisible()
    expect(await screen.findByRole('table', { name: 'Historial de mis solicitudes PYME' })).toBeVisible()
    expect(screen.getByRole('columnheader', { name: 'Fecha de creación' })).toBeVisible()
    const search = screen.getByRole('searchbox', { name: 'Buscar en esta página' })
    await user.type(search, 'CAFE')
    expect(await screen.findByText('Café Central')).toBeVisible()
    expect(screen.getByText('Café Norte')).toBeVisible()
    await user.clear(search)
    await user.click(screen.getByRole('button', { name: 'Estado de solicitud Todos los estados' }))
    await user.click(screen.getByRole('option', { name: 'Rechazada' }))

    expect(await screen.findByText('Falta un documento.')).toBeVisible()
    expect(fetcher.mock.calls[1]?.[0]).toContain('estado=Rechazada')
    expect(fetcher.mock.calls[1]?.[0]).toContain('cantidadPorPagina=25')
  })

  it('envía la solicitud multipart y continúa al historial real', async () => {
    const token = enableApiSession('COMPRADOR')
    const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = []
    const responses = [
      jsonResponse({ id: '507f1f77bcf86cd799439011', estado: 'Pendiente', fechaCreacion: '2026-12-08T00:00:00Z' }, 201),
      jsonResponse({ cantidadTotalDeItems: 1, items: [], numeroDePagina: 1, cantidadPorPagina: 10, totalDePaginas: 1 }),
    ]
    stubFetch(async (input: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ input, init })
      return responses.shift() ?? jsonResponse('Sin respuesta', 500)
    })
    const user = userEvent.setup()
    const { router } = renderTestApp('/acreditacion/solicitar')

    await user.type(await screen.findByLabelText(/Nombre de la empresa/), 'Nexo Café')
    await user.type(screen.getByLabelText(/Identificación de la empresa/), '3-101')
    await user.upload(screen.getByLabelText(/Constancia PYME/), new File(['%PDF-demo'], 'constancia.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Enviar solicitud de acreditación' }))

    await waitFor(() => expect(router.state.location.pathname).toBe('/acreditacion/estado'))
    const create = requests[0]!
    expect(create.input).toBe('/v1/solicitudes-pyme')
    expect(create.init?.body).toBeInstanceOf(FormData)
    expect(new Headers(create.init?.headers).get('Authorization')).toBe(`Bearer ${token}`)
    expect(new Headers(create.init?.headers).has('Content-Type')).toBe(false)
  })

  it('exige motivo antes de rechazar y usa la respuesta del PUT', async () => {
    const token = enableApiSession('ADMINISTRADOR')
    const request = { id: '507f1f77bcf86cd799439011', nombreEmpresa: 'Nexo Café', identificacionEmpresa: '3-101', observaciones: null, estado: 'Pendiente', motivoRechazo: null, fechaCreacion: '2026-12-08T00:00:00Z', fechaModificacion: '2026-12-08T00:00:00Z' }
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse(request))
      .mockResolvedValueOnce(jsonResponse('No se encontró la constancia PYME.', 404))
      .mockResolvedValueOnce(jsonResponse({ ...request, estado: 'Rechazada', motivoRechazo: 'Documento vencido' }))
    stubFetch(fetcher)
    const user = userEvent.setup()
    renderTestApp(`/admin/acreditaciones/${request.id}`)

    await user.click(await screen.findByRole('button', { name: 'Rechazar' }))
    expect(screen.getByText('El motivo de rechazo es obligatorio.')).toBeVisible()
    expect(fetcher).toHaveBeenCalledTimes(2)
    await user.type(screen.getByLabelText(/Motivo de rechazo/), 'Documento vencido')
    await user.click(screen.getByRole('button', { name: 'Rechazar' }))

    expect(await screen.findByText('La solicitud fue rechazada correctamente.')).toBeVisible()
    const [, init] = fetcher.mock.calls[2]!
    expect(init?.body).toBe('{"estado":"Rechazada","motivoRechazo":"Documento vencido"}')
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${token}`)
  })
})
