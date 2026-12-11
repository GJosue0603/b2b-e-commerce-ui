import type {
  ApiOrder,
  ApiOrderPage,
  ApiOrderQuery,
  ApiOrderStatus,
  ApiOrderStatusUpdate,
} from '../contracts/orders'
import { loadApiPage } from '../pagination'
import {
  apiClient,
  ApiResponseError,
  type ApiClient,
  type ApiRequestOptions,
} from '../http-client'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOrderStatus(value: unknown): value is ApiOrderStatus {
  return value === 'Pagado' || value === 'Enviado' || value === 'Entregado'
}

function isApiOrderItem(value: unknown): boolean {
  if (!isRecord(value)) return false
  return typeof value.productoId === 'string' &&
    typeof value.nombreProducto === 'string' &&
    typeof value.cantidad === 'number' && Number.isInteger(value.cantidad) && value.cantidad > 0 &&
    typeof value.precioUnitarioCrc === 'number' && Number.isFinite(value.precioUnitarioCrc)
}

function isApiOrder(value: unknown): value is ApiOrder {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.usuarioId === 'string' &&
    isOrderStatus(value.estado) &&
    Array.isArray(value.items) && value.items.every(isApiOrderItem) &&
    typeof value.montoCrc === 'number' && Number.isFinite(value.montoCrc) &&
    typeof value.esPyme === 'boolean' &&
    typeof value.fechaCreacion === 'string' &&
    typeof value.fechaModificacion === 'string'
}

function parseApiOrder(value: unknown): ApiOrder {
  if (!isApiOrder(value)) {
    throw new ApiResponseError('La API devolvió un pedido con formato inválido.')
  }
  return value
}

function queryString(query: ApiOrderQuery): string {
  const params = new URLSearchParams()
  if (query.estado !== undefined) params.set('estado', query.estado)
  params.set('numeroDePagina', String(query.numeroDePagina ?? 1))
  params.set('cantidadPorPagina', String(query.cantidadPorPagina ?? 25))
  return `?${params.toString()}`
}

async function listOrders(
  client: ApiClient,
  path: 'pedidos' | 'pedidos/administracion',
  query: ApiOrderQuery,
  options?: ApiRequestOptions,
): Promise<ApiOrderPage> {
  const numeroDePagina = query.numeroDePagina ?? 1
  const cantidadPorPagina = query.cantidadPorPagina ?? 25
  const page = await loadApiPage(
    (pageNumber, pageSize) => client.get<{
      readonly cantidadTotalDeItems: number
      readonly items: readonly unknown[]
      readonly numeroDePagina: number
      readonly cantidadPorPagina: number
      readonly totalDePaginas: number
    }>(`${path}${queryString({ ...query, numeroDePagina: pageNumber, cantidadPorPagina: pageSize })}`, options),
    numeroDePagina,
    cantidadPorPagina,
  )
  return { ...page, items: page.items.map(parseApiOrder) }
}

async function getOrder(
  client: ApiClient,
  path: string,
  options?: ApiRequestOptions,
): Promise<ApiOrder> {
  const response = await client.get<unknown>(path, options)
  if (!response) throw new ApiResponseError('La API no devolvió el detalle del pedido.')
  return parseApiOrder(response)
}

export function createOrdersApi(client: ApiClient = apiClient) {
  return {
    listMyOrders(query: ApiOrderQuery = {}, options?: ApiRequestOptions): Promise<ApiOrderPage> {
      return listOrders(client, 'pedidos', query, options)
    },

    getMyOrderById(orderId: string, options?: ApiRequestOptions): Promise<ApiOrder> {
      return getOrder(client, `pedidos/${encodeURIComponent(orderId)}`, options)
    },

    listAdminOrders(query: ApiOrderQuery = {}, options?: ApiRequestOptions): Promise<ApiOrderPage> {
      return listOrders(client, 'pedidos/administracion', query, options)
    },

    getAdminOrderById(orderId: string, options?: ApiRequestOptions): Promise<ApiOrder> {
      return getOrder(client, `pedidos/administracion/${encodeURIComponent(orderId)}`, options)
    },

    async updateAdminOrderStatus(
      orderId: string,
      input: ApiOrderStatusUpdate,
      options?: ApiRequestOptions,
    ): Promise<ApiOrder | undefined> {
      if (input.estado !== 'Enviado' && input.estado !== 'Entregado') {
        throw new RangeError('La transición administrativa solicitada no está permitida.')
      }
      const response = await client.put<unknown, ApiOrderStatusUpdate>(
        `pedidos/administracion/${encodeURIComponent(orderId)}/estado`,
        input,
        options,
      )
      if (response === undefined || typeof response === 'string') return undefined
      return parseApiOrder(response)
    },
  }
}

export const ordersApi = createOrdersApi()
