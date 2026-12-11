import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { routePatterns } from '../../../app/router/paths'
import { useAppServices } from '../../../app/services'
import type { SolicitudPyme, Usuario } from '../../../domain'
import { Alert, Badge, Button, EmptyState, Notification, Skeleton, useToast } from '../../../shared/ui'
import { Textarea } from '../../../shared/ui'
import { useAuth } from '../../auth/state'
import { pymeApi, type ApiPymeRequest } from '../../../api/services'
import { ApiAccreditationRequestDetail } from '../../accreditation/components'
import { getAvailablePymeCertificate, getPymeErrorMessage, savePymeCertificate } from '../../accreditation/api-accreditation'
import { ApiHttpError } from '../../../api/http-client'
import { formatAdminDate } from './admin-utils'
import './admin-pages.css'

export function AdminAccreditationDetailPage() {
  const { requestId } = useParams()
  const { pyme, users } = useAppServices()
  const { authMode } = useAuth()
  const [request, setRequest] = useState<SolicitudPyme>()
  const [buyer, setBuyer] = useState<Usuario>()
  const [loading, setLoading] = useState(Boolean(requestId))
  const [decision, setDecision] = useState<'approved' | 'rejected'>()

  useEffect(() => {
    if (authMode === 'api') return
    let active = true
    void Promise.all([pyme.listRequests(), users.list()]).then(([requests, directory]) => {
      if (!active) return
      const found = requests.find((item) => item.id === requestId)
      setRequest(found)
      setBuyer(directory.find((user) => user.id === found?.usuarioId))
      setLoading(false)
    })
    return () => { active = false }
  }, [authMode, pyme, requestId, users])

  if (authMode === 'api') {
    return requestId
      ? <ApiAdminAccreditationDetail key={requestId} requestId={requestId} />
      : <EmptyState action={<Link to={routePatterns.adminAccreditations}>Volver a solicitudes</Link>} description="El identificador del expediente no es válido." title="Expediente no encontrado" />
  }
  if (loading) return <Skeleton height="30rem" />
  if (!request) return <EmptyState action={<Link to={routePatterns.adminAccreditations}>Volver a solicitudes</Link>} description="La solicitud indicada no existe en los datos demostrativos." title="Expediente no encontrado" />

  return (
    <section className="admin-page">
      <header className="admin-page__header admin-page__header--detail">
        <div>
          <h1
            aria-label="Revisar solicitud PYME"
            className="dashboard-page-title"
          >
            Expediente #{request.id}
          </h1>
          <p>Solicitante: {buyer ? `${buyer.nombre} ${buyer.apellidos}` : 'Comprador'} · Radicado: {formatAdminDate(request.fechaSolicitud)}</p>
        </div>
        <Badge variant={request.estado === 'aprobada' ? 'success' : request.estado === 'rechazada' ? 'danger' : 'warning'}>{request.estado}</Badge>
      </header>

      <Alert title="Expediente demostrativo">
        Los datos y cambios de esta vista pertenecen al escenario local y no
        modifican registros de la API.
      </Alert>
      {decision && <Notification title="Dictamen simulado registrado" variant={decision === 'approved' ? 'success' : 'warning'} message="La decisión pertenece al escenario demostrativo." />}

      <div className="admin-detail-layout">
        <div className="admin-detail-main">
          <section className="admin-panel">
            <header><h2>Datos de la Empresa y Razón Social</h2><Badge variant="success">Identidad verificada</Badge></header>
            <dl className="admin-description-list">
              <div><dt>Nombre comercial</dt><dd>{request.nombreComercial}</dd></div>
              <div><dt>Identificación del negocio</dt><dd>{request.identificacionNegocio}</dd></div>
              <div><dt>Actividad económica</dt><dd>{request.actividadEconomica}</dd></div>
              <div><dt>Correo del solicitante</dt><dd>{buyer?.correo ?? 'No disponible'}</dd></div>
            </dl>
          </section>
          <section className="admin-panel">
            <header><h2>Documentos de Respaldo</h2><span>{request.documentos.length} archivo(s)</span></header>
            <ul className="admin-documents">
              {request.documentos.map((document) => <li key={document}><span>▣</span><div><strong>{document.split('/').at(-1)}</strong><small>Documento demostrativo para cotejo manual</small></div><Button size="sm" variant="secondary">Previsualizar</Button></li>)}
            </ul>
          </section>
        </div>
        <aside className="admin-panel admin-decision-panel">
          <h2>Decisión administrativa</h2>
          <p>Registra un dictamen visual para esta solicitud del escenario demostrativo.</p>
          <label>Fecha de inicio<input type="date" defaultValue="2026-11-12" /></label>
          <label>Fecha de vencimiento<input type="date" defaultValue="2027-11-12" /></label>
          <label>Beneficio comercial<select defaultValue="standard"><option value="standard">Tarifa PYME estándar</option><option value="plus">Tarifa PYME Plus</option></select></label>
          <Button onClick={() => setDecision('approved')} variant="primary">Aprobar solicitud</Button>
          <Button onClick={() => setDecision('rejected')} variant="danger">Rechazar solicitud</Button>
        </aside>
      </div>
    </section>
  )
}

export function ApiAdminAccreditationDetail({
  inModal = false,
  onResolved,
  requestId,
}: {
  readonly inModal?: boolean
  readonly onResolved?: () => void
  readonly requestId: string
}) {
  const { signOut } = useAuth()
  const [request, setRequest] = useState<ApiPymeRequest>()
  const [loading, setLoading] = useState(true)
  const [resolving, setResolving] = useState(false)
  const [certificate, setCertificate] = useState<Blob>()
  const [certificateError, setCertificateError] = useState('')
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [error, setError] = useState('')
  const notify = useToast()

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const value = await pymeApi.getById(requestId, signal)
        if (signal.aborted) return
        setRequest(value)
      } catch (cause) {
        if (cause instanceof ApiHttpError && cause.status === 401) await signOut()
        if (!signal.aborted) setError(getPymeErrorMessage(cause, 'No fue posible consultar el expediente.'))
        return
      } finally {
        if (!signal.aborted) setLoading(false)
      }

      try {
        const pdf = await getAvailablePymeCertificate(requestId, signal)
        if (!signal.aborted) setCertificate(pdf)
      } catch (cause) {
        if (cause instanceof ApiHttpError && cause.status === 401) await signOut()
        if (!signal.aborted) setCertificateError(getPymeErrorMessage(cause, 'No fue posible consultar la constancia.'))
      }
    }

    void load()
    return () => controller.abort()
  }, [requestId, signOut])

  const resolve = async (estado: 'Aprobada' | 'Rechazada') => {
    if (resolving) return
    const motivoRechazo = reason.trim()
    if (estado === 'Rechazada' && !motivoRechazo) {
      setReasonError('El motivo de rechazo es obligatorio.')
      return
    }
    setReasonError('')
    setResolving(true)
    try {
      const updated = await pymeApi.resolve(requestId, { estado, ...(estado === 'Rechazada' ? { motivoRechazo } : {}) })
      setRequest(updated)
      notify({ title: 'Dictamen registrado', message: `La solicitud fue ${estado === 'Aprobada' ? 'aprobada' : 'rechazada'} correctamente.`, variant: 'success' })
      onResolved?.()
    } catch (cause) {
      if (cause instanceof ApiHttpError && cause.status === 401) await signOut()
      notify({ title: 'No se pudo registrar el dictamen', message: getPymeErrorMessage(cause), variant: 'danger' })
    } finally {
      setResolving(false)
    }
  }

  if (loading) return <Skeleton label="Cargando expediente" lines={5} />

  const showDecision = !inModal || request?.estado !== 'Aprobada'

  return (
    <section className="admin-page">
      {!inModal && (
        <header className="admin-page__header admin-page__header--detail">
          <div>
            <h1 aria-label="Revisar solicitud PYME" className="dashboard-page-title">Expediente #{requestId}</h1>
            <Link to={routePatterns.adminAccreditations}>Volver a solicitudes</Link>
          </div>
        </header>
      )}
      {error && <Alert title="No se pudo completar la operación" variant="danger">{error}</Alert>}
      {certificateError && <Alert variant="warning">{certificateError}</Alert>}
      {request && <div className={showDecision ? 'admin-detail-layout' : undefined}>
        <div className="admin-detail-main">
          <ApiAccreditationRequestDetail
            inModal={inModal}
            onDownload={certificate ? () => savePymeCertificate(requestId, certificate) : undefined}
            request={request}
          />
        </div>
        {showDecision && <aside className="admin-panel admin-decision-panel">
          <h2>Decisión administrativa</h2>
          {request.estado === 'Pendiente' ? <>
            <Textarea disabled={resolving} error={reasonError} label="Motivo de rechazo" hint="Obligatorio para rechazar." onChange={(event) => setReason(event.currentTarget.value)} rows={3} value={reason} />
            <div className="admin-decision-actions">
              <Button disabled={resolving} loading={resolving} onClick={() => void resolve('Aprobada')} variant="primary">
                <span aria-hidden="true">✓</span> Aceptar
              </Button>
              <Button disabled={resolving} loading={resolving} onClick={() => void resolve('Rechazada')} variant="danger">
                <span aria-hidden="true">×</span> Rechazar
              </Button>
            </div>
          </> : <Alert title="Solicitud resuelta">Esta solicitud ya tiene un dictamen y no admite otra resolución.</Alert>}
        </aside>}
      </div>}
    </section>
  )
}
