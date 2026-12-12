import { useMemo, useState } from 'react'
import type { SolicitudPyme } from '../../../domain'
import { Badge, DataTable, DropdownSelect, TablePagination, TextField, type BadgeVariant, type DataTableColumn } from '../../../shared/ui'
import { formatAccreditationDate } from './formatAccreditationDate'

export interface AccreditationHistoryProps {
  readonly requests: readonly SolicitudPyme[]
}

const requestVariants: Record<SolicitudPyme['estado'], BadgeVariant> = {
  aprobada: 'success',
  pendiente: 'primary',
  rechazada: 'danger',
}

const PAGE_SIZE = 25
type RequestStatusFilter = SolicitudPyme['estado'] | 'todas'

export function AccreditationHistory({ requests }: AccreditationHistoryProps) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<RequestStatusFilter>('todas')
  const [page, setPage] = useState(1)
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '')
    return requests.filter((request) => {
      const matchesStatus = status === 'todas' || request.estado === status
      const text = `${request.id} ${request.nombreComercial} ${request.identificacionNegocio}`
        .toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '')
      return matchesStatus && (!normalized || text.includes(normalized))
    })
  }, [query, requests, status])
  const visible = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const columns: readonly DataTableColumn<SolicitudPyme>[] = [
    { id: 'case', header: 'Expediente', render: (request) => request.id },
    { id: 'date', header: 'Fecha de creación', render: (request) => formatAccreditationDate(request.fechaSolicitud) },
    { id: 'company', header: 'Empresa', render: (request) => <><strong>{request.nombreComercial}</strong><small>{request.identificacionNegocio}</small></> },
    { id: 'status', header: 'Estado', render: (request) => <Badge variant={requestVariants[request.estado]}>{request.estado}</Badge> },
  ]

  return (
    <section className="accreditation-history" aria-labelledby="history-title">
      <h2 id="history-title">Historial de solicitudes</h2>
      <div className="accreditation-status-toolbar">
        <TextField label="Buscar en solicitudes" onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Expediente, empresa o identificación" type="search" value={query} />
        <DropdownSelect<RequestStatusFilter>
          label="Estado de solicitud"
          onChange={(value) => { setStatus(value); setPage(1) }}
          options={[
            { label: 'Todos los estados', value: 'todas' },
            { label: 'Pendiente', value: 'pendiente' },
            { label: 'Aprobada', value: 'aprobada' },
            { label: 'Rechazada', value: 'rechazada' },
          ]}
          value={status}
        />
      </div>
      {requests.length === 0 ? (
        <p>No hay solicitudes registradas.</p>
      ) : filtered.length === 0 ? (
        <p>No hay solicitudes que coincidan con los filtros.</p>
      ) : (
        <DataTable caption="Historial demostrativo de solicitudes PYME" columns={columns} getRowKey={(request) => request.id} rows={visible} />
      )}
      {filtered.length > 0 && <TablePagination currentPage={page} itemLabel="solicitudes" label="Paginación de solicitudes" onPageChange={setPage} pageSize={PAGE_SIZE} totalItems={filtered.length} />}
    </section>
  )
}
