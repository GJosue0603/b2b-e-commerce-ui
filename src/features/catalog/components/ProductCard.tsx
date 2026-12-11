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
  readonly pricingReferenceDate?: Date
  readonly product: Producto
}

export function ProductCard({
  accreditation,
  categoryName,
  cta,
  detailPath,
  image,
  pricingReferenceDate,
  product,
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
        {cta.kind === 'detail' ? (
          <Link className="product-card__cta" to={cta.to}>
            {cta.label}
          </Link>
        ) : (
          <Button
            className="product-card__cta"
            disabled={!available || cta.disabled}
            fullWidth
            loading={cta.loading}
            onClick={cta.onClick}
          >
            {cta.label}
          </Button>
        )}
      </div>
    </article>
  )
}
