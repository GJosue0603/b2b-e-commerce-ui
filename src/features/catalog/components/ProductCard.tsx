import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { AcreditacionPyme, Producto } from '../../../domain'
import { Button } from '../../../shared/ui'
import { PriceDisplay } from './PriceDisplay'
import { StockBadge } from './StockBadge'
import './catalog-components.css'

export interface ProductCardImage {
  readonly alt: string
  readonly src: string
}

export type ProductCardCta =
  | {
      readonly kind: 'detail'
      readonly label: string
      readonly to: string
    }
  | {
      readonly disabled?: boolean
      readonly kind: 'add-to-cart'
      readonly label: string
      readonly loading?: boolean
      readonly onClick: () => void
    }

export interface ProductCardProps {
  readonly accreditation?: AcreditacionPyme | null
  readonly categoryName?: string
  readonly cta: ProductCardCta
  readonly detailPath?: string
  readonly image: ProductCardImage
  readonly onQuantityChange?: (quantity: number) => void
  readonly pricingReferenceDate?: Date
  readonly product: Producto
  readonly quantity?: number
  readonly quantityPending?: boolean
}

export function ProductCard({
  accreditation,
  categoryName,
  cta,
  detailPath,
  image,
  onQuantityChange,
  pricingReferenceDate,
  product,
  quantity,
  quantityPending = false,
}: ProductCardProps) {
  const [unavailableImageSrc, setUnavailableImageSrc] = useState<string | null>(null)
  const imageUnavailable = !image.src || unavailableImageSrc === image.src
  const available = product.disponible ?? (product.existencias ?? 0) > 0

  return (
    <article className="product-card">
      <div className="product-card__media">
        {!imageUnavailable && (
          <img
            alt=""
            onError={() => setUnavailableImageSrc(image.src)}
            src={image.src}
          />
        )}
        {imageUnavailable && <span aria-hidden="true" className="product-card__fallback"><svg fill="none" viewBox="0 0 64 64"><path d="m9 21 23-12 23 12v23L32 56 9 44V21Z" /><path d="m9 21 23 12 23-12M32 33v23M21 15l23 12" /></svg></span>}
        <StockBadge available={available} quantity={product.existenciasExactas === false ? null : product.existencias} />
      </div>
      <div className="product-card__body">
        {categoryName && <span>{categoryName}</span>}
        <h3>
          {detailPath ? <Link to={detailPath}>{product.nombre}</Link> : product.nombre}
        </h3>
        <p>{product.descripcion}</p>
        <PriceDisplay
          accreditation={accreditation}
          applicablePrice={product.precioAplicable}
          pymePrice={product.precioPyme}
          referenceDate={pricingReferenceDate}
          regularPrice={product.precioRegular}
        />
        <div className="product-card__actions">
          {(detailPath || cta.kind === 'detail') && (
            <Link
              aria-label={`Ver detalles de ${product.nombre}`}
              className="product-card__action product-card__action--view"
              to={detailPath ?? (cta.kind === 'detail' ? cta.to : '')}
            >
              <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z" />
                <circle cx="12" cy="12" r="2.75" />
              </svg>
              <span>{cta.kind === 'detail' ? cta.label : 'Ver'}</span>
            </Link>
          )}
          {quantity && quantity > 0 && onQuantityChange ? (
            <div aria-label={`Cantidad de ${product.nombre} en el carrito`} className="product-card__quantity">
              <button
                aria-label={`Disminuir cantidad de ${product.nombre}`}
                disabled={quantityPending || quantity <= 1}
                onClick={() => onQuantityChange(quantity - 1)}
                type="button"
              >
                −
              </button>
              <output aria-label={`Cantidad: ${quantity}`}>{quantity}</output>
              <button
                aria-label={`Aumentar cantidad de ${product.nombre}`}
                disabled={quantityPending || (product.existenciasExactas !== false && quantity >= product.existencias)}
                onClick={() => onQuantityChange(quantity + 1)}
                type="button"
              >
                +
              </button>
            </div>
          ) : cta.kind === 'add-to-cart' ? (
            <Button
              className="product-card__action product-card__action--add"
              disabled={!available || cta.disabled}
              loading={cta.loading}
              onClick={cta.onClick}
            >
              {cta.label}
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  )
}
