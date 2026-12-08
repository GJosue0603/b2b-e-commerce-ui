import { describe, expect, it, vi } from 'vitest'
import { ApiClient } from '../../http-client'
import { createPymeApi } from './pyme-api'

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' }, status })
}

describe('pymeApi', () => {
  it('crea la solicitud multipart con los nombres del contrato .NET', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse({ id: 'abc', estado: 'Pendiente', fechaCreacion: '2026-12-08T00:00:00Z' }, 201))
    const api = createPymeApi(new ApiClient({ fetcher }))
    const file = new File(['%PDF-demo'], 'constancia.pdf', { type: 'application/pdf' })

    await api.create({ nombreEmpresa: 'Nexo', identificacionEmpresa: '3-101', observaciones: 'Revisar', constancia: file })

    const body = fetcher.mock.calls[0]?.[1]?.body
    expect(body).toBeInstanceOf(FormData)
    const form = body as FormData
    expect(form.get('nombreEmpresa')).toBe('Nexo')
    expect(form.get('identificacionEmpresa')).toBe('3-101')
    expect(form.get('observaciones')).toBe('Revisar')
    expect(form.get('constancia')).toBe(file)
  })

  it('aplica filtros y resolución usando los valores de enum con mayúscula', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ cantidadTotalDeItems: 0, items: [], numeroDePagina: 2, cantidadPorPagina: 10, totalDePaginas: 0 }))
      .mockResolvedValueOnce(jsonResponse({ id: 'abc', estado: 'Rechazada' }))
    const api = createPymeApi(new ApiClient({ fetcher }))

    await api.list({ mias: false, estado: 'Pendiente', numeroDePagina: 2, cantidadPorPagina: 10 })
    await api.resolve('abc', { estado: 'Rechazada', motivoRechazo: 'Documento inválido' })

    expect(fetcher.mock.calls[0]?.[0]).toBe('/v1/solicitudes-pyme?mias=false&estado=Pendiente&numeroDePagina=2&cantidadPorPagina=10')
    expect(fetcher.mock.calls[1]?.[1]?.body).toBe('{"estado":"Rechazada","motivoRechazo":"Documento inválido"}')
  })
})
