import { describe, expect, it, vi } from 'vitest'
import type { ApiUser } from '../contracts/users'
import { ApiClient } from '../http-client'
import { createUsersApi } from './users'

const profile: ApiUser = {
  id: 'u/123',
  nombre: 'Lucía',
  apellido1: 'Vargas',
  apellido2: 'Mora',
  correo: 'lucia@example.test',
  telefono: '+50688887777',
  rol: 'COMPRADOR',
  activo: true,
  fechaCreacion: '2026-01-01T00:00:00Z',
  fechaModificacion: '2026-02-01T00:00:00Z',
}

describe('servicio HTTP de usuarios', () => {
  it('consulta el usuario por ID codificado y actualiza el perfil propio sin datos de identidad', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify(profile), { headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify(profile), { headers: { 'Content-Type': 'application/json' } }))
    const api = createUsersApi(new ApiClient({
      baseUrl: '/v1',
      fetcher,
      getAccessToken: () => 'session-token',
    }))

    await api.getUserById('u/123')
    await api.updateProfile({
      nombre: 'Lucía',
      apellido1: 'Vargas',
      apellido2: 'Mora',
      telefono: '+50688887777',
    })

    expect(fetcher.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['/v1/usuarios/u%2F123', 'GET'],
      ['/v1/usuarios/perfil', 'PUT'],
    ])
    expect(fetcher.mock.calls.map(([, init]) => new Headers(init?.headers).get('Authorization')))
      .toEqual(['Bearer session-token', 'Bearer session-token'])
    expect(JSON.parse(String(fetcher.mock.calls[1]?.[1]?.body))).toEqual({
      nombre: 'Lucía',
      apellido1: 'Vargas',
      apellido2: 'Mora',
      telefono: '+50688887777',
    })
  })
})
