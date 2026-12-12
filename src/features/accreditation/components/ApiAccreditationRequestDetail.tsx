import { TransactionUser } from '../../../shared/ui/TransactionUser'
import type { ApiPymeRequest } from '../../../api/services'
import { Badge, Button } from '../../../shared/ui'
import { formatAccreditationDate } from './formatAccreditationDate'
import '../pages/accreditation-page.css'

const variants = { Aprobada: 'success', Pendiente: 'warning', Rechazada: 'danger' } as const

export function ApiAccreditationRequestDetail({
  inModal = false,
  onDownload,
  request,
}: {
  readonly inModal?: boolean
  readonly onDownload?: () => void
  readonly request: ApiPymeRequest
}) {
  const submittedDate = formatAccreditationDate(request.fechaCreacion)

  return (
    <section className="accreditation-card api-accreditation-detail">
      <header>
        <div>
          <h2>Solicitud {request.id ? `#${request.id}` : ''}</h2>
          {!inModal && <p>Presentada el {submittedDate}</p>}
        </div>
        <Badge variant={variants[request.estado]}>{request.estado}</Badge>
      </header>
      <dl>
        {request.usuario && <div><dt>Solicitante</dt><dd><TransactionUser user={request.usuario} detail /></dd></div>}
        <div><dt>Empresa</dt><dd>{request.nombreEmpresa}</dd></div>
        <div><dt>Identificación</dt><dd>{request.identificacionEmpresa}</dd></div>
        {inModal && <div><dt>Fecha de solicitud</dt><dd>{submittedDate}</dd></div>}
        <div><dt>Última actualización</dt><dd>{formatAccreditationDate(request.fechaModificacion)}</dd></div>
        <div className="api-accreditation-detail__observations">
          <dt>Observaciones</dt>
          <dd>{request.observaciones || 'Sin observaciones'}</dd>
        </div>
      </dl>
      {request.estado === 'Rechazada' && <p className="accreditation-status-card__reason">Motivo de rechazo: {request.motivoRechazo || 'No indicado'}</p>}
      {onDownload && (
        <Button onClick={onDownload} size="sm" variant="secondary">
          Descargar constancia PDF
        </Button>
      )}
    </section>
  )
}
