import type { Categoria, Colaborador, Producto } from '../../domain'
import type { ApiCategory, ApiManagedProduct, ApiProduct } from '../contracts/catalog'
import type { ApiCollaborator } from '../contracts/common'
import { ApiResponseError } from '../http-client'

function mapCollaborator(collaborator: ApiCollaborator): Colaborador {
  return {
    id: collaborator.id,
    nombre: collaborator.nombre,
  }
}

export function mapApiCategory(category: ApiCategory): Categoria {
  return {
    id: category.id,
    nombre: category.nombre,
    descripcion: category.descripcion,
    activo: category.activo,
    ...(category.creadoPor
      ? { creadoPor: mapCollaborator(category.creadoPor) }
      : {}),
    fechaCreacion: category.fechaCreacion,
    ...(category.modificadoPor
      ? { modificadoPor: mapCollaborator(category.modificadoPor) }
      : {}),
    ...(category.fechaModificacion
      ? { fechaModificacion: category.fechaModificacion }
      : {}),
  }
}

export function mapApiProduct(product: ApiProduct): Producto {
  if (!product.categoria?.id) {
    throw new ApiResponseError(
      `El producto ${product.id} no contiene una categoría válida.`,
    )
  }

  const precioAplicable = product.precioAplicable ?? (
    'precioRegular' in product && typeof product.precioRegular === 'number'
      ? product.precioRegular
      : undefined
  )
  if (precioAplicable === undefined) {
    throw new ApiResponseError(`El producto ${product.id} no contiene precioAplicable.`)
  }
  const disponible = product.disponible ?? (
    'existencias' in product && typeof product.existencias === 'number'
      ? product.existencias > 0
      : false
  )
  const existencias = 'existencias' in product && typeof product.existencias === 'number'
    ? product.existencias
    : 0
  const existenciasExactas = 'existencias' in product && typeof product.existencias === 'number'

  return {
    id: product.id,
    nombre: product.nombre,
    descripcion: product.descripcion,
    categoriaId: product.categoria.id,
    precioAplicable,
    precioRegular: null,
    precioPyme: null,
    existencias,
    existenciasExactas,
    disponible,
    imagenUrl: product.imagenes?.[0]?.url ?? '/favicon.svg',
    imagenes: product.imagenes ?? [],
    activo: true,
    fechaCreacion: null,
  }
}

export function mapApiManagedProduct(product: ApiManagedProduct): Producto {
  return {
    ...mapApiProduct(product),
    activo: product.activo,
    existencias: product.existencias,
    existenciasExactas: true,
    precioRegular: product.precioRegular ?? null,
    precioPyme: product.precioPyme ?? null,
  }
}
