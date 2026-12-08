import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { routePatterns } from '../../../app/router/paths'
import { useAppServices } from '../../../app/services'
import type { SolicitudPyme, Usuario } from '../../../domain'
import { Alert, Badge, Button, EmptyState, Skeleton } from '../../../shared/ui'
import { Textarea } from '../../../shared/ui'
import { useAuth } from '../../auth/state'
import { pymeApi, type ApiPymeRequest } from '../../../api/services'
import { ApiAccreditationRequestDetail } from '../../accreditation/components'
import { downloadPymeCertificate, getPymeErrorMessage } from '../../accreditation/api-accreditation'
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
    return <ApiAdminAccreditationDetailPage requestId={requestId} />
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
      {decision && <Alert title="Dictamen simulado registrado" variant={decision === 'approved' ? 'success' : 'warning'}>La decisión se mantiene únicamente en esta vista hasta que el backend exponga la operación administrativa.</Alert>}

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

function ApiAdminAccreditationDetailPage({ requestId }: { readonly requestId?: string }) {
  const [request, setRequest] = useState<ApiPymeRequest>()
  const [loading, setLoading] = useState(true)
  const [resolving, setResolving] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!requestId) return
    let active = true
    void pymeApi.getById(requestId)
      .then((value) => { if (active) setRequest(value) })
      .catch((cause) => { if (active) setError(getPymeErrorMessage(cause, 'No fue posible consultar el expediente.')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [requestId])

  const resolve = async (estado: 'Aprobada' | 'Rechazada') => {
    if (!requestId || resolving) return
    const motivoRechazo = reason.trim()
    if (estado === 'Rechazada' && !motivoRechazo) {
      setReasonError('El motivo de rechazo es obligatorio.')
      return
    }
    setReasonError('')
    setError('')
    setSuccess('')
    setResolving(true)
    try {
      const updated = await pymeApi.resolve(requestId, { estado, ...(estado === 'Rechazada' ? { motivoRechazo } : {}) })
      setRequest(updated)
      setSuccess(`La solicitud fue ${estado === 'Aprobada' ? 'aprobada' : 'rechazada'} correctamente.`)
    } catch (cause) {
      setError(getPymeErrorMessage(cause, 'No fue posible registrar el dictamen.'))
    } finally {
      setResolving(false)
    }
  }

  const download = async () => {
    if (!requestId || downloading) return
    setDownloading(true)
    setError('')
    try { await downloadPymeCertificate(requestId) }
    catch (cause) { setError(getPymeErrorMessage(cause, 'No fue posible descargar la constancia.')) }
    finally { setDownloading(false) }
  }

  if (loading) return <Skeleton height="30rem" />
  if (!requestId || (!request && !error)) return <EmptyState action={<Link to={routePatterns.adminAccreditations}>Volver a solicitudes</Link>} description="El identificador del expediente no es válido." title="Expediente no encontrado" />

  return (
    <section className="admin-page">
      <header className="admin-page__header admin-page__header--detail"><div><h1 aria-label="Revisar solicitud PYME" className="dashboard-page-title">Expediente #{requestId}</h1><Link to={routePatterns.adminAccreditations}>Volver a solicitudes</Link></div></header>
      {error && <Alert title="No se pudo completar la operación" variant="danger">{error}</Alert>}
      {success && <Alert title="Dictamen registrado" variant="success">{success}</Alert>}
      {request && <div className="admin-detail-layout">
        <div className="admin-detail-main"><ApiAccreditationRequestDetail downloading={downloading} onDownload={() => void download()} request={request} /></div>
        <aside className="admin-panel admin-decision-panel">
          <h2>Decisión administrativa</h2>
          {request.estado === 'Pendiente' ? <>
            <p>La aprobación y la vigencia de la acreditación son conceptos distintos. Este expediente solo expone el estado de la solicitud.</p>
            <Textarea disabled={resolving} error={reasonError} label="Motivo de rechazo" onChange={(event) => setReason(event.currentTarget.value)} required value={reason} />
            <Button disabled={resolving} loading={resolving} onClick={() => void resolve('Aprobada')} variant="primary">Aprobar solicitud</Button>
            <Button disabled={resolving} loading={resolving} onClick={() => void resolve('Rechazada')} variant="danger">Rechazar solicitud</Button>
          </> : <Alert title="Solicitud resuelta">Esta solicitud ya tiene un dictamen y no admite otra resolución.</Alert>}
        </aside>
      </div>}
    </section>
  )
}
