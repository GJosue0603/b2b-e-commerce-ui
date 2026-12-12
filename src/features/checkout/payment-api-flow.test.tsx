import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { API_SESSION_STORAGE_KEY, clearApiAccessToken, setApiAccessToken } from '../../api/access-token-store'
import { AuthContext, type AuthContextValue } from '../auth/state/auth-context'
import { CartContext, type CartContextValue } from '../cart/state/cart-context'
import { CheckoutPage } from './pages/CheckoutPage'
import { PaymentResultPage } from './pages/PaymentResultPage'
import {
  clearPaymentAttempt,
  readPaymentAttempt,
  savePaymentAttempt,
} from './payment-attempt'
import type { ApiPaymentCaptured, ApiPaymentCreated } from '../../api/contracts/payments'

const { redirectMock } = vi.hoisted(() => ({ redirectMock: vi.fn() }))

vi.mock('./paypal-redirect', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./paypal-redirect')>()
  return { ...actual, redirectToPayPalApproval: redirectMock }
})

vi.mock('../cart/hooks/useCartProducts', () => ({
  useCartProducts: () => ({
    status: 'success',
    data: [{ id: 'product-1', imagenUrl: '/images/monitor.jpg' }],
  }),
}))

const userId = 'buyer-api-1'
const idempotencyKey = 'c3c8cd60-23b0-4d37-a657-9710b91b2184'
const paymentCreated: ApiPaymentCreated = {
  pagoId: 'pago-api-1',
  estado: 'pendiente',
  montoCrc: 15000,
  montoUsd: 29.25,
  colonesPorDolar: 512.82,
  fechaTipoDeCambio: '2026-12-11T00:00:00Z',
  fuenteTipoDeCambio: 'Hacienda',
  urlAprobacionPayPal: 'https://www.sandbox.paypal.com/checkoutnow?token=paypal-token',
}
const paymentCaptured: ApiPaymentCaptured = {
  pagoId: 'pago-api-1',
  pedidoId: null,
  capturaPayPalId: 'capture-api-1',
  estado: 'capturado',
  montoUsd: 29.25,
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createAuthValue(): AuthContextValue {
  return {
    actionStatus: 'idle',
    authMode: 'api',
    profileError: null,
    profileStatus: 'ready',
    reloadProfile: vi.fn(),
    register: vi.fn(async () => ({ ok: true, message: 'ok' })),
    resendVerificationCode: vi.fn(async () => ({ ok: true, message: 'ok' })),
    signIn: vi.fn(async () => ({ ok: true, message: 'ok' })),
    signOut: vi.fn(async () => { clearApiAccessToken() }),
    status: 'ready',
    updateProfile: vi.fn(async () => ({ ok: true, message: 'ok' })),
    user: {
      activo: true,
      apellido1: 'Vargas',
      apellido2: 'Mora',
      apellidos: 'Vargas Mora',
      correo: 'buyer@example.test',
      id: userId,
      nombre: 'Lucía',
      rol: 'comprador',
      telefono: '+50688887777',
    },
    verifyEmail: vi.fn(async () => ({ ok: true, message: 'ok' })),
  }
}

function createCartValue(empty = false): CartContextValue {
  const serverItems = empty ? [] : [{
    productoId: 'product-1',
    nombreProducto: 'Monitor de prueba',
    precioUnitario: 15000,
    cantidad: 1,
    subtotal: 15000,
    disponible: true,
  }]
  const items = serverItems.map(({ productoId, cantidad }) => ({ productoId, cantidad }))
  return {
    addItem: vi.fn(async () => ({ ok: true, message: 'ok' })),
    clear: vi.fn(async () => ({ ok: true, message: 'ok' })),
    itemCount: items.reduce((sum, item) => sum + item.cantidad, 0),
    items,
    mode: 'api',
    mutationPending: false,
    refresh: vi.fn(async () => ({ ok: true, message: 'Carrito actualizado.' })),
    removeItem: vi.fn(async () => ({ ok: true, message: 'ok' })),
    serverCart: { items: serverItems, total: empty ? 0 : 15000 },
    status: 'success',
    updateQuantity: vi.fn(async () => ({ ok: true, message: 'ok' })),
  }
}

function renderPaymentPage(path: string, page: 'checkout' | 'result', cart = createCartValue()) {
  const auth = createAuthValue()
  const rendered = render(
    <AuthContext.Provider value={auth}>
      <CartContext.Provider value={cart}>
        <MemoryRouter initialEntries={[path]}>
          {page === 'checkout' ? <CheckoutPage /> : <PaymentResultPage />}
        </MemoryRouter>
      </CartContext.Provider>
    </AuthContext.Provider>,
  )
  return { ...rendered, auth, cart }
}

function saveAttempt(pagoId = 'pago-api-1') {
  savePaymentAttempt({
    userId,
    idempotencyKey,
    pagoId,
    payment: {
      pagoId,
      estado: paymentCreated.estado,
      montoCrc: paymentCreated.montoCrc,
      montoUsd: paymentCreated.montoUsd,
      colonesPorDolar: paymentCreated.colonesPorDolar,
      fechaTipoDeCambio: paymentCreated.fechaTipoDeCambio,
      fuenteTipoDeCambio: paymentCreated.fuenteTipoDeCambio,
    },
  })
}

beforeEach(() => {
  vi.stubEnv('VITE_AUTH_MODE', 'api')
  vi.stubEnv('VITE_CATALOG_DATA_MODE', 'api')
  vi.stubEnv('VITE_CART_DATA_MODE', 'api')
  vi.stubEnv('VITE_PAYPAL_RETURN_CONFIGURED', 'true')
  sessionStorage.removeItem(API_SESSION_STORAGE_KEY)
  clearPaymentAttempt(userId)
  setApiAccessToken('api-test-token', Date.now() + 60_000)
  redirectMock.mockReset()
})

afterEach(() => {
  clearPaymentAttempt(userId)
  clearApiAccessToken()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('checkout y retorno de pagos API', () => {
  it('bloquea el pago si no se confirmó la configuración del retorno HTTPS', async () => {
    vi.stubEnv('VITE_PAYPAL_RETURN_CONFIGURED', 'false')
    const fetcher = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetcher)
    renderPaymentPage('/checkout', 'checkout')

    expect(await screen.findByRole('status')).toHaveTextContent('Pago temporalmente no disponible')
    expect(screen.getByText(/El pago estará disponible cuando este entorno/)).toBeVisible()
    expect(screen.queryByText(/PayPal:ReturnUrl|servidor Vite local/)).toBeNull()
    expect(document.querySelector('.checkout-api-item__image')).toHaveAttribute('src', '/images/monitor.jpg')
    expect(screen.getByRole('button', { name: 'Continuar a PayPal' })).toBeDisabled()
    expect(screen.getByRole('link', { name: '← Volver al carrito' })).toBeVisible()
    expect(screen.getByRole('link', { name: '← Volver al carrito' })).toHaveClass('checkout-summary__back')
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('no inicia una llamada de pago si el carrito está vacío', async () => {
    const fetcher = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetcher)
    renderPaymentPage('/checkout', 'checkout', createCartValue(true))

    expect(screen.getByRole('button', { name: 'Continuar a PayPal' })).toBeDisabled()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('no activa pagos si autenticación, catálogo y carrito no están todos en modo API', async () => {
    vi.stubEnv('VITE_CATALOG_DATA_MODE', 'demo')
    const fetcher = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetcher)
    renderPaymentPage('/checkout', 'checkout')

    expect(await screen.findByRole('heading', { name: 'Revisar y pagar' })).toBeVisible()
    expect(screen.getByText(/Activa autenticación, catálogo y carrito en modo API/)).toBeVisible()
    expect(fetcher).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Continuar a PayPal' })).toBeNull()
  })

  it('inicia explícitamente el pago, persiste UUID y pagoId, y redirige a PayPal', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(paymentCreated))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    renderPaymentPage('/checkout', 'checkout')

    await user.click(screen.getByRole('button', { name: 'Continuar a PayPal' }))

    await waitFor(() => expect(redirectMock).toHaveBeenCalledWith(paymentCreated.urlAprobacionPayPal))
    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe('/v1/pagos')
    expect(init?.method).toBe('POST')
    expect(init).not.toHaveProperty('body')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer api-test-token')
    const key = new Headers(init?.headers).get('Idempotency-Key')
    expect(key).toMatch(/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i)
    expect(readPaymentAttempt(userId)).toMatchObject({
      status: 'valid',
      attempt: { userId, idempotencyKey: key, pagoId: paymentCreated.pagoId },
    })
    expect(sessionStorage.getItem('nexotech.payment-attempt.buyer-api-1')).not.toContain('paypal-token')
  })

  it('bloquea el doble envío mientras crea el pago', async () => {
    let finish!: (response: Response) => void
    const fetcher = vi.fn<typeof fetch>(() => new Promise((resolve) => { finish = resolve }))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    renderPaymentPage('/checkout', 'checkout')

    await user.dblClick(screen.getByRole('button', { name: 'Continuar a PayPal' }))
    expect(fetcher).toHaveBeenCalledTimes(1)
    finish(jsonResponse(paymentCreated))
    await waitFor(() => expect(redirectMock).toHaveBeenCalledTimes(1))
  })

  it('reutiliza la misma clave después de un error de red y rechaza URL de aprobación no confiable', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(jsonResponse({ ...paymentCreated, urlAprobacionPayPal: 'http://attacker.example/pay' }))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    renderPaymentPage('/checkout', 'checkout')

    await user.click(screen.getByRole('button', { name: 'Continuar a PayPal' }))
    expect(await screen.findByText(/se reutilizará la misma clave de idempotencia/)).toBeVisible()
    const firstKey = new Headers(fetcher.mock.calls[0]?.[1]?.headers).get('Idempotency-Key')
    expect(readPaymentAttempt(userId)).toMatchObject({ status: 'valid', attempt: { idempotencyKey: firstKey } })

    await user.click(screen.getByRole('button', { name: 'Continuar a PayPal' }))
    expect(await screen.findByText(/URL de aprobación no es una dirección HTTPS confiable/)).toBeVisible()
    expect(new Headers(fetcher.mock.calls[1]?.[1]?.headers).get('Idempotency-Key')).toBe(firstKey)
    expect(redirectMock).not.toHaveBeenCalled()
    expect(readPaymentAttempt(userId)).toMatchObject({ status: 'valid', attempt: { pagoId: paymentCreated.pagoId } })
  })

  it('no toma query params de aprobación como éxito ni como pago capturable', async () => {
    const fetcher = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetcher)
    renderPaymentPage('/pago/resultado?resultado=aprobado&pagoId=falso&PayerID=falso', 'result')

    expect(await screen.findByRole('heading', { name: 'No pudimos confirmar el pago' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Pago procesado' })).toBeNull()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('reconoce una cancelación explícita sin capturar y conserva el intento para reintentar', async () => {
    saveAttempt()
    const fetcher = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetcher)
    renderPaymentPage('/pago/resultado?cancel=true&token=paypal-token', 'result')

    expect(await screen.findByRole('heading', { name: 'Cancelaste la aprobación en PayPal' })).toBeVisible()
    expect(fetcher).not.toHaveBeenCalled()
    expect(readPaymentAttempt(userId)).toMatchObject({ status: 'valid', attempt: { pagoId: 'pago-api-1' } })
  })

  it('cierra la sesión ante 401 durante la captura y conserva el intento', async () => {
    saveAttempt()
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse('Token expirado.', 401))
    vi.stubGlobal('fetch', fetcher)
    const { auth } = renderPaymentPage('/pago/resultado', 'result')

    expect(await screen.findByText(/La sesión expiró/)).toBeVisible()
    expect(auth.signOut).toHaveBeenCalledOnce()
    expect(readPaymentAttempt(userId)).toMatchObject({ status: 'valid', attempt: { pagoId: 'pago-api-1' } })
    expect(screen.queryByRole('heading', { name: 'Pago procesado' })).toBeNull()
  })

  it('captura el pago persistido, muestra los valores de API y refresca el carrito sin DELETE', async () => {
    saveAttempt()
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(paymentCaptured))
    vi.stubGlobal('fetch', fetcher)
    const { cart } = renderPaymentPage('/pago/resultado?token=paypal-token&PayerID=ignored', 'result')

    expect(await screen.findByRole('heading', { name: 'Pago procesado' })).toBeVisible()
    expect(screen.getByText('capture-api-1')).toBeVisible()
    expect(screen.queryByText('ID de pedido')).toBeNull()
    expect(screen.getByText('₡15.000')).toBeVisible()
    expect(screen.getAllByText(/USD\s*29,25/)).toHaveLength(2)
    await waitFor(() => expect(cart.refresh).toHaveBeenCalledTimes(1))
    expect(cart.clear).not.toHaveBeenCalled()
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe('/v1/pagos/pago-api-1/captura')
    expect(init?.method).toBe('POST')
    expect(init).not.toHaveProperty('body')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer api-test-token')
    expect(new Headers(init?.headers).has('Idempotency-Key')).toBe(false)
    expect(String(url)).not.toContain('/pedidos')
    expect(readPaymentAttempt(userId)).toEqual({ status: 'missing' })
  })

  it('conserva el intento al fallar la captura y permite reintentar el mismo pago', async () => {
    saveAttempt()
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse('Estado pendiente.', 409))
      .mockResolvedValueOnce(jsonResponse({ ...paymentCaptured, pedidoId: 'pedido-10' }))
    vi.stubGlobal('fetch', fetcher)
    const user = userEvent.setup()
    const { cart } = renderPaymentPage('/pago/resultado?resultado=aprobado', 'result')

    expect(await screen.findByRole('heading', { name: 'No pudimos confirmar el pago' })).toBeVisible()
    expect(readPaymentAttempt(userId)).toMatchObject({ status: 'valid', attempt: { pagoId: 'pago-api-1', idempotencyKey } })
    await user.click(screen.getByRole('button', { name: 'Reintentar verificación' }))

    expect(await screen.findByRole('heading', { name: 'Pago procesado' })).toBeVisible()
    expect(screen.getByText('pedido-10')).toBeVisible()
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/v1/pagos/pago-api-1/captura', '/v1/pagos/pago-api-1/captura',
    ])
    expect(cart.refresh).toHaveBeenCalledTimes(1)
    expect(cart.clear).not.toHaveBeenCalled()
  })

  it('muestra errores HTTP de pago sin mostrar éxito', async () => {
    saveAttempt()
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse('No autorizado.', 403))
    vi.stubGlobal('fetch', fetcher)
    renderPaymentPage('/pago/resultado', 'result')

    expect(await screen.findByText('Esta cuenta no tiene permiso para continuar con este pago.')).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Pago procesado' })).toBeNull()
    expect(readPaymentAttempt(userId)).toMatchObject({ status: 'valid', attempt: { pagoId: 'pago-api-1' } })
  })
})
