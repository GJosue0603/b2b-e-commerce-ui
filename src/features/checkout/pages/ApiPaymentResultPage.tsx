import { profileName } from '../../../shared/utils/profile'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { ApiPaymentCaptured } from '../../../api/contracts/payments'
import { ApiHttpError } from '../../../api/http-client'
import { paymentsApi } from '../../../api/services/payments'
import { routePatterns } from '../../../app/router/paths'
import { Alert, Button, Skeleton } from '../../../shared/ui'
import { formatCRC } from '../../../shared/utils/pricing'
import { useAuth } from '../../auth/state'
import { useCart } from '../../cart/state'
import {
  clearPaymentAttempt,
  isRecognizedPaymentCancellation,
  readPaymentAttempt,
  type StoredPaymentDetails,
} from '../payment-attempt'
import { isPaymentSessionExpired, paymentErrorMessage } from '../payment-errors'
import './payment-result-page.css'

type ApiResultState =
  | { readonly status: 'loading' }
  | { readonly status: 'capturing' }
  | { readonly status: 'cancelled'; readonly payment?: StoredPaymentDetails }
  | {
      readonly status: 'success'
      readonly capture: ApiPaymentCaptured
      readonly payment?: StoredPaymentDetails
      readonly cartWarning?: string
    }
  | {
      readonly status: 'error'
      readonly message: string
      readonly hasPaymentId: boolean
      readonly payment?: StoredPaymentDetails
    }

function formatUsd(amount: number): string {
  return new Intl.NumberFormat('es-CR', {
    currency: 'USD',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
    style: 'currency',
  }).format(amount)
}

export function ApiPaymentResultPage() {
  const { signOut, user } = useAuth()
  const cart = useCart()
  const [searchParams] = useSearchParams()
  const search = searchParams.toString()
  const [retryCount, setRetryCount] = useState(0)
  const [state, setState] = useState<ApiResultState>({ status: 'loading' })
  const captureRun = useRef<string | null>(null)
  const refreshCartRef = useRef(cart.refresh)
  const userId = user?.id

  useEffect(() => {
    refreshCartRef.current = cart.refresh
  }, [cart.refresh])

  useEffect(() => {
    let active = true
    const run = async () => {
      if (!active) return
      if (!userId) {
        setState({ status: 'error', message: 'Inicia sesión para consultar el resultado del pago.', hasPaymentId: false })
        return
      }

      const params = new URLSearchParams(search)
      if (isRecognizedPaymentCancellation(params)) {
        let payment: StoredPaymentDetails | undefined
        try {
          const stored = readPaymentAttempt(userId)
          if (stored.status === 'valid') payment = stored.attempt.payment
        } catch {
          // No se llama captura después de un retorno explícito de cancelación.
        }
        setState({ status: 'cancelled', ...(payment ? { payment } : {}) })
        return
      }

      let stored
      try {
        stored = readPaymentAttempt(userId)
      } catch {
        setState({ status: 'error', message: 'No se pudo leer el intento guardado en esta pestaña.', hasPaymentId: false })
        return
      }

      if (stored.status === 'invalid') {
        setState({ status: 'error', message: 'El intento guardado no se pudo validar. No se intentó una captura.', hasPaymentId: false })
        return
      }
      if (stored.status === 'missing') {
        setState({ status: 'error', message: 'No encontramos un pago pendiente guardado para esta cuenta. Los parámetros de retorno no bastan para confirmar ni crear un pago.', hasPaymentId: false })
        return
      }

      const attempt = stored.attempt
      const paymentId = attempt.pagoId
      if (!paymentId) {
        setState({ status: 'error', message: 'No encontramos un pago pendiente guardado para esta cuenta. Vuelve al checkout para reintentar la creación con la misma clave.', hasPaymentId: false, ...(attempt.payment ? { payment: attempt.payment } : {}) })
        return
      }

      const runKey = `${userId}:${paymentId}:${retryCount}`
      if (captureRun.current === runKey) return
      captureRun.current = runKey
      setState({ status: 'capturing' })

      try {
        const capture = await paymentsApi.capturePayment(paymentId)
        if (!active) return
        if (capture.pagoId !== paymentId) {
          throw new Error('La API devolvió un resultado para otro pago. El intento se conserva.')
        }

        let cartWarning: string | undefined
        try {
          clearPaymentAttempt(userId)
        } catch {
          cartWarning = 'El pago fue confirmado, pero el intento local no se pudo limpiar.'
        }

        try {
          const refreshCart = refreshCartRef.current
          if (refreshCart) {
            const refreshed = await refreshCart()
            if (!refreshed.ok) {
              cartWarning = [cartWarning, 'El pago quedó confirmado, pero no se pudo actualizar el carrito desde la API.'].filter(Boolean).join(' ')
            }
          } else {
            cartWarning = [cartWarning, 'El pago quedó confirmado, pero esta sesión no expone la actualización del carrito.'].filter(Boolean).join(' ')
          }
        } catch {
          cartWarning = [cartWarning, 'El pago quedó confirmado, pero no se pudo actualizar el carrito desde la API.'].filter(Boolean).join(' ')
        }

        if (!active) return
        setState({
          status: 'success',
          capture,
          ...(attempt.payment ? { payment: attempt.payment } : {}),
          ...(cartWarning ? { cartWarning } : {}),
        })
      } catch (reason: unknown) {
        if (isPaymentSessionExpired(reason)) await signOut()
        if (!active) return
        const message = reason instanceof ApiHttpError && reason.status === 401
          ? 'La sesión expiró. Inicia sesión nuevamente; el pago pendiente se conserva.'
          : paymentErrorMessage(reason, 'capture')
        setState({ status: 'error', message, hasPaymentId: true, ...(attempt.payment ? { payment: attempt.payment } : {}) })
      }
    }

    void Promise.resolve().then(run)
    return () => { active = false }
  }, [retryCount, search, signOut, userId])

  if (state.status === 'loading' || state.status === 'capturing') {
    return (
      <main className="container payment-result-page">
        <section aria-live="polite" className="payment-result-card">
          <span className="payment-result-card__icon">…</span>
          <span className="payment-result-card__eyebrow">Verificación del backend</span>
          <h1>{state.status === 'loading' ? 'Preparando la verificación' : 'Confirmando el pago con PayPal'}</h1>
          <p>No mostraremos una compra confirmada hasta que la API responda a la captura.</p>
          <Skeleton height="0.75rem" />
        </section>
      </main>
    )
  }

  if (state.status === 'cancelled') {
    return (
      <main className="container payment-result-page">
        <section className="payment-result-card payment-result-card--cancelled">
          <span aria-hidden="true" className="payment-result-card__icon">×</span>
          <span className="payment-result-card__eyebrow">Retorno de cancelación</span>
          <h1>Cancelaste la aprobación en PayPal</h1>
          <p>No se llamó al endpoint de captura ni se confirmó un pago. El carrito permanece disponible.</p>
          {state.payment && <PaymentDetails payment={state.payment} />}
          <div className="payment-result-actions">
            <Link to={routePatterns.checkout}>Volver al checkout</Link>
            <Link className="payment-result-actions__secondary" to={routePatterns.cart}>Volver al carrito</Link>
          </div>
        </section>
      </main>
    )
  }

  if (state.status === 'error') {
    return (
      <main className="container payment-result-page">
        <section className="payment-result-card">
          <span className="payment-result-card__eyebrow">Pago pendiente de verificación</span>
          <h1>No pudimos confirmar el pago</h1>
          <Alert title="No se registró una confirmación" variant="warning">{state.message}</Alert>
          {state.payment && <PaymentDetails payment={state.payment} />}
          <div className="payment-result-actions">
            {state.hasPaymentId && <Button onClick={() => setRetryCount((count) => count + 1)}>Reintentar verificación</Button>}
            <Link className="payment-result-actions__secondary" to={state.hasPaymentId ? routePatterns.cart : routePatterns.checkout}>
              {state.hasPaymentId ? 'Volver al carrito' : 'Volver al checkout'}
            </Link>
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="container payment-result-page">
      <ol aria-label="Progreso del pago" className="payment-result-progress">
        <li>✓ Carrito actualizado</li><li>✓ Aprobación recibida</li><li>✓ Captura confirmada</li>
      </ol>
      <section className="payment-result-card payment-result-card--approved">
        <span aria-hidden="true" className="payment-result-card__icon">✓</span>
        <span className="payment-result-card__eyebrow">Resultado confirmado por la API</span>
        <h1>Pago procesado</h1>
        <p>El backend confirmó la captura de PayPal.</p>
        <dl className="payment-result-details">
          <div><dt>Estado</dt><dd>{state.capture.estado}</dd></div>
          <div><dt>Referencia de captura PayPal</dt><dd>{state.capture.capturaPayPalId}</dd></div>
          <div><dt>Monto capturado</dt><dd>{formatUsd(state.capture.montoUsd)}</dd></div>
          {state.capture.usuario && <div><dt>Comprador</dt><dd>{profileName(state.capture.usuario)}</dd></div>}
          {state.capture.pedidoId && <div><dt>ID de pedido</dt><dd>{state.capture.pedidoId}</dd></div>}
        </dl>
        {state.payment && <PaymentDetails payment={state.payment} />}
        {state.cartWarning && <Alert title="Pago confirmado" variant="warning">{state.cartWarning}</Alert>}
        <div className="payment-result-actions">
          <Link to={routePatterns.catalog}>Seguir comprando</Link>
          <Link className="payment-result-actions__secondary" to={routePatterns.cart}>Ver carrito</Link>
        </div>
      </section>
    </main>
  )
}

function PaymentDetails({ payment }: { readonly payment: StoredPaymentDetails }) {
  return (
    <dl className="payment-result-details">
      <div><dt>Monto CRC informado por el backend</dt><dd>{formatCRC(payment.montoCrc)}</dd></div>
      <div><dt>Monto USD informado por el backend</dt><dd>{formatUsd(payment.montoUsd)}</dd></div>
      <div><dt>Tipo de cambio (CRC/USD)</dt><dd>{payment.colonesPorDolar}</dd></div>
      <div><dt>Fecha del tipo de cambio</dt><dd>{payment.fechaTipoDeCambio}</dd></div>
      <div><dt>Fuente del tipo de cambio</dt><dd>{payment.fuenteTipoDeCambio}</dd></div>
    </dl>
  )
}
