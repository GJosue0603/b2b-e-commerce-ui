import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { ApiOrder, ApiOrderPage, ApiOrderStatus } from '../../../api/contracts/orders'
import { ordersApi } from '../../../api/services/orders'
import { routePatterns } from '../../../app/router/paths'
import { Alert, Badge, Button, EmptyState, Select, Skeleton, TablePagination } from '../../../shared/ui'
import { formatCRC } from '../../../shared/utils/pricing'
import { useAuth } from '../../auth/state'
import { ApiOrderDetailDialog } from '../components'
import { isOrderSessionExpired, orderApiErrorMessage } from '../order-api-errors'
import './orders-page.css'

const PAGE_SIZE = 25

type PageState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'success'; readonly page: ApiOrderPage }

interface OrdersSnapshot {
  readonly key: string
  readonly state: Exclude<PageState, { readonly status: 'loading' }>
}

function formatOrderDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium' }).format(date)
}

function statusVariant(status: ApiOrderStatus): 'success' | 'primary' | 'neutral' {
  if (status === 'Entregado') return 'success'
  if (status === 'Enviado') return 'primary'
  return 'neutral'
}

function isApiOrderStatus(value: string): value is ApiOrderStatus {
  return value === 'Pagado' || value === 'Enviado' || value === 'Entregado'
}

export function ApiMyOrdersPage() {
  const { signOut, user } = useAuth()
  const userId = user?.id
  const [filter, setFilter] = useState<ApiOrderStatus | ''>('')
  const [pageNumber, setPageNumber] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [snapshot, setSnapshot] = useState<OrdersSnapshot | null>(null)
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null)
  const key = `${filter}:${pageNumber}:${reloadKey}`

  useEffect(() => {
    if (!userId) return
    const controller = new AbortController()
    void ordersApi.listMyOrders({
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
  }, [filter, key, pageNumber, reloadKey, signOut, userId])

  const state: PageState = snapshot?.key === key ? snapshot.state : { status: 'loading' }

  return (
    <div className="container orders-page">
      <header>
        <h1>Mis pedidos</h1>
        <p>Pedidos asociados a tu sesión autenticada.</p>
      </header>
      <div className="orders-api-toolbar">
        <Select label="Filtrar por estado" onChange={(event) => { const value = event.target.value; setFilter(isApiOrderStatus(value) ? value : ''); setPageNumber(1) }} value={filter}>
          <option value="">Todos los estados</option>
          <option value="Pagado">Pagado</option>
          <option value="Enviado">Enviado</option>
          <option value="Entregado">Entregado</option>
        </Select>
      </div>
      {state.status === 'loading' && <div aria-label="Cargando pedidos" className="orders-page__list"><Skeleton height="7rem" /><Skeleton height="7rem" /></div>}
      {state.status === 'error' && <Alert title="No pudimos cargar tus pedidos" variant="danger">{state.message}<Button onClick={() => setReloadKey((current) => current + 1)} size="sm" variant="secondary">Reintentar</Button></Alert>}
      {state.status === 'success' && state.page.items.length === 0 && (
        <EmptyState
          action={<Link to={routePatterns.catalog}>Explorar productos</Link>}
          description={filter ? `No hay pedidos con estado ${filter}.` : 'Cuando se confirme una compra, aparecerá aquí.'}
          icon="◇"
          title="No hay pedidos para mostrar"
        />
      )}
      {state.status === 'success' && state.page.items.length > 0 && (
        <section aria-label="Pedidos del comprador" className="orders-api-list">
          {state.page.items.map((order: ApiOrder) => (
            <article className="orders-api-card" key={order.id}>
              <div className="orders-api-card__main">
                <div>
                  <strong>Pedido {order.id}</strong>
                  <small>Creado {formatOrderDate(order.fechaCreacion)}</small>
                </div>
                <strong>{formatCRC(order.montoCrc)}</strong>
              </div>
              <div className="orders-api-card__meta">
                <Badge variant={statusVariant(order.estado)}>{order.estado}</Badge>
                <span>{order.esPyme ? 'Compra PYME' : 'Compra regular'}</span>
                <span>{order.items.length} {order.items.length === 1 ? 'artículo' : 'artículos'}</span>
              </div>
              <Button onClick={() => setSelectedOrderId(order.id)} size="sm" variant="secondary">Ver detalle</Button>
            </article>
          ))}
        </section>
      )}
      {state.status === 'success' && <TablePagination
        currentPage={state.page.numeroDePagina}
        disabled={false}
        itemLabel="pedidos"
        label="Paginación de pedidos"
        onPageChange={setPageNumber}
        pageSize={state.page.cantidadPorPagina}
        totalItems={state.page.cantidadTotalDeItems}
        totalPages={state.page.totalDePaginas}
      />}
      {selectedOrderId && <ApiOrderDetailDialog orderId={selectedOrderId} onClose={() => setSelectedOrderId(null)} />}
    </div>
  )
}
