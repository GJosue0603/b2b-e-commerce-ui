import { profileText } from '../../../shared/utils/profile'
import { TransactionUser } from '../../../shared/ui/TransactionUser'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { paths } from '../../../app/router/paths'
import { useAppServices } from '../../../app/services'
import type { SolicitudPyme, Usuario } from '../../../domain'
import { FilterIcon, SearchIcon } from '../../../shared/navigation/StoreIcons'
import { Alert, Badge, Button, KpiCard, Modal, Skeleton, TablePagination, TextField } from '../../../shared/ui'
import { pymeApi, type ApiPage, type ApiPymeListQuery, type ApiPymeRequest, type ApiPymeRequestStatus } from '../../../api/services'
import { ApiHttpError } from '../../../api/http-client'
import { getPymeErrorMessage } from '../../accreditation/api-accreditation'
import { useAuth } from '../../auth/state'
import { ApiAdminAccreditationDetail } from './AdminAccreditationDetailPage'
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
const pageSize = 10
const searchBatchSize = 100
const searchDelayMs = 300
const statusOptions = [
  { value: '', label: 'Todos los estados' },
  { value: 'Pendiente', label: 'Pendiente' },
  { value: 'Aprobada', label: 'Aprobada' },
  { value: 'Rechazada', label: 'Rechazada' },
] as const

function AccreditationStatusFilter({
  value,
  onChange,
}: {
  readonly value: ApiPymeRequestStatus | ''
  readonly onChange: (value: ApiPymeRequestStatus | '') => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panelId = useId()
  const label = statusOptions.find((option) => option.value === value)?.label

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  return (
    <div
      className="admin-accreditation-filter"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape') return
        event.stopPropagation()
        setOpen(false)
        trigger.current?.focus()
      }}
      ref={root}
    >
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-label={`Filtrar por estado: ${label}`}
        className="ui-control admin-accreditation-filter__trigger"
        data-filter-active={Boolean(value)}
        onClick={() => setOpen(!open)}
        ref={trigger}
        type="button"
      >
        <span className="admin-accreditation-filter__label">{label}</span>
        <FilterIcon className="admin-accreditation-filter__icon" width={20} height={20} />
      </button>
      <ul className="admin-accreditation-filter__options" hidden={!open} id={panelId}>
        {statusOptions.map((option) => (
          <li key={option.value}>
            <button
              aria-pressed={value === option.value}
              onClick={() => {
                setOpen(false)
                trigger.current?.focus()
                if (option.value !== value) onChange(option.value)
              }}
              type="button"
            >
              {option.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function normalizeSearch(value: string) {
  return value.trim().toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '')
}

async function searchRequests(filters: ApiPymeListQuery, query: string, signal: AbortSignal) {
  const matches: ApiPymeRequest[] = []
  let page = 1
  let totalPages = 1

  while (page <= totalPages) {
    signal.throwIfAborted()
    const result = await pymeApi.list({
      ...filters,
      numeroDePagina: page,
      cantidadPorPagina: searchBatchSize,
    }, signal)
    matches.push(...result.items.filter((request) =>
      [request.id, request.nombreEmpresa, request.identificacionEmpresa, profileText(request.usuario)].some(
        (field) => field && normalizeSearch(field).includes(query),
      ),
    ))
    totalPages = result.totalDePaginas
    page++
  }

  return matches
}

function ApiAdminAccreditationsPage() {
  const { signOut } = useAuth()
  const [page, setPage] = useState(1)
  const [reviewId, setReviewId] = useState<string>()
  const [draftQuery, setDraftQuery] = useState('')
  const [filters, setFilters] = useState<{ status: ApiPymeRequestStatus | ''; query: string }>({ status: '', query: '' })
  const [response, setResponse] = useState<{
    filters: typeof filters
    page: number
    data?: ApiPage<ApiPymeRequest> | ApiPymeRequest[]
    error?: string
  }>()
  const apiPage = filters.query ? 1 : page
  const typedQuery = normalizeSearch(draftQuery)

  useEffect(() => {
    if (typedQuery === filters.query) return
    const timer = window.setTimeout(() => {
      setPage(1)
      setFilters((current) => ({ ...current, query: typedQuery }))
    }, searchDelayMs)
    return () => window.clearTimeout(timer)
  }, [filters.query, typedQuery])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const params = { mias: false, estado: filters.status || undefined }

    async function load() {
      try {
        const data = filters.query
          ? await searchRequests(params, filters.query, signal)
          : await pymeApi.list({ ...params, numeroDePagina: apiPage, cantidadPorPagina: pageSize }, signal)
        if (signal.aborted) return
        const lastPage = Math.max(1, Array.isArray(data) ? Math.ceil(data.length / pageSize) : data.totalDePaginas)
        setPage((currentPage) => Math.min(currentPage, lastPage))
        setResponse({ filters, page: apiPage, data })
      } catch (reason) {
        if (!signal.aborted) {
          if (reason instanceof ApiHttpError && reason.status === 401) await signOut()
          setResponse({ filters, page: apiPage, error: getPymeErrorMessage(reason, 'No fue posible cargar las solicitudes.') })
        }
      }
    }

    void load()
    return () => controller.abort()
  }, [apiPage, filters, signOut])

  const current = response?.filters === filters && response.page === apiPage ? response : undefined
  const { data, error } = current ?? {}
  const loading = !current
  const result = Array.isArray(data)
    ? {
        items: data.slice((page - 1) * pageSize, page * pageSize),
        numeroDePagina: page,
        cantidadPorPagina: pageSize,
        cantidadTotalDeItems: data.length,
        totalDePaginas: Math.ceil(data.length / pageSize),
      }
    : data

  return (
    <section className="admin-page">
      <header className="admin-page__header"><div><h1 aria-label="Solicitudes PYME" className="dashboard-page-title">Solicitudes de acreditación PYME</h1><p>Revisión administrativa de solicitudes registradas en la API.</p></div></header>
      <div className="admin-toolbar admin-toolbar--accreditations">
        <form role="search" aria-label="Solicitudes PYME" onSubmit={(event) => {
          event.preventDefault()
          setPage(1)
          setFilters({ ...filters, query: typedQuery })
        }}>
          <TextField label="Buscar expediente" onChange={(event) => setDraftQuery(event.currentTarget.value)} placeholder="Expediente, empresa, identificación, solicitante o correo" type="search" value={draftQuery} />
          <AccreditationStatusFilter
            onChange={(status) => {
              setPage(1)
              setFilters({ status, query: typedQuery })
            }}
            value={filters.status}
          />
          <Button aria-label="Buscar" title="Buscar" type="submit">
            <span className="admin-accreditation-search__label">Buscar</span>
            <SearchIcon className="admin-accreditation-search__icon" width={20} height={20} />
          </Button>
        </form>
        {result && <span role="status">{result.cantidadTotalDeItems} expedientes</span>}
      </div>
      {loading && <Skeleton height="24rem" />}
      {error && <Alert title="No se pudo cargar el registro" variant="danger">{error}</Alert>}
      {!loading && !error && result?.items.length === 0 && <Alert title="Sin solicitudes">No hay solicitudes que coincidan con los criterios aplicados.</Alert>}
      {!loading && !error && result && result.items.length > 0 && <>
        <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>Expediente</th><th>Empresa</th><th>Solicitante</th><th>Fecha</th><th>Estado</th><th>Dictamen</th></tr></thead><tbody>
          {result.items.map((request) => {
            const id = request.id
            if (!id) return null

            return (
              <tr key={id}>
                <td><Link to={paths.adminAccreditationDetail(id)}>{id}</Link></td>
                <td><strong>{request.nombreEmpresa}</strong><small>{request.identificacionEmpresa}</small></td>
                <td><TransactionUser user={request.usuario} /></td>
                <td>{formatAdminDate(request.fechaCreacion)}</td>
                <td><Badge variant={apiStatusVariants[request.estado]}>{request.estado}</Badge></td>
                <td>
                  <Button aria-haspopup="dialog" onClick={() => setReviewId(id)} size="sm">
                    {request.estado === 'Pendiente' ? 'Revisar' : 'Ver ficha'}
                  </Button>
                </td>
              </tr>
            )
          })}
        </tbody></table></div>
        <TablePagination currentPage={result.numeroDePagina} disabled={loading} itemLabel="solicitudes" label="Paginación de solicitudes" onPageChange={setPage} pageSize={result.cantidadPorPagina} totalItems={result.cantidadTotalDeItems} totalPages={result.totalDePaginas} />
      </>}
      <Modal
        className="accreditation-request-modal admin-accreditation-modal"
        closeLabel="Cerrar expediente"
        onClose={() => setReviewId(undefined)}
        open={Boolean(reviewId)}
        size="lg"
        title="Expediente de acreditación PYME"
      >
        {reviewId && (
          <ApiAdminAccreditationDetail
            inModal
            key={reviewId}
            onResolved={() => setFilters((currentFilters) => ({ ...currentFilters }))}
            requestId={reviewId}
          />
        )}
      </Modal>
    </section>
  )
}

function StatusBadge({ status }: { readonly status: SolicitudPyme['estado'] }) {
  return <Badge variant={status === 'aprobada' ? 'success' : status === 'rechazada' ? 'danger' : 'warning'}>{status}</Badge>
}
