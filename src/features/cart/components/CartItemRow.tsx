import { useState } from 'react'
import {
  calculateUnitPrice,
  type AcreditacionPyme,
  type ItemCarrito,
  type Producto,
} from '../../../domain'
import type { ApiCartItem } from '../../../api/services/cart/contracts'
import { Notification } from '../../../shared/ui'
import { formatCRC } from '../../../shared/utils/pricing'
import type { CartMutationResult } from '../state'
import { QuantitySelector } from './QuantitySelector'

export interface CartItemRowProps {
  readonly accreditation?: AcreditacionPyme | null
  readonly item: ItemCarrito
  readonly onRemove: (productId: string) => Promise<CartMutationResult>
  readonly onUpdateQuantity: (
    productId: string,
    quantity: number,
    stock: number,
  ) => Promise<CartMutationResult>
  readonly pending?: boolean
  readonly product?: Producto
  readonly serverItem?: ApiCartItem
}

export function CartItemRow({
  accreditation,
  item,
  onRemove,
  onUpdateQuantity,
  pending = false,
  product,
  serverItem,
}: CartItemRowProps) {
  const [imageUnavailable, setImageUnavailable] = useState(false)
  const [mutationError, setMutationError] = useState<string>()
  const productName = serverItem?.nombreProducto ?? product?.nombre ?? 'Producto'
  const unitPrice = serverItem?.precioUnitario ??
    (product ? calculateUnitPrice(product, accreditation) : undefined)
  const subtotal =
    serverItem?.subtotal ??
    (unitPrice === undefined ? undefined : unitPrice * item.cantidad)
  const maximumQuantity = !product
    ? item.cantidad
    : product.existenciasExactas === false
      ? product.disponible && serverItem?.disponible !== false ? 99 : item.cantidad
      : product.existencias

  const handleUpdateQuantity = async (quantity: number) => {
    setMutationError(undefined)
    const result = await onUpdateQuantity(
      item.productoId,
      quantity,
      maximumQuantity,
    )
    if (!result.ok) setMutationError(result.message)
  }

  const handleRemove = async () => {
    setMutationError(undefined)
    const result = await onRemove(item.productoId)
    if (!result.ok) setMutationError(result.message)
  }

  return (
    <article className="cart-item-row">
      <div className="cart-item-row__image">
        {!imageUnavailable && product?.imagenUrl && (
          <img
            alt=""
            onError={() => setImageUnavailable(true)}
            src={product.imagenUrl}
          />
        )}
        {(imageUnavailable || !product?.imagenUrl) && (
          <span aria-hidden="true">{productName.slice(0, 1)}</span>
        )}
      </div>
      <div className="cart-item-row__content">
        <button
          className="cart-item-row__remove"
          disabled={pending}
          onClick={() => void handleRemove()}
          type="button"
          aria-label={`Eliminar ${productName} del carrito`}
          title="Eliminar producto"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
            <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
          </svg>
        </button>
        <div className="cart-item-row__details">
          <h2>{productName}</h2>
          <span>
            {unitPrice === undefined
              ? 'Precio no disponible'
              : `${formatCRC(unitPrice)} por unidad`}
          </span>
          {serverItem?.disponible === false && (
            <small role="status">
              Producto no disponible o existencias insuficientes. Ajusta la
              cantidad si hay stock o elimina el producto.
            </small>
          )}
        </div>
        <div className="cart-item-row__footer">
          <QuantitySelector
            disabled={pending || !product || maximumQuantity < 1}
            label="Cantidad"
            accessibleLabel={`Cantidad de ${productName}`}
            max={maximumQuantity}
            onChange={(quantity) => void handleUpdateQuantity(quantity)}
            value={item.cantidad}
          />
          <div className="cart-item-row__subtotal">
            <span>Subtotal</span>
            <strong>{subtotal === undefined ? 'No disponible' : formatCRC(subtotal)}</strong>
          </div>
        </div>
      </div>
      {mutationError && (
        <Notification title="No se pudo actualizar el carrito" variant="danger" message={mutationError} />
      )}
    </article>
  )
}
