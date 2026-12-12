import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { routePatterns } from '../../../app/router/paths'
import { ApiHttpError } from '../../../api/http-client'
import { paymentsApi } from '../../../api/services/payments'
import { Alert, EmptyState, Skeleton } from '../../../shared/ui'
import { formatCRC } from '../../../shared/utils/pricing'
import { useAuth } from '../../auth/state'
import { useCartProducts } from '../../cart/hooks/useCartProducts'
import { useCart } from '../../cart/state'
import { CheckoutSteps, CheckoutSummary } from '../components'
import {
  createIdempotencyKey,
  readPaymentAttempt,
  savePaymentAttempt,
  type StoredPaymentDetails,
} from '../payment-attempt'
import { isPaymentSessionExpired, paymentErrorMessage } from '../payment-errors'
import { isSafePayPalApprovalUrl, redirectToPayPalApproval } from '../paypal-redirect'
import './checkout-page.css'

export function ApiCheckoutPage() {
  const { signOut, user } = useAuth()
  const cart = useCart()
  const productsState = useCartProducts()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submitting = useRef(false)
  const returnConfigured = import.meta.env.VITE_PAYPAL_RETURN_CONFIGURED === 'true'

  const startPayment = async () => {
    if (submitting.current) return
    if (!user || user.rol !== 'comprador') {
      setError('Inicia sesión con una cuenta de comprador para continuar.')
      return
    }
    if (cart.status !== 'success' || !cart.serverCart || cart.items.length === 0) {
      setError('El carrito debe estar cargado y contener artículos antes de iniciar el pago.')
      return
    }

    submitting.current = true
    setCreating(true)
    setError(null)
    try {
      const stored = readPaymentAttempt(user.id)
      if (stored.status === 'invalid') {
        setError('No se pudo leer el intento de pago guardado. No iniciaremos otro pago para evitar duplicados.')
        return
      }

      const attempt = stored.status === 'valid'
        ? stored.attempt
        : { userId: user.id, idempotencyKey: createIdempotencyKey() }
      if (stored.status === 'missing') savePaymentAttempt(attempt)

      const response = await paymentsApi.createPayment(attempt.idempotencyKey)
      const payment: StoredPaymentDetails = {
        pagoId: response.pagoId,
        estado: response.estado,
        montoCrc: response.montoCrc,
        montoUsd: response.montoUsd,
        colonesPorDolar: response.colonesPorDolar,
        fechaTipoDeCambio: response.fechaTipoDeCambio,
        fuenteTipoDeCambio: response.fuenteTipoDeCambio,
      }
      savePaymentAttempt({
        ...attempt,
        pagoId: response.pagoId,
        payment,
      })

      if (!isSafePayPalApprovalUrl(response.urlAprobacionPayPal)) {
        setError('La API creó el intento, pero la URL de aprobación no es una dirección HTTPS confiable de PayPal. El intento se conserva y no se redirigió.')
        return
      }
      redirectToPayPalApproval(response.urlAprobacionPayPal)
    } catch (reason) {
      if (isPaymentSessionExpired(reason)) {
        await signOut()
      }
      if (reason instanceof ApiHttpError && reason.status === 401) {
        setError('La sesión expiró. Inicia sesión nuevamente; el intento queda guardado para usar la misma clave.')
      } else {
        setError(paymentErrorMessage(reason, 'create'))
      }
    } finally {
      submitting.current = false
      setCreating(false)
    }
  }

  if (cart.status === 'loading') {
    return <CheckoutLoading />
  }

  if (cart.status !== 'success' || !cart.serverCart) {
    return (
      <main className="container checkout-page">
        <header className="checkout-page__header">
          <span>Pago seguro con PayPal</span>
          <h1>Revisar y pagar</h1>
        </header>
        <Alert title="No pudimos cargar el carrito de la API" variant="danger">
          {cart.errorMessage ?? 'Actualiza el carrito e inténtalo nuevamente.'}
        </Alert>
        <Link to={routePatterns.cart}>Volver al carrito</Link>
      </main>
    )
  }

  const empty = cart.items.length === 0
  const displayTotal = cart.serverCart.total
  const totals = {
    itemCount: cart.itemCount,
    regularSubtotal: displayTotal,
    savings: 0,
    total: displayTotal,
  }
  const productById = new Map(
    productsState.status === 'success'
      ? productsState.data.map((product) => [product.id, product])
      : [],
  )

  return (
    <main className="container checkout-page">
      <header className="checkout-page__header">
        <span>Pago seguro con PayPal Sandbox</span>
        <h1>Revisar y pagar</h1>
        <p>El backend volverá a calcular el monto final desde tu carrito antes de iniciar el pago.</p>
      </header>
      <CheckoutSteps />
      <div className="checkout-page__layout">
        <div className="checkout-page__content">
          {user && (
            <section className="checkout-panel" aria-labelledby="buyer-title">
              <h2 id="buyer-title">Identidad del comprador</h2>
              <dl className="checkout-buyer">
                <div><dt>Nombre</dt><dd>{[user.nombre, user.apellidos].filter(Boolean).join(' ') || 'Comprador autenticado'}</dd></div>
                <div><dt>Correo</dt><dd>{user.correo}</dd></div>
              </dl>
            </section>
          )}
          {empty ? (
            <EmptyState
              action={<Link to={routePatterns.catalog}>Explorar productos</Link>}
              description="Agrega artículos al carrito antes de iniciar un pago."
              icon="◇"
              title="No hay artículos para revisar"
            />
          ) : (
            <section className="checkout-panel" aria-labelledby="items-title">
              <h2 id="items-title">Artículos del carrito ({cart.itemCount})</h2>
              <ul className="checkout-items">
                {cart.serverCart.items.map((item) => (
                  <li key={item.productoId}>
                    <CheckoutProductImage
                      imageUrl={productById.get(item.productoId)?.imagenUrl}
                      productName={item.nombreProducto}
                    />
                    <div>
                      <strong>{item.nombreProducto}</strong>
                      <span>Cantidad: {item.cantidad}</span>
                      <small>{formatCRC(item.precioUnitario)} por unidad</small>
                    </div>
                    <strong>{formatCRC(item.subtotal)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <div className="checkout-page__summary-column">
          <CheckoutSummary
            apiMode
            canContinue={Boolean(returnConfigured && user?.rol === 'comprador' && !empty && cart.status === 'success')}
            errorMessage={error}
            loading={creating}
            onContinue={() => void startPayment()}
            paymentPath=""
            continueDisabledMessage={!returnConfigured && !empty
              ? 'Estamos preparando el regreso seguro desde PayPal. El pago estará disponible cuando este entorno tenga lista la conexión para volver a NexoTech después de aprobar o cancelar.'
              : undefined}
            totals={totals}
          />
          <Link className="checkout-summary__back" to={routePatterns.cart}>
            ← Volver al carrito
          </Link>
        </div>
      </div>
    </main>
  )
}

function CheckoutProductImage({ imageUrl, productName }: {
  readonly imageUrl?: string
  readonly productName: string
}) {
  const [imageUnavailable, setImageUnavailable] = useState(!imageUrl)

  return imageUnavailable ? (
    <span aria-hidden="true" className="checkout-api-item__placeholder">◇</span>
  ) : (
    <img
      alt=""
      className="checkout-api-item__image"
      onError={() => setImageUnavailable(true)}
      src={imageUrl}
      title={productName}
    />
  )
}

function CheckoutLoading() {
  return (
    <div aria-label="Preparando revisión de compra" className="container checkout-page">
      <Skeleton height="8rem" />
      <div className="checkout-page__layout"><Skeleton height="24rem" /><Skeleton height="22rem" /></div>
    </div>
  )
}
