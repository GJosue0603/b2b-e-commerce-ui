import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { clearApiAccessToken } from '../../../api/access-token-store'
import { enableApiOrdersSession, installOrderFetch, jsonApiResponse } from '../../../test/apiOrders'
import { renderTestApp } from '../../../test/renderApp'

afterEach(() => {
  clearApiAccessToken()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('protege la cuenta propia y confirma la inactivación y reactivación de otra cuenta', async () => {
  enableApiOrdersSession('ADMINISTRADOR')
  const account = {
    id: 'buyer', nombre: 'Ana', apellido1: 'García', apellido2: '', correo: 'ana@example.test',
    telefono: '88888888', rol: 'COMPRADOR', activo: true, fechaCreacion: '2026-10-01T10:00:00Z',
  }
  const admin = { ...account, id: 'user-api-1', rol: 'ADMINISTRADOR', nombre: 'Admin' }
  const changes: boolean[] = []
  installOrderFetch(async (input, init) => {
    if (String(input) === '/v1/usuarios/buyer/estado' && init?.method === 'PUT') {
      account.activo = JSON.parse(String(init.body)).activo
      changes.push(account.activo)
      return jsonApiResponse(account)
    }
    return jsonApiResponse({
      items: [admin, account], cantidadTotalDeItems: 2, totalDePaginas: 1,
      numeroDePagina: 1, cantidadPorPagina: 8,
    })
  })
  const user = userEvent.setup()
  renderTestApp('/admin/usuarios')
  for (const name of ['Inactivar', 'Activar']) {
    await user.click(await screen.findByRole('button', { name }))
    const dialog = await screen.findByRole('dialog')
    expect(changes).toHaveLength(name === 'Inactivar' ? 0 : 1)
    await user.click(within(dialog).getByRole('button', { name }))
  }
  expect(await screen.findByRole('button', { name: 'Inactivar' })).toBeVisible()
  expect(changes).toEqual([false, true])
})
