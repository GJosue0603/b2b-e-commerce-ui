import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { paths } from '../../../app/router/paths'
import { useAppServices } from '../../../app/services'
import type { SolicitudPyme, Usuario } from '../../../domain'
import { Alert, Badge, KpiCard, Select, Skeleton, TablePagination, TextField } from '../../../shared/ui'
import { pymeApi, type ApiPage, type ApiPymeRequest, type ApiPymeRequestStatus } from '../../../api/services'
import { getPymeErrorMessage } from '../../accreditation/api-accreditation'
import { useAuth } from '../../auth/state'
import { formatAdminDate } from './admin-utils'
import './admin-pages.css'

interface AccreditationRow {
  readonly request: SolicitudPyme
  readonly user?: Usuario
}

export function AdminAccreditationsPage() {
  const { pyme, users } = useAppServices()
  const { authMode } = useAuth()
  const [rows, setRows] = useState<readonly AccreditationRow[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()

  useEffect(() => {
    if (authMode === 'api') return
    let active = true
    void Promise.all([pyme.listRequests(), users.list()])
      .then(([requests, directory]) => {
        if (!active) return
        const usersById = new Map(directory.map((user) => [user.id, user]))
        setRows(requests.map((request) => ({ request, user: usersById.get(request.usuarioId) })))
      })
      .catch(() => active && setError('No se pudo cargar el registro de solicitudes.'))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [authMode, pyme, users])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('es')
    if (!normalized) return rows
    return rows.filter(({ request, user }) =>
      `${request.id} ${request.nombreComercial} ${user?.nombre ?? ''} ${user?.apellidos ?? ''}`
        .toLocaleLowerCase('es')
        .includes(normalized),
    )
  }, [query, rows])

  const count = (status: SolicitudPyme['estado']) => rows.filter(({ request }) => request.estado === status).length

  if (authMode === 'api') {
    return <ApiAdminAccreditationsPage />
  }

  return (
    <section className="admin-page">
      <header className="admin-page__header">
        <div>
          <h1 aria-label="Solicitudes PYME" className="dashboard-page-title">
            Solicitudes de acreditación PYME
          </h1>
          <p>Revisión y dictamen manual de documentación legal para habilitación de tarifas B2B.</p>
        </div>
      </header>

      <div className="admin-kpis">
        <KpiCard label="Pendientes de revisión" tone="warning" value={count('pendiente')} />
        <KpiCard label="Solicitudes aprobadas" tone="success" value={count('aprobada')} />
        <KpiCard label="Solicitudes rechazadas" value={count('rechazada')} />
        <KpiCard label="Tiempo promedio" value="18.4 h" />
      </div>

      <div className="admin-toolbar">
        <TextField label="Buscar expediente" onChange={(event) => setQuery(event.target.value)} placeholder="Razón social, solicitante o expediente" type="search" value={query} />
        <span>{filtered.length} expedientes visibles</span>
      </div>

      {loading && <Skeleton height="24rem" />}
      {error && <Alert variant="danger">{error}</Alert>}
      {!loading && !error && (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead><tr><th>Expediente / Solicitante</th><th>Empresa</th><th>Fecha</th><th>Documentación</th><th>Estado</th><th>Dictamen</th></tr></thead>
            <tbody>
              {filtered.map(({ request, user }) => (
                <tr key={request.id}>
                  <td><Link to={paths.adminAccreditationDetail(request.id)}>{request.id}</Link><small>{user ? `${user.nombre} ${user.apellidos}` : 'Comprador'}</small></td>
                  <td><strong>{request.nombreComercial}</strong><small>{request.identificacionNegocio}</small></td>
                  <td>{formatAdminDate(request.fechaSolicitud)}</td>
                  <td>{request.documentos.length} archivo(s)</td>
                  <td><StatusBadge status={request.estado} /></td>
                  <td><Link className="admin-table__action" to={paths.adminAccreditationDetail(request.id)}>{request.estado === 'pendiente' ? 'Revisar' : 'Ver ficha'}</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Alert title="Gobernanza de cumplimiento">Los datos de esta vista son demostrativos y mantienen trazabilidad visual de cada expediente.</Alert>
    </section>
  )
}

const apiStatusVariants = { Aprobada: 'success', Pendiente: 'warning', Rechazada: 'danger' } as const

function ApiAdminAccreditationsPage() {
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState<ApiPymeRequestStatus | ''>('')
  const [result, setResult] = useState<ApiPage<ApiPymeRequest>>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setResult(await pymeApi.list({ mias: false, numeroDePagina: page, cantidadPorPagina: 10, ...(status ? { estado: status } : {}) }))
    } catch (reason) {
      setError(getPymeErrorMessage(reason, 'No fue posible cargar las solicitudes.'))
    } finally {
      setLoading(false)
    }
  }, [page, status])

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [load])

  return (
    <section className="admin-page">
      <header className="admin-page__header"><div><h1 aria-label="Solicitudes PYME" className="dashboard-page-title">Solicitudes de acreditación PYME</h1><p>Revisión administrativa de solicitudes registradas en la API.</p></div></header>
      <div className="admin-toolbar">
        <Select label="Filtrar por estado" onChange={(event) => { setStatus(event.currentTarget.value as ApiPymeRequestStatus | ''); setPage(1) }} value={status}><option value="">Todos los estados</option><option value="Pendiente">Pendiente</option><option value="Aprobada">Aprobada</option><option value="Rechazada">Rechazada</option></Select>
        <span>{result?.cantidadTotalDeItems ?? 0} expedientes</span>
      </div>
      {loading && <Skeleton height="24rem" />}
      {error && <Alert title="No se pudo cargar el registro" variant="danger">{error}</Alert>}
      {!loading && !error && result?.items.length === 0 && <Alert title="Sin solicitudes">No hay solicitudes para el filtro seleccionado.</Alert>}
      {!loading && !error && result && result.items.length > 0 && <>
        <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Expediente</th><th>Empresa</th><th>Fecha</th><th>Estado</th><th>Dictamen</th></tr></thead><tbody>
          {result.items.map((request) => request.id && <tr key={request.id}><td><Link to={paths.adminAccreditationDetail(request.id)}>{request.id}</Link></td><td><strong>{request.nombreEmpresa}</strong><small>{request.identificacionEmpresa}</small></td><td>{formatAdminDate(request.fechaCreacion)}</td><td><Badge variant={apiStatusVariants[request.estado]}>{request.estado}</Badge></td><td><Link className="admin-table__action" to={paths.adminAccreditationDetail(request.id)}>{request.estado === 'Pendiente' ? 'Revisar' : 'Ver ficha'}</Link></td></tr>)}
        </tbody></table></div>
        <TablePagination currentPage={result.numeroDePagina} disabled={loading} itemLabel="solicitudes" label="Paginación de solicitudes" onPageChange={setPage} pageSize={result.cantidadPorPagina} totalItems={result.cantidadTotalDeItems} totalPages={result.totalDePaginas} />
      </>}
    </section>
  )
}

function StatusBadge({ status }: { readonly status: SolicitudPyme['estado'] }) {
  return <Badge variant={status === 'aprobada' ? 'success' : status === 'rechazada' ? 'danger' : 'warning'}>{status}</Badge>
}
