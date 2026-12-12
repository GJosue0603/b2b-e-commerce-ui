import type { ApiUser } from './users'
import type { ApiPage } from './common'

export type ApiOrderStatus = 'Pagado' | 'Enviado' | 'Entregado'

export interface ApiOrderItem {
  readonly productoId: string
  readonly nombreProducto: string
  readonly cantidad: number
  readonly precioUnitarioCrc: number
}

export interface ApiOrder {
  readonly id: string
  readonly usuario?: ApiUser | null
  readonly usuarioId: string
  readonly estado: ApiOrderStatus
  readonly items: readonly ApiOrderItem[]
  readonly montoCrc: number
  readonly esPyme: boolean
  readonly fechaCreacion: string
  readonly fechaModificacion: string
}

export type ApiOrderPage = ApiPage<ApiOrder>

export interface ApiOrderQuery {
  readonly estado?: ApiOrderStatus
  readonly numeroDePagina?: number
  readonly cantidadPorPagina?: number
}

export interface ApiOrderStatusUpdate {
  readonly estado: ApiOrderStatus
  readonly estadoAnterior?: ApiOrderStatus
}
