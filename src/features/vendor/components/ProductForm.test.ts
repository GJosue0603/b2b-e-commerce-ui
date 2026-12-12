import { describe, expect, it } from 'vitest'
import { calculatePymePrices, validateProductInput } from './product-validation'

const validInput = {
  activo: true,
  categoriaId: 'categoria',
  descripcion: 'Descripción',
  existencias: 3,
  imagenUrl: '/imagen.webp',
  nombre: 'Producto',
  precioPyme: 900,
  precioRegular: 1_000,
}

describe('validación de ProductForm', () => {
  it.each(['-1', '0', '100', '101', '0.0001', '99.9999'])(
    'impide descuentos de %s %% que dejan un precio inválido',
    (value) => {
      const result = calculatePymePrices(100, { source: 'discount', value })
      expect(result.discountError).toBeTruthy()
      expect(result.price).toBe('')
    },
  )

  it('redondea el precio a céntimos y conserva el importe escrito al calcular el porcentaje', () => {
    expect(calculatePymePrices(10.05, { source: 'discount', value: '10' }).price).toBe('9.05')
    expect(calculatePymePrices(12000, { source: 'price', value: '10000' })).toMatchObject({
      price: '10000', discount: '16.6667',
    })
    expect(validateProductInput({ ...validInput, precioPyme: 10.123 })).toHaveProperty('precioPyme')
  })

  it('rechaza precios negativos y existencias negativas o decimales', () => {
    expect(validateProductInput({ ...validInput, precioRegular: -1 })).toHaveProperty('precioRegular')
    expect(validateProductInput({ ...validInput, precioPyme: -1 })).toHaveProperty('precioPyme')
    expect(validateProductInput({ ...validInput, existencias: -1 })).toHaveProperty('existencias')
    expect(validateProductInput({ ...validInput, existencias: 1.5 })).toHaveProperty('existencias')
  })

  it('marca campos requeridos vacíos', () => {
    const errors = validateProductInput({
      ...validInput,
      categoriaId: '',
      descripcion: '',
      imagenUrl: '',
      nombre: '',
    })
    expect(errors).toMatchObject({
      categoriaId: expect.any(String),
      descripcion: expect.any(String),
      imagenUrl: expect.any(String),
      nombre: expect.any(String),
    })
  })
})
