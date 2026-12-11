import { Link } from 'react-router-dom'
import type { CartTotals } from '../../../domain'
import { formatCRC } from '../../../shared/utils/pricing'
import { Button } from '../../../shared/ui'

export interface CheckoutSummaryProps {
  readonly canContinue: boolean
  readonly paymentPath: string
  readonly totals: CartTotals
  readonly apiMode?: boolean
  readonly loading?: boolean
  readonly onContinue?: () => void
  readonly errorMessage?: string | null
}

export function CheckoutSummary({
  canContinue,
  paymentPath,
  totals,
  apiMode = false,
  loading = false,
  onContinue,
  errorMessage = null,
}: CheckoutSummaryProps) {
  return (
    <aside aria-labelledby="checkout-summary-title" className="checkout-summary">
      <div>
        <h2 id="checkout-summary-title">Resumen de la compra</h2>
        <span>{apiMode ? 'Referencia del carrito en colones' : 'Montos demostrativos en colones'}</span>
      </div>
      <dl>
        <div>
          <dt>{apiMode ? `Subtotal actual (${totals.itemCount})` : `Subtotal regular (${totals.itemCount})`}</dt>
          <dd>{formatCRC(totals.regularSubtotal)}</dd>
        </div>
        {!apiMode && totals.savings > 0 && (
          <div className="checkout-summary__savings">
            <dt>Ahorro PYME</dt>
            <dd>−{formatCRC(totals.savings)}</dd>
          </div>
        )}
        <div className="checkout-summary__total">
          <dt>Total</dt>
          <dd>{formatCRC(totals.total)}</dd>
        </div>
      </dl>
      {errorMessage && <p className="checkout-summary__error" role="alert">{errorMessage}</p>}
      {onContinue ? (
        <Button
          className="checkout-summary__action"
          disabled={!canContinue || loading}
          loading={loading}
          onClick={onContinue}
          type="button"
        >
          {loading ? 'Preparando pago…' : 'Continuar a PayPal'}
        </Button>
      ) : canContinue ? (
        <Link className="checkout-summary__action" to={paymentPath}>
          Continuar al pago simulado
        </Link>
      ) : (
        <button className="checkout-summary__action" disabled type="button">
          Continuar al pago simulado
        </button>
      )}
      <small>
        {apiMode
          ? 'El backend calcula el monto definitivo y el tipo de cambio desde tu carrito. La aprobación ocurre en el sitio seguro de PayPal Sandbox.'
          : 'La autorización será simulada. NexoTech no solicita tarjeta, CVV ni credenciales bancarias en esta demo.'}
      </small>
    </aside>
  )
}
