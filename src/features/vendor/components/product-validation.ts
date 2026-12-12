import type { ProductInput } from '../../../services'

export type ProductFormErrors = Partial<Record<keyof ProductInput, string>>

export type PymeInput = { source: 'price' | 'discount'; value: string }

export function calculatePymePrices(regular: number, input: PymeInput) {
  const value = Number(input.value)
  const validRegular = Number.isFinite(regular) && regular > 0
  if (input.source === 'price') {
    const percent = validRegular && value > 0 && value < regular
      ? ((regular - value) / regular) * 100
      : null
    return {
      price: input.value,
      discount: percent === null ? '' : String(Number(percent.toFixed(4))),
      discountError: undefined,
    }
  }

  const validDiscount = value > 0 && value < 100
  // Calcula sobre céntimos y redondea solo el importe final.
  const cents = Math.round(regular * 100)
  const discounted = Math.round(cents * (100 - value) / 100)
  const validPrice = validRegular && discounted > 0 && discounted < cents
  return {
    price: validDiscount && validPrice ? String(discounted / 100) : '',
    discount: input.value,
    discountError: !validDiscount
      ? 'El descuento debe ser mayor que 0 % y menor que 100 %.'
      : validRegular && !validPrice
        ? 'Elige un descuento que deje un precio positivo e inferior al regular al redondear.'
        : undefined,
  }
}

export function validateProductInput(input: ProductInput, requireImage = true): ProductFormErrors {
  const errors: ProductFormErrors = {}
  if (!input.nombre.trim()) errors.nombre = 'El nombre es obligatorio.'
  if (!input.descripcion.trim()) errors.descripcion = 'La descripción es obligatoria.'
  if (!input.categoriaId) errors.categoriaId = 'Selecciona una categoría.'
  if (requireImage && !input.imagenUrl.trim()) errors.imagenUrl = 'Agrega una imagen o URL.'
  if (!Number.isFinite(input.precioRegular) || input.precioRegular <= 0) {
    errors.precioRegular = 'El precio regular debe ser mayor que cero.'
  }
  if (!Number.isFinite(input.precioPyme) || input.precioPyme <= 0) {
    errors.precioPyme = 'El precio PYME debe ser mayor que cero.'
  }
  if (input.precioPyme >= input.precioRegular) errors.precioPyme = 'El precio PYME debe ser menor que el regular.'
  for (const key of ['precioRegular', 'precioPyme'] as const) {
    if (!errors[key] && Number(input[key].toFixed(2)) !== input[key]) {
      errors[key] = 'Usa como máximo dos decimales.'
    }
  }
  if (!Number.isInteger(input.existencias) || input.existencias < 0) {
    errors.existencias = 'Las existencias deben ser un entero mayor o igual a cero.'
  }
  return errors
}
