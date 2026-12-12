import { useEffect, useState } from 'react'
import type { ApiOrder, ApiOrderPage, ApiOrderStatus, ApiOrderStatusUpdate } from '../../../api/contracts/orders'
import { ApiHttpError } from '../../../api/http-client'
import { ordersApi } from '../../../api/services/orders'
import { Alert, Badge, Button, EmptyState, Select, Skeleton, TablePagination, TextField } from '../../../shared/ui'
import { formatCRC } from '../../../shared/utils/pricing'
import { useAuth } from '../../auth/state'
import { ApiOrderDetailDialog } from '../../orders/components'
import { isOrderSessionExpired, orderApiErrorMessage } from '../../orders/order-api-errors'

const PAGE_SIZE = 25

type PageState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'success'; readonly page: ApiOrderPage }

interface OrdersSnapshot {
  readonly key: string
  readonly state: Exclude<PageState, { readonly status: 'loading' }>
}

function isApiOrderStatus(value: string): value is ApiOrderStatus {
  return value === 'Pagado' || value === 'Enviado' || value === 'Entregado'
}

function nextStatus(order: ApiOrder): ApiOrderStatusUpdate['estado'] | null {
  if (order.estado === 'Pagado') return 'Enviado'
  if (order.estado === 'Enviado') return 'Entregado'
  return null
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium' }).format(date)
}

function statusVariant(status: ApiOrderStatus): 'success' | 'primary' | 'neutral' {
  if (status === 'Entregado') return 'success'
  if (status === 'Enviado') return 'primary'
  return 'neutral'
}

export function ApiAdminOrdersPage() {
  const { signOut } = useAuth()
  const [filter, setFilter] = useState<ApiOrderStatus | ''>('')
  const [query, setQuery] = useState('')
  const [pageNumber, setPageNumber] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [snapshot, setSnapshot] = useState<OrdersSnapshot | null>(null)
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null)
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const key = `${filter}:${pageNumber}:${reloadKey}`

  useEffect(() => {
    const controller = new AbortController()
    void ordersApi.listAdminOrders({
      ...(filter ? { estado: filter } : {}),
      numeroDePagina: pageNumber,
      cantidadPorPagina: PAGE_SIZE,
    }, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setSnapshot({ key, state: { status: 'success', page: result } })
      })
      .catch(async (reason: unknown) => {
        if (controller.signal.aborted) return
        if (isOrderSessionExpired(reason)) await signOut()
        if (!controller.signal.aborted) setSnapshot({ key, state: { status: 'error', message: orderApiErrorMessage(reason) } })
      })
    return () => controller.abort()
  }, [filter, key, pageNumber, reloadKey, signOut])

  const state: PageState = snapshot?.key === key ? snapshot.state : { status: 'loading' }
  const normalizedQuery = query.trim().toLocaleLowerCase('es')
  const visibleOrders = state.status === 'success'
    ? state.page.items.filter((order) => !normalizedQuery || `${order.id} ${order.usuarioId} ${order.estado} ${order.esPyme ? 'pyme' : 'regular'}`.toLocaleLowerCase('es').includes(normalizedQuery))
    : []

  const updateOrder = async (order: ApiOrder) => {
    const target = nextStatus(order)
    if (!target || pendingOrderId) return
    setPendingOrderId(order.id)
    try {
      await ordersApi.updateAdminOrderStatus(order.id, { estado: target })
      setReloadKey((current) => current + 1)
    } catch (reason: unknown) {
      if (isOrderSessionExpired(reason)) await signOut()
      if (reason instanceof ApiHttpError && reason.status === 409) setReloadKey((current) => current + 1)
      throw reason
    } finally {
      setPendingOrderId(null)
    }
  }

  return (
    <section className="admin-page">
      <header className="admin-page__header">
        <div><h1 className="dashboard-page-title">Supervisión de Pedidos</h1><p>Consulta los pedidos y avanza sus estados permitidos.</p></div>
      </header>
      <div className="admin-toolbar admin-orders-toolbar">
        <TextField label="Buscar en esta página" onChange={(event) => setQuery(event.target.value)} placeholder="Número de pedido o ID de usuario" type="search" value={query} />
        <Select label="Filtrar por estado" onChange={(event) => { const value = event.target.value; setFilter(isApiOrderStatus(value) ? value : ''); setPageNumber(1) }} value={filter}>
          <option value="">Todos los estados</option>
          <option value="Pagado">Pagado</option>
          <option value="Enviado">Enviado</option>
          <option value="Entregado">Entregado</option>
        </Select>
      </div>
      {state.status === 'loading' && <Skeleton height="20rem" />}
      {state.status === 'error' && (
        <Alert title="No pudimos cargar los pedidos" variant="danger">
          {state.message}<Button onClick={() => setReloadKey((current) => current + 1)} size="sm" variant="secondary">Reintentar</Button>
        </Alert>
      )}
      {state.status === 'success' && visibleOrders.length === 0 && (
        <EmptyState description={normalizedQuery ? 'Prueba con otro número de pedido o ID de usuario.' : filter ? `No hay pedidos con estado ${filter}.` : 'Los pedidos aparecerán aquí después de confirmarse su pago.'} icon="◇" title={normalizedQuery ? 'No se encontraron pedidos' : 'No hay pedidos para mostrar'} />
      )}
      {state.status === 'success' && visibleOrders.length > 0 && (
        <div className="admin-table-scroll">
          <table className="admin-table admin-orders-table">
            <thead><tr><th>Pedido</th><th>Fecha</th><th>ID de usuario</th><th>Estado</th><th>Tipo</th><th>Monto CRC</th><th>Acciones</th></tr></thead>
            <tbody>
              {visibleOrders.map((order) => {
                return (
                  <tr key={order.id}>
                    <td><strong>{order.id}</strong></td>
                    <td>{formatDate(order.fechaCreacion)}</td>
                    <td>{order.usuarioId}</td>
                    <td><Badge variant={statusVariant(order.estado)}>{order.estado}</Badge></td>
                    <td>{order.esPyme ? 'PYME' : 'Regular'}</td>
                    <td><strong>{formatCRC(order.montoCrc)}</strong></td>
                    <td className="admin-orders-table__actions">
                      <Button disabled={Boolean(pendingOrderId)} onClick={() => setSelectedOrderId(order.id)} size="sm" variant="secondary">Detalle</Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {state.status === 'success' && <TablePagination
        currentPage={state.page.numeroDePagina}
        disabled={Boolean(pendingOrderId)}
        itemLabel="pedidos"
        label="Paginación administrativa de pedidos"
        onPageChange={setPageNumber}
        pageSize={state.page.cantidadPorPagina}
        totalItems={state.page.cantidadTotalDeItems}
        totalPages={state.page.totalDePaginas}
      />}
      {selectedOrderId && <ApiOrderDetailDialog admin onAdminStatusUpdate={updateOrder} orderId={selectedOrderId} onClose={() => setSelectedOrderId(null)} statusUpdatePending={pendingOrderId === selectedOrderId} />}
    </section>
  )
}
