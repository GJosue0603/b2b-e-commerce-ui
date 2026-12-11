import { useCallback, useEffect, useId, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { AcreditacionPyme, SolicitudPyme } from '../../../domain'
import { useAppServices } from '../../../app/services'
import { Alert, Badge, Button, DataTable, DropdownSelect, EmptyState, Modal, Notification, Skeleton, TablePagination, TextField, type DataTableColumn } from '../../../shared/ui'
import { pymeApi, type ApiPage, type ApiPymeRequest } from '../../../api/services'
import type { ApiPymeRequestStatus } from '../../../api/services/pyme/contracts'
import { ApiHttpError } from '../../../api/http-client'
import type { AsyncState } from '../../../services'
import type { DemoScenarioId } from '../../../services'
import { useAuth } from '../../auth/state'
import { AccreditationHistory, AccreditationRequestForm, AccreditationStatusCard } from '../components'
import { AccreditationRequestModalContent } from '../components/AccreditationRequestModalContent'
import { getPymeErrorMessage } from '../api-accreditation'
import { useCreatePymeRequest } from '../useCreatePymeRequest'
import {
  resolveAccreditationStatus,
  type AccreditationDisplayStatus,
} from '../usecases'
import './accreditation-page.css'

interface AccreditationData {
  readonly accreditations: readonly AcreditacionPyme[]
  readonly requests: readonly SolicitudPyme[]
}

type PreviewStatus = Exclude<AccreditationDisplayStatus, 'none'>
const API_REQUEST_PAGE_SIZE = 25

const previewOptions = [
  { id: 'pending', label: 'Pendiente', scenarioId: 'buyer-pyme-pending' },
  { id: 'rejected', label: 'Rechazada', scenarioId: 'buyer-pyme-rejected' },
  { id: 'active', label: 'Activa', scenarioId: 'buyer-pyme-active' },
  { id: 'expired', label: 'Vencida', scenarioId: 'buyer-pyme-expired' },
  { id: 'revoked', label: 'Revocada', scenarioId: 'buyer-pyme-revoked' },
] as const satisfies readonly {
  readonly id: PreviewStatus
  readonly label: string
  readonly scenarioId: DemoScenarioId
}[]

export function AccreditationStatusPage() {
  const location = useLocation()
  const { demoSession, pyme } = useAppServices()
  const { authMode, user } = useAuth()
  const [state, setState] = useState<AsyncState<AccreditationData>>({
    status: 'loading',
  })
  const submitted = Boolean(
    (location.state as { submittedRequestId?: string } | null)
      ?.submittedRequestId,
  )

  const load = useCallback(async () => {
    if (!user || authMode === 'api') return
    setState({ status: 'loading' })
    try {
      const [requests, accreditations] = await Promise.all([
        pyme.listRequestsByUser(user.id),
        pyme.getAccreditationsByUser(user.id),
      ])
      setState({ status: 'success', data: { accreditations, requests } })
    } catch (reason) {
      setState({
        status: 'error',
        error:
          reason instanceof Error
            ? reason
            : new Error('No fue posible consultar la acreditación.'),
      })
    }
  }, [authMode, pyme, user])

  const preview = async (status: PreviewStatus) => {
    const option = previewOptions.find((item) => item.id === status)
    if (!option) return
    setState({ status: 'loading' })
    try {
      const session = await demoSession.getByScenario(option.scenarioId)
      if (!session.user) throw new Error('El escenario no tiene comprador.')
      const [requests, accreditations] = await Promise.all([
        pyme.listRequestsByUser(session.user.id),
        pyme.getAccreditationsByUser(session.user.id),
      ])
      setState({ status: 'success', data: { accreditations, requests } })
    } catch (reason) {
      setState({
        status: 'error',
        error:
          reason instanceof Error
            ? reason
            : new Error('No fue posible cargar la vista demostrativa.'),
      })
    }
  }

  useEffect(() => {
    if (authMode === 'api') return
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [authMode, load])

  if (authMode === 'api') {
    return <ApiAccreditationStatusPage />
  }

  return (
    <div className="container accreditation-page accreditation-status-page">
      <header className="accreditation-page__header">
          <h1 className="accreditation-status-page__title">Mi acreditación PYME o MicroPYME</h1>
        <p>
          Consulta por separado el trámite administrativo y la vigencia del
          beneficio comercial.
        </p>
      </header>
      <Alert title="Vista de demostración">
        Los estados y solicitudes de esta sesión provienen de mocks locales.
        Activa VITE_AUTH_MODE=api para consultar registros persistentes.
      </Alert>
      {submitted && (
        <Notification title="Solicitud registrada" variant="success" message="Tu solicitud quedó pendiente en los datos demostrativos." />
      )}
      {state.status === 'loading' && (
        <Skeleton label="Consultando acreditación" lines={5} />
      )}
      {state.status === 'error' && (
        <Alert title="No pudimos consultar el estado" variant="danger">
          <p>{state.error.message}</p>
          <Button onClick={() => void load()} size="sm" variant="secondary">
            Reintentar
          </Button>
        </Alert>
      )}
      {state.status === 'success' && (
        <AccreditationContent data={state.data} onPreview={preview} />
      )}
    </div>
  )
}

const apiStatusVariants = { Aprobada: 'success', Pendiente: 'warning', Rechazada: 'danger' } as const

function ApiAccreditationStatusPage() {
  const { signOut } = useAuth()
  const createFormId = useId()
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<ApiPymeRequestStatus | ''>('')
  const [query, setQuery] = useState('')
  const [reload, setReload] = useState(0)
  const [result, setResult] = useState<ApiPage<ApiPymeRequest>>()
  const [selectedId, setSelectedId] = useState<string>()
  const [createOpen, setCreateOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const apiRequest = useCreatePymeRequest(() => {
    setCreateOpen(false)
    setStatusFilter('')
    setQuery('')
    setPage(1)
    setReload((value) => value + 1)
  })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      setLoading(true)
      setError('')
      try {
        const response = await pymeApi.list({
          mias: true,
          ...(statusFilter ? { estado: statusFilter } : {}),
          numeroDePagina: page,
          cantidadPorPagina: API_REQUEST_PAGE_SIZE,
        }, signal)
        if (!signal.aborted) setResult(response)
      } catch (reason) {
        if (!signal.aborted) {
          if (reason instanceof ApiHttpError && reason.status === 401) await signOut()
          setError(getPymeErrorMessage(reason, 'No fue posible consultar tus solicitudes.'))
        }
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }

    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [page, reload, signOut, statusFilter])

  const normalizeSearch = (value: string) => value.trim().toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '')
  const normalizedQuery = normalizeSearch(query)
  const visibleRequests = (result?.items ?? []).filter((request) =>
    !normalizedQuery || [request.id, request.nombreEmpresa, request.identificacionEmpresa]
      .some((value) => value && normalizeSearch(value).includes(normalizedQuery)),
  )
  const requestColumns: readonly DataTableColumn<ApiPymeRequest>[] = [
    { id: 'case', header: 'Expediente', render: (request) => request.id ?? 'Desconocido' },
    { id: 'company', header: 'Empresa', render: (request) => <><strong>{request.nombreEmpresa}</strong><small>{request.identificacionEmpresa}</small></> },
    { id: 'date', header: 'Fecha de creación', render: (request) => formatApiRequestDate(request.fechaCreacion) },
    { id: 'status', header: 'Estado', render: (request) => <><Badge variant={apiStatusVariants[request.estado]}>{request.estado}</Badge>{request.estado === 'Rechazada' && request.motivoRechazo && <small>{request.motivoRechazo}</small>}</> },
    { id: 'actions', header: 'Acciones', align: 'right', render: (request) => request.id ? <Button aria-haspopup="dialog" onClick={() => setSelectedId(request.id ?? undefined)} size="sm" variant="secondary">Ver detalle</Button> : '—' },
  ]

  return (
    <div className="container accreditation-page accreditation-status-page">
      <header className="accreditation-page__header accreditation-status-page__header">
        <div>
          <h1 className="accreditation-status-page__title">Mi acreditación PYME</h1>
          <p>Consulta el estado administrativo y la constancia enviada.</p>
        </div>
        <Button aria-haspopup="dialog" onClick={() => setCreateOpen(true)}>
          Crear solicitud
        </Button>
      </header>
      <div className="accreditation-status-toolbar">
        <TextField label="Buscar en esta página" onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Expediente, empresa o identificación" type="search" value={query} />
        <DropdownSelect<ApiPymeRequestStatus | ''>
          label="Estado de solicitud"
          onChange={(value) => { setStatusFilter(value); setPage(1) }}
          options={[
            { label: 'Todos los estados', value: '' },
            { label: 'Pendiente', value: 'Pendiente' },
            { label: 'Aprobada', value: 'Aprobada' },
            { label: 'Rechazada', value: 'Rechazada' },
          ]}
          value={statusFilter}
        />
      </div>
      {error && <Alert title="No pudimos completar la consulta" variant="danger"><p>{error}</p><Button onClick={() => setReload((value) => value + 1)} size="sm" variant="secondary">Reintentar</Button></Alert>}
      {loading && <Skeleton label="Consultando solicitudes" lines={5} />}
      {!loading && result && result.items.length === 0 && <EmptyState description={statusFilter ? `No tienes solicitudes con estado ${statusFilter}.` : 'Todavía no tienes solicitudes de acreditación registradas.'} title="Sin solicitudes" />}
      {!loading && result && result.items.length > 0 && visibleRequests.length === 0 && <EmptyState description="Prueba con otro expediente, empresa o identificación; la búsqueda revisa esta página." title="No hay solicitudes que coincidan" />}
      {!loading && result && visibleRequests.length > 0 && (
        <section className="accreditation-history" aria-labelledby="api-history-title">
          <h2 id="api-history-title">Historial de solicitudes</h2>
          <DataTable caption="Historial de mis solicitudes PYME" columns={requestColumns} getRowKey={(request) => request.id ?? `${request.nombreEmpresa}-${request.fechaCreacion}`} rows={visibleRequests} />
        </section>
      )}
      {!loading && result && result.cantidadTotalDeItems > 0 && <TablePagination currentPage={result.numeroDePagina} disabled={loading} itemLabel="solicitudes" label="Paginación del historial" onPageChange={setPage} pageSize={result.cantidadPorPagina} totalItems={result.cantidadTotalDeItems} totalPages={result.totalDePaginas} />}
      <Modal
        className="accreditation-request-modal accreditation-create-modal"
        closeLabel="Cerrar formulario"
        closeOnBackdrop={false}
        dismissible={!apiRequest.submitting}
        footer={createOpen && (
          <Button aria-label="Enviar solicitud de acreditación" form={createFormId} loading={apiRequest.submitting} type="submit">
            Enviar solicitud
          </Button>
        )}
        onClose={() => setCreateOpen(false)}
        open={createOpen}
        title="Crear solicitud de acreditación PYME"
      >
        {createOpen && (
          <AccreditationRequestForm
            apiMode
            externalSubmitFormId={createFormId}
            loading={apiRequest.submitting}
            onSubmit={apiRequest.submit}
          />
        )}
      </Modal>
      <Modal
        className="accreditation-request-modal"
        closeLabel="Cerrar detalle"
        onClose={() => setSelectedId(undefined)}
        open={Boolean(selectedId)}
        title="Detalle de la solicitud"
      >
        {selectedId && <AccreditationRequestModalContent key={selectedId} requestId={selectedId} />}
      </Modal>
    </div>
  )
}

function formatApiRequestDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Fecha desconocida'
  return new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium' }).format(date)
}

function AccreditationContent({
  data,
  onPreview,
}: {
  readonly data: AccreditationData
  readonly onPreview: (status: PreviewStatus) => Promise<void>
}) {
  const model = resolveAccreditationStatus(
    data.requests,
    data.accreditations,
  )

  return (
    <>
      {import.meta.env.DEV && (
        <section className="accreditation-preview" aria-label="Vista demostrativa">
          <div>
            <strong>Vista demostrativa de acreditación</strong>
            <small>
              Cambia la presentación sin modificar la sesión del Comprador.
            </small>
          </div>
          <div aria-label="Estados de acreditación" role="group">
            {previewOptions.map((option) => (
              <button
                aria-pressed={model.status === option.id}
                key={option.id}
                onClick={() => void onPreview(option.id)}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="accreditation-status-summary">
        <AccreditationStatusCard model={model} />
        <aside className="accreditation-card accreditation-benefits">
          <h2>Beneficios del Programa PYME</h2>
          <ul>
            <li>Precios preferenciales aplicados automáticamente.</li>
            <li>Facturación electrónica para efectos fiscales.</li>
            <li>Línea de soporte técnico dedicada.</li>
          </ul>
          <Alert title="Requisitos de vigencia">Mantén actualizada la documentación legal para conservar el beneficio.</Alert>
        </aside>
      </div>
      <AccreditationHistory requests={data.requests} />
    </>
  )
}
