import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setApiAccessToken, clearApiAccessToken } from '../../../api/access-token-store'
import type { ApiCart } from '../../../api/services/cart/contracts'
import type { AuthContextValue } from '../../auth/state'
import { AuthContext } from '../../auth/state/auth-context'
import { CartProvider } from './CartProvider'
import { useCart } from './useCart'

const productId = '65f012345678901234567890'
const initialCart: ApiCart = {
  items: [
    {
      cantidad: 2,
      disponible: true,
      nombreProducto: 'Teclado',
      precioUnitario: 100,
      productoId: productId,
      subtotal: 200,
    },
  ],
  total: 200,
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  })
}

function createAuthContext(
  userId: string | null,
  authMode: 'api' | 'demo',
): AuthContextValue {
  const user = userId
    ? {
        activo: true,
        correo: 'buyer@example.test',
        id: userId,
        rol: 'comprador' as const,
      }
    : null
  return {
    actionStatus: 'idle',
    authMode,
    profileError: null,
    profileStatus: 'ready',
    reloadProfile: () => {},
    register: async () => ({ message: '', ok: true }),
    resendVerificationCode: async () => ({ message: '', ok: true }),
    signIn: async () => ({ message: '', ok: true }),
    signOut: vi.fn(async () => undefined),
    status: 'ready',
    updateProfile: async () => ({ message: '', ok: true }),
    user,
    verifyEmail: async () => ({ message: '', ok: true }),
  }
}

function CartProbe() {
  const cart = useCart()
  const [result, setResult] = useState('')

  const report = async (
    operation: Promise<{ readonly message: string; readonly ok: boolean }>,
  ) => {
    const response = await operation
    setResult(`${response.ok ? 'ok' : 'error'}:${response.message}`)
  }

  return (
    <>
      <span data-testid="cart-status">{cart.status}</span>
      <span data-testid="cart-count">{cart.itemCount}</span>
      <span data-testid="cart-total">{cart.serverCart?.total ?? 'none'}</span>
      <span data-testid="cart-pending">{String(cart.mutationPending)}</span>
      <span data-testid="cart-error">{cart.errorMessage ?? ''}</span>
      <span data-testid="cart-lines">{cart.items.length}</span>
      <button onClick={() => void report(cart.addItem(productId, 1, 10))}>
        Agregar una unidad
      </button>
      <button onClick={() => void report(cart.addItem(productId, 3, 10))}>
        Agregar tres
      </button>
      <button onClick={() => void report(cart.updateQuantity(productId, 4, 10))}>
        Fijar cuatro
      </button>
      <button onClick={() => void report(cart.removeItem(productId))}>
        Eliminar item
      </button>
      <button onClick={() => void report(cart.clear())}>Vaciar todo</button>
      {cart.refresh && <button onClick={() => void report(cart.refresh!())}>Actualizar carrito</button>}
      <output>{result}</output>
    </>
  )
}

interface ProviderOptions {
  readonly authMode?: 'api' | 'demo'
  readonly catalogMode?: 'api' | 'demo'
  readonly userId?: string | null
  readonly responses?: Response[]
}

function renderApiCart({
  authMode = 'api',
  catalogMode = 'api',
  userId = 'user-api-1',
  responses = [jsonResponse(initialCart)],
}: ProviderOptions = {}) {
  setApiAccessToken('cart-bearer', Date.now() + 60_000)

  const requests: {
    readonly input: RequestInfo | URL
    readonly init?: RequestInit
  }[] = []
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ input, init })
    const response = responses.shift()
    if (!response) throw new Error('Falta una respuesta HTTP para la solicitud.')
    return response
  })

  const authContext = createAuthContext(userId, authMode)
  render(
    <AuthContext.Provider value={authContext}>
      <CartProvider catalogMode={catalogMode} mode="api">
        <CartProbe />
      </CartProvider>
    </AuthContext.Provider>,
  )
  return { authContext, requests }
}

afterEach(() => {
  clearApiAccessToken()
  vi.unstubAllGlobals()
})

describe('carrito API', () => {
  it('crea la primera línea con POST y agrega la segunda unidad mediante PUT', async () => {
    const firstCart: ApiCart = {
      items: [{ ...initialCart.items[0]!, cantidad: 1, subtotal: 100 }],
      total: 100,
    }
    const { requests } = renderApiCart({
      responses: [
        jsonResponse({ items: [], total: 0 }),
        jsonResponse(firstCart, 201),
        jsonResponse(initialCart),
      ],
    })
    const user = userEvent.setup()
    const add = screen.getByRole('button', { name: 'Agregar una unidad' })

    expect(await screen.findByText('success')).toBeVisible()
    await user.click(add)
    expect(await screen.findByText('ok:Producto agregado al carrito.')).toBeVisible()
    expect(requests[1]?.input).toBe('/v1/carrito/items')
    expect(requests[1]?.init?.method).toBe('POST')
    expect(requests[1]?.init?.body).toBe(JSON.stringify({ productoId: productId, cantidad: 1 }))
    expect(screen.getByTestId('cart-count')).toHaveTextContent('1')
    expect(screen.getByTestId('cart-total')).toHaveTextContent('100')

    await user.click(add)
    expect(requests[2]?.input).toBe(`/v1/carrito/items/${productId}`)
    expect(requests[2]?.init?.method).toBe('PUT')
    expect(requests[2]?.init?.body).toBe(JSON.stringify({ cantidad: 2 }))
    expect(screen.getByTestId('cart-lines')).toHaveTextContent('1')
    expect(screen.getByTestId('cart-count')).toHaveTextContent('2')
    expect(screen.getByTestId('cart-total')).toHaveTextContent('200')
  })

  it('carga del servidor y suma las unidades existentes al PUT', async () => {
    const updatedCart: ApiCart = {
      items: [{ ...initialCart.items[0]!, cantidad: 5, subtotal: 500 }],
      total: 500,
    }
    const { requests } = renderApiCart({
      responses: [jsonResponse(initialCart), jsonResponse(updatedCart)],
    })
    const user = userEvent.setup()

    expect(await screen.findByTestId('cart-total')).toHaveTextContent('200')
    await user.click(screen.getByRole('button', { name: 'Agregar tres' }))

    expect(await screen.findByText('ok:Producto agregado al carrito.')).toBeVisible()
    expect(requests[1]?.input).toBe(`/v1/carrito/items/${productId}`)
    expect(requests[1]?.init?.body).toBe(JSON.stringify({ cantidad: 5 }))
    expect(requests[1]?.init?.method).toBe('PUT')
    expect(new Headers(requests[1]?.init?.headers).get('Authorization')).toBe(
      'Bearer cart-bearer',
    )
    expect(screen.getByTestId('cart-count')).toHaveTextContent('5')
    expect(screen.getByTestId('cart-total')).toHaveTextContent('500')
  })

  it('manda la cantidad solicitada como total, no como incremento', async () => {
    const updatedCart: ApiCart = {
      items: [{ ...initialCart.items[0]!, cantidad: 4, subtotal: 400 }],
      total: 400,
    }
    const { requests } = renderApiCart({
      responses: [jsonResponse(initialCart), jsonResponse(updatedCart)],
    })
    const user = userEvent.setup()

    await screen.findByTestId('cart-total')
    await user.click(screen.getByRole('button', { name: 'Fijar cuatro' }))

    expect(await screen.findByText('ok:Cantidad actualizada.')).toBeVisible()
    expect(requests[1]?.input).toBe(`/v1/carrito/items/${productId}`)
    expect(requests[1]?.init?.method).toBe('PUT')
    expect(requests[1]?.init?.body).toBe(JSON.stringify({ cantidad: 4 }))
    expect(screen.getByTestId('cart-count')).toHaveTextContent('4')
  })

  it('actualiza el estado usando la respuesta del DELETE item', async () => {
    const emptyCart: ApiCart = { items: [], total: 0 }
    const { requests } = renderApiCart({
      responses: [jsonResponse(initialCart), jsonResponse(emptyCart)],
    })
    const user = userEvent.setup()

    await screen.findByTestId('cart-total')
    await user.click(screen.getByRole('button', { name: 'Eliminar item' }))

    expect(await screen.findByText('ok:Producto eliminado del carrito.')).toBeVisible()
    expect(requests[1]?.input).toBe(`/v1/carrito/items/${productId}`)
    expect(requests[1]?.init?.method).toBe('DELETE')
    expect(screen.getByTestId('cart-count')).toHaveTextContent('0')
    expect(screen.getByTestId('cart-total')).toHaveTextContent('0')
  })

  it('vacía el estado local después de recibir la confirmación 200', async () => {
    const { requests } = renderApiCart({
      responses: [jsonResponse(initialCart), jsonResponse('El carrito se vació correctamente.')],
    })
    const user = userEvent.setup()

    await screen.findByTestId('cart-total')
    await user.click(screen.getByRole('button', { name: 'Vaciar todo' }))

    expect(await screen.findByText('ok:Carrito vaciado.')).toBeVisible()
    expect(requests[1]?.input).toBe('/v1/carrito')
    expect(requests[1]?.init?.method).toBe('DELETE')
    expect(screen.getByTestId('cart-count')).toHaveTextContent('0')
    expect(screen.getByTestId('cart-total')).toHaveTextContent('0')
  })

  it('no llama a la API sin usuario autenticado ni crea carrito visitante', async () => {
    const { requests } = renderApiCart({
      userId: null,
      responses: [],
    })

    expect(await screen.findByTestId('cart-status')).toHaveTextContent(
      'unauthenticated',
    )
    expect(requests).toHaveLength(0)
    expect(screen.getByTestId('cart-count')).toHaveTextContent('0')
  })

  it('bloquea modo API cuando el catálogo es demo', async () => {
    const { requests } = renderApiCart({ catalogMode: 'demo' })

    expect(await screen.findByTestId('cart-status')).toHaveTextContent('error')
    expect(screen.getByText(/VITE_CATALOG_DATA_MODE=api/)).toBeVisible()
    expect(requests).toHaveLength(0)
  })

  it('bloquea modo API cuando la autenticación sigue siendo demo', async () => {
    const { requests } = renderApiCart({ authMode: 'demo' })

    expect(await screen.findByTestId('cart-status')).toHaveTextContent('error')
    expect(screen.getByTestId('cart-error')).toHaveTextContent(
      'VITE_AUTH_MODE=api',
    )
    expect(requests).toHaveLength(0)
  })

  it('conserva el carrito del servidor y muestra el conflicto de stock', async () => {
    const { requests } = renderApiCart({
      responses: [
        jsonResponse(initialCart),
        jsonResponse('Solo hay 3 unidades disponibles.', 409),
        jsonResponse(initialCart),
      ],
    })
    const user = userEvent.setup()

    await screen.findByTestId('cart-total')
    await user.click(screen.getByRole('button', { name: 'Agregar tres' }))

    expect(
      await screen.findByText(
        'error:Solo hay 3 unidades disponibles.',
      ),
    ).toBeVisible()
    expect(screen.getByTestId('cart-count')).toHaveTextContent('2')
    expect(screen.getByTestId('cart-total')).toHaveTextContent('200')
    expect(requests[2]?.input).toBe('/v1/carrito')
    expect(requests[2]?.init?.method).toBe('GET')
  })

  it('sincroniza una línea agregada en otra pestaña antes de reintentar', async () => {
    const { requests } = renderApiCart({
      responses: [
        jsonResponse({ items: [], total: 0 }),
        jsonResponse('El producto ya está en el carrito.', 409),
        jsonResponse(initialCart),
        jsonResponse({
          items: [{ ...initialCart.items[0]!, cantidad: 3, subtotal: 300 }],
          total: 300,
        }),
      ],
    })
    const user = userEvent.setup()
    const add = screen.getByRole('button', { name: 'Agregar una unidad' })

    await screen.findByText('success')
    await user.click(add)
    expect(await screen.findByText('error:El producto ya está en el carrito.')).toBeVisible()
    expect(screen.getByTestId('cart-count')).toHaveTextContent('2')
    expect(requests[2]?.init?.method).toBe('GET')
    expect(requests).toHaveLength(3)

    await user.click(add)
    expect(await screen.findByText('ok:Producto agregado al carrito.')).toBeVisible()
    expect(requests[3]?.init?.method).toBe('PUT')
    expect(requests[3]?.init?.body).toBe(JSON.stringify({ cantidad: 3 }))
  })

  it('permite consultar manualmente si la sincronización tras un 404 falla', async () => {
    const { requests } = renderApiCart({
      responses: [
        jsonResponse(initialCart),
        jsonResponse('El ítem no está en el carrito.', 404),
        jsonResponse('No se pudo consultar.', 500),
        jsonResponse({ items: [], total: 0 }),
      ],
    })
    const user = userEvent.setup()

    await screen.findByText('success')
    await user.click(screen.getByRole('button', { name: 'Fijar cuatro' }))
    expect(await screen.findByText('error:El ítem no está en el carrito.')).toBeVisible()
    expect(screen.getByTestId('cart-count')).toHaveTextContent('2')

    await user.click(screen.getByRole('button', { name: 'Actualizar carrito' }))
    expect(await screen.findByText('ok:Carrito actualizado.')).toBeVisible()
    expect(requests[3]?.input).toBe('/v1/carrito')
    expect(requests[3]?.init?.method).toBe('GET')
    expect(screen.getByTestId('cart-count')).toHaveTextContent('0')
  })

  it('convierte 401 en logout local después del rechazo del servidor', async () => {
    const { authContext } = renderApiCart({
      responses: [jsonResponse('Sesión expirada.', 401)],
    })

    expect(await screen.findByTestId('cart-status')).toHaveTextContent('error')
    expect(authContext.signOut).toHaveBeenCalledOnce()
    expect(screen.getByTestId('cart-error')).toHaveTextContent(/Tu sesión expiró/)
  })
})
