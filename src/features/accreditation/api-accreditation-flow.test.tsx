import { screen, waitFor } from '@testing-library/react'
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
