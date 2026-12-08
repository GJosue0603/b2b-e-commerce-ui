import type { ApiPymeRequest } from '../../../api/services'
import { Badge, Button } from '../../../shared/ui'
import { formatAccreditationDate } from './formatAccreditationDate'
import '../pages/accreditation-page.css'

const variants = { Aprobada: 'success', Pendiente: 'warning', Rechazada: 'danger' } as const

export function ApiAccreditationRequestDetail({ downloading = false, onDownload, request }: { readonly downloading?: boolean; readonly onDownload: () => void; readonly request: ApiPymeRequest }) {
  return (
    <section className="accreditation-card api-accreditation-detail">
      <header><div><h2>Solicitud {request.id ? `#${request.id}` : ''}</h2><p>Presentada el {formatAccreditationDate(request.fechaCreacion)}</p></div><Badge variant={variants[request.estado]}>{request.estado}</Badge></header>
      <dl>
        <div><dt>Empresa</dt><dd>{request.nombreEmpresa}</dd></div>
        <div><dt>Identificación</dt><dd>{request.identificacionEmpresa}</dd></div>
        <div><dt>Observaciones</dt><dd>{request.observaciones || 'Sin observaciones'}</dd></div>
        <div><dt>Última actualización</dt><dd>{formatAccreditationDate(request.fechaModificacion)}</dd></div>
      </dl>
      {request.estado === 'Rechazada' && <p className="accreditation-status-card__reason">Motivo de rechazo: {request.motivoRechazo || 'No indicado'}</p>}
      <Button disabled={downloading} loading={downloading} onClick={onDownload} size="sm" variant="secondary">Descargar constancia PDF</Button>
    </section>
  )
}
