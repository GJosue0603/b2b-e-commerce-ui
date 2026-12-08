import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { API_SESSION_STORAGE_KEY, clearApiAccessToken } from '../../api/access-token-store'
import { renderTestApp } from '../../test/renderApp'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status })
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
    vi.stubGlobal('fetch', fetcher)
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
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    const { router } = renderTestApp('/')

    const navigation = await screen.findByRole('navigation', { name: 'Navegación de la tienda' })
    await user.click(within(navigation).getByRole('link', { name: 'Acreditación PYME' }))

    expect(await screen.findByText('Todavía no tienes solicitudes de acreditación registradas.')).toBeVisible()
    expect(router.state.location.pathname).toBe('/acreditacion/estado')
    expect(fetcher.mock.calls[0]?.[0]).toContain('/v1/solicitudes-pyme?mias=true')
  })

  it('envía la solicitud multipart y continúa al historial real', async () => {
    const token = enableApiSession('COMPRADOR')
    const requests: Array<{ input: RequestInfo | URL; init?: RequestInit }> = []
    const responses = [
      jsonResponse({ id: '507f1f77bcf86cd799439011', estado: 'Pendiente', fechaCreacion: '2026-12-08T00:00:00Z' }, 201),
      jsonResponse({ cantidadTotalDeItems: 1, items: [], numeroDePagina: 1, cantidadPorPagina: 10, totalDePaginas: 1 }),
    ]
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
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
      .mockResolvedValueOnce(jsonResponse({ ...request, estado: 'Rechazada', motivoRechazo: 'Documento vencido' }))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    renderTestApp(`/admin/acreditaciones/${request.id}`)

    await user.click(await screen.findByRole('button', { name: 'Rechazar solicitud' }))
    expect(screen.getByText('El motivo de rechazo es obligatorio.')).toBeVisible()
    expect(fetcher).toHaveBeenCalledTimes(1)
    await user.type(screen.getByLabelText(/Motivo de rechazo/), 'Documento vencido')
    await user.click(screen.getByRole('button', { name: 'Rechazar solicitud' }))

    expect(await screen.findByText('La solicitud fue rechazada correctamente.')).toBeVisible()
    const [, init] = fetcher.mock.calls[1]!
    expect(init?.body).toBe('{"estado":"Rechazada","motivoRechazo":"Documento vencido"}')
    expect(new Headers(init?.headers).get('Authorization')).toBe(`Bearer ${token}`)
  })
})
