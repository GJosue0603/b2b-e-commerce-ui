import type { ApiCollaborator } from './common'

export interface ApiCategory {
  readonly id: string
  readonly nombre: string
  readonly descripcion: string
  readonly activo: boolean
  readonly creadoPor: ApiCollaborator | null
  readonly fechaCreacion: string
  readonly modificadoPor?: ApiCollaborator | null
  readonly fechaModificacion?: string | null
}

export interface ApiProductImage {
  readonly id: string | null
  readonly url: string
}

export interface ApiProduct {
  readonly id: string
  readonly nombre: string
  readonly descripcion: string
  readonly categoria: ApiCategory | null
  readonly precioAplicable: number
  readonly disponible: boolean
  readonly imagenes: readonly ApiProductImage[]
}

export interface ApiManagedProduct extends ApiProduct {
  readonly activo: boolean
  readonly existencias: number
  readonly precioRegular?: number
  readonly precioPyme?: number
}

export interface ApiProductMutation {
  readonly nombre: string
  readonly descripcion: string | null
  readonly categoriaId: string
  readonly precioRegular: number
  readonly precioPyme: number
  readonly existencias: number | null
}

export interface ApiCreateProduct extends Omit<ApiProductMutation, 'existencias'> {
  readonly existencias: number
}

export interface ApiCreateProductResponse {
  readonly id: string
}

export interface ApiInventoryAdjustment {
  readonly cantidad: number
}

export interface ApiInventoryAdjustmentResponse {
  readonly mensaje: string
  readonly existencias: number
}

export interface ApiCategoryInput {
  readonly nombre: string
  readonly descripcion: string
}
