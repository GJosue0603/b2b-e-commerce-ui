import {
  isAccreditationValid,
  type AcreditacionPyme,
  type MontoColones,
} from '../../../domain'
import { formatCRC } from '../../../shared/utils/pricing'

export interface PriceDisplayProps {
  readonly accreditation?: AcreditacionPyme | null
  readonly applicablePrice?: MontoColones
  readonly pymePrice: MontoColones | null
  readonly referenceDate?: Date
  readonly regularPrice: MontoColones | null
  readonly showPerUnitLabel?: boolean
}

export function PriceDisplay({
  accreditation,
  applicablePrice,
  pymePrice,
  referenceDate,
  regularPrice,
  showPerUnitLabel = false,
}: PriceDisplayProps) {
  if (applicablePrice !== undefined) {
    return <div className="price-display"><span>{showPerUnitLabel ? 'Precio aplicable por unidad' : 'Precio aplicable'}</span><strong>{formatCRC(applicablePrice)}</strong></div>
  }
  if (regularPrice === null || pymePrice === null) return null
  const showPymePrice = isAccreditationValid(accreditation, referenceDate)

  if (!showPymePrice) {
    return (
      <div className="price-display">
        <span>{showPerUnitLabel ? 'Precio por unidad' : 'Precio'}</span>
        <strong>{formatCRC(regularPrice)}</strong>
      </div>
    )
  }

  return (
    <div className="price-display price-display--pyme">
      <div className="price-display__regular">
        <span>{showPerUnitLabel ? 'Precio regular por unidad' : 'Precio regular'}</span>
        <s>{formatCRC(regularPrice)}</s>
      </div>
      <div className="price-display__pyme">
        <span>{showPerUnitLabel ? 'Precio PYME por unidad' : 'Precio PYME'}</span>
        <strong>{formatCRC(pymePrice)}</strong>
      </div>
    </div>
  )
}
