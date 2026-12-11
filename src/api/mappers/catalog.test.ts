import { describe, expect, it } from 'vitest'
import type { ApiCategory, ApiCategoryWriteResponse, ApiProduct } from '../contracts/catalog'
import { mapApiCategory, mapApiProduct } from './catalog'

const category: ApiCategoryWriteResponse = {
  id: '65f000000000000000000001',
  nombre: 'Audio',
  descripcion: 'Productos de audio',
  activo: true,
  creadoPor: {
    id: '65f000000000000000000010',
    nombre: 'Administrador',
    rol: 'ADMINISTRADOR',
  },
  fechaCreacion: '2026-10-01T10:00:00Z',
}
const readCategory: ApiCategory = { id: category.id, nombre: category.nombre, descripcion: category.descripcion }

const product: ApiProduct = {
  id: '65f000000000000000000002',
  nombre: 'Audífonos',
  descripcion: 'Audífonos inalámbricos',
  categoria: readCategory,
  precioAplicable: 34900,
  disponible: true,
  imagenes: [{ id: '65f000000000000000000003', url: '/v1/productos/65f000000000000000000002/imagenes/65f000000000000000000003' }],
}

describe('mapeadores del catálogo API', () => {
  it('mapea el DTO real de lectura de categoría sin inventar auditoría ni estado', () => {
    expect(mapApiCategory(readCategory)).toEqual({
      id: category.id,
      nombre: category.nombre,
      descripcion: category.descripcion,
    })
  })
  it('mapea la categoría conservando el identificador real del backend', () => {
    expect(mapApiCategory(category)).toEqual({
      id: category.id,
      nombre: category.nombre,
      descripcion: category.descripcion,
      activo: true,
      creadoPor: {
        id: category.creadoPor!.id,
        nombre: category.creadoPor!.nombre,
      },
      fechaCreacion: category.fechaCreacion,
    })
  })

  it('mapea la categoría anidada del producto al categoriaId del dominio', () => {
    expect(mapApiProduct(product)).toEqual({
      id: product.id,
      nombre: product.nombre,
      descripcion: product.descripcion,
      categoriaId: category.id,
      precioAplicable: 34900,
      precioRegular: null,
      precioPyme: null,
      existencias: 0,
      existenciasExactas: false,
      disponible: true,
      imagenUrl: product.imagenes[0]!.url,
      imagenes: product.imagenes,
      activo: true,
      fechaCreacion: null,
    })
  })

  it('permite categorías importadas sin colaboradores de auditoría', () => {
    const result = mapApiCategory({ ...category, creadoPor: null, modificadoPor: null })
    expect(result.id).toBe(category.id)
    expect(result).not.toHaveProperty('creadoPor')
    expect(result).not.toHaveProperty('modificadoPor')
  })

  it('usa un placeholder seguro cuando el producto no contiene imágenes', () => {
    const result = mapApiProduct({ ...product, imagenes: [] })
    expect(result.imagenUrl).toBe('/favicon.svg')
  })

  it('representa categoriaId vacío cuando el backend devuelve categoria nula', () => {
    expect(mapApiProduct({ ...product, categoria: null }).categoriaId).toBe('')
  })
})
