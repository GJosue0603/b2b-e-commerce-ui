import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AppServicesProvider } from '../../../app/services'
import { AuthContext, type AuthContextValue } from '../../auth/state/auth-context'
import { createMockServices } from '../../../mocks/repositories'
import { productos } from '../../../mocks/fixtures/productos'
import { ProductsPage } from './ProductsPage'

describe('paginación de productos', () => {
  it('distribuye 200 productos en páginas de ocho filas y vuelve a la primera al filtrar', async () => {
    const services = createMockServices({ latencyMs: 0 })
    vi.spyOn(services.catalog, 'listManagedProducts').mockResolvedValue(
      Array.from({ length: 200 }, (_, i) => ({ ...productos[0], id: `producto-${i + 1}`, nombre: `Producto ${String(i + 1).padStart(3, '0')}` })),
    )
    const user = userEvent.setup()
    const auth: AuthContextValue = {
      actionStatus: 'idle', authMode: 'demo', profileError: null, profileStatus: 'ready',
      reloadProfile: () => {}, register: async () => ({ ok: false, message: '' }),
      resendVerificationCode: async () => ({ ok: false, message: '' }),
      signIn: async () => ({ ok: false, message: '' }), signOut: async () => {}, status: 'ready',
      updateProfile: async () => ({ ok: false, message: '' }), user: null,
      verifyEmail: async () => ({ ok: false, message: '' }),
    }
    const router = createMemoryRouter([{ path: '*', element: <ProductsPage supervision /> }])
    render(<AuthContext.Provider value={auth}><AppServicesProvider services={services}><RouterProvider router={router} /></AppServicesProvider></AuthContext.Provider>)
    await screen.findByText('Producto 001')
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(9)
    expect(screen.queryByText('Producto 009')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ir a la página siguiente' }))
    expect(screen.getByText('Producto 009')).toBeVisible()
    expect(screen.queryByText('Producto 001')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ir a la página 25' }))
    expect(screen.getByText('Producto 200')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Ir a la página siguiente' })).toBeDisabled()
    await user.type(screen.getByLabelText('Buscar productos'), 'Producto 001')
    expect(screen.getByText('Producto 001')).toBeVisible()
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2)
    expect(screen.getByText('Mostrando 1–1 de 1 productos')).toBeVisible()
  })
})
