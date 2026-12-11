import { useEffect, useState } from 'react'
import type { ApiOrder } from '../../../api/contracts/orders'
import { ApiHttpError } from '../../../api/http-client'
import { ordersApi } from '../../../api/services/orders'
import { Alert, Badge, Button, Modal, Skeleton } from '../../../shared/ui'
import { formatCRC } from '../../../shared/utils/pricing'
import { useAuth } from '../../auth/state'
import { isOrderSessionExpired, orderApiErrorMessage } from '../order-api-errors'

export interface ApiOrderDetailDialogProps {
  readonly admin?: boolean
  readonly onAdminStatusUpdate?: (order: ApiOrder) => Promise<void>
  readonly orderId: string
  readonly onClose: () => void
  readonly statusUpdatePending?: boolean
}

type DetailState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'success'; readonly order: ApiOrder }

function formatOrderDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('es-CR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function statusVariant(status: ApiOrder['estado']): 'success' | 'primary' | 'neutral' {
  if (status === 'Entregado') return 'success'
  if (status === 'Enviado') return 'primary'
  return 'neutral'
}

export function ApiOrderDetailDialog({ admin = false, onAdminStatusUpdate, orderId, onClose, statusUpdatePending = false }: ApiOrderDetailDialogProps) {
  const { signOut } = useAuth()
  const [state, setState] = useState<DetailState>({ status: 'loading' })
  const [reloadKey, setReloadKey] = useState(0)
  const [statusError, setStatusError] = useState<string | null>(null)

  const updateStatus = async (order: ApiOrder) => {
    if (!onAdminStatusUpdate) return
    setStatusError(null)
    try {
      await onAdminStatusUpdate(order)
      setReloadKey((current) => current + 1)
    } catch (reason: unknown) {
      if (reason instanceof ApiHttpError && reason.status === 409) {
        setStatusError('El estado cambió antes de guardar. Se actualizó el pedido; revisa su estado actual.')
        setReloadKey((current) => current + 1)
      } else {
        setStatusError(orderApiErrorMessage(reason))
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const load = admin
      ? ordersApi.getAdminOrderById(orderId, { signal: controller.signal })
      : ordersApi.getMyOrderById(orderId, { signal: controller.signal })
    void load
      .then((order) => {
        if (active) setState({ status: 'success', order })
      })
      .catch(async (reason: unknown) => {
        if (controller.signal.aborted) return
        if (isOrderSessionExpired(reason)) await signOut()
        if (active) setState({ status: 'error', message: orderApiErrorMessage(reason) })
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [admin, orderId, reloadKey, signOut])

  return (
    <Modal
      className={admin ? 'api-order-detail-modal api-order-detail-modal--admin' : 'api-order-detail-modal'}
      description={admin ? 'Información del pedido, su estado y sus artículos.' : 'Detalle recibido desde el servicio de pedidos.'}
      onClose={onClose}
      open
      size="lg"
      title={`Pedido ${orderId}`}
    >
      {state.status === 'loading' && <div aria-label="Cargando detalle del pedido"><Skeleton height="12rem" /></div>}
      {state.status === 'error' && <Alert title="No pudimos cargar el pedido" variant="danger">
        {state.message}<Button onClick={() => { setState({ status: 'loading' }); setReloadKey((current) => current + 1) }} size="sm" variant="secondary">Reintentar</Button>
      </Alert>}
      {statusError && <Alert title="No se pudo actualizar el pedido" variant="danger">{statusError}</Alert>}
      {state.status === 'success' && <OrderDetails admin={admin} onUpdateStatus={admin ? updateStatus : undefined} order={state.order} statusUpdatePending={statusUpdatePending} />}
    </Modal>
  )
}

function OrderDetails({ admin, onUpdateStatus, order, statusUpdatePending }: { readonly admin: boolean; readonly onUpdateStatus?: (order: ApiOrder) => Promise<void>; readonly order: ApiOrder; readonly statusUpdatePending: boolean }) {
  const next = order.estado === 'Pagado' ? 'Enviado' : order.estado === 'Enviado' ? 'Entregado' : null
  return (
    <div className="api-order-detail">
      <dl className="api-order-detail__summary">
        <div><dt>Estado</dt><dd><Badge variant={statusVariant(order.estado)}>{order.estado}</Badge></dd></div>
        <div><dt>Monto del pedido</dt><dd><strong>{formatCRC(order.montoCrc)}</strong></dd></div>
        <div><dt>Acreditación PYME</dt><dd>{order.esPyme ? 'Sí' : 'No'}</dd></div>
        {admin && <div><dt>ID del usuario</dt><dd>{order.usuarioId}</dd></div>}
        <div><dt>Fecha de creación</dt><dd>{formatOrderDate(order.fechaCreacion)}</dd></div>
        <div><dt>Última modificación</dt><dd>{formatOrderDate(order.fechaModificacion)}</dd></div>
      </dl>
      <section aria-labelledby="api-order-items-title">
        <h3 id="api-order-items-title">Artículos ({order.items.length})</h3>
        {order.items.length === 0 ? (
          <p>El pedido no contiene artículos.</p>
        ) : (
          <ul className="api-order-detail__items">
            {order.items.map((item, index) => (
              <li key={`${item.productoId}-${index}`}>
                <span><strong>{item.nombreProducto}</strong><small>{item.cantidad} × {formatCRC(item.precioUnitarioCrc)} por unidad</small></span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {onUpdateStatus && next && <div className="api-order-detail__actions"><Button disabled={statusUpdatePending} loading={statusUpdatePending} onClick={() => void onUpdateStatus(order)}>{`Marcar ${next}`}</Button></div>}
    </div>
  )
}
