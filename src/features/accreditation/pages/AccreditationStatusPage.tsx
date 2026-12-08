import { useCallback, useEffect, useId, useState } from 'react'
import { useLocation } from 'react-router-dom'
import type { AcreditacionPyme, SolicitudPyme } from '../../../domain'
import { useAppServices } from '../../../app/services'
import { Alert, Button, Skeleton } from '../../../shared/ui'
import { Badge, Modal, TablePagination } from '../../../shared/ui'
import { pymeApi, type ApiPage, type ApiPymeRequest } from '../../../api/services'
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
    return <ApiAccreditationStatusPage submitted={submitted} />
  }

  return (
    <div className="container accreditation-page accreditation-status-page">
      <header className="accreditation-page__header">
        <h1>Mi acreditación PYME o MicroPYME</h1>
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
        <Alert title="Solicitud registrada" variant="success">
          Se guardó como Pendiente en los datos demostrativos. Todavía no activa
          PrecioPyme.
        </Alert>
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

function ApiAccreditationStatusPage({ submitted }: { readonly submitted: boolean }) {
  const createFormId = useId()
  const [page, setPage] = useState(1)
  const [reload, setReload] = useState(0)
  const [result, setResult] = useState<ApiPage<ApiPymeRequest>>()
  const [selectedId, setSelectedId] = useState<string>()
  const [createOpen, setCreateOpen] = useState(false)
  const [created, setCreated] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const apiRequest = useCreatePymeRequest(() => {
    setCreateOpen(false)
    setCreated(true)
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
        const response = await pymeApi.list({ mias: true, numeroDePagina: page, cantidadPorPagina: 10 }, signal)
        if (!signal.aborted) setResult(response)
      } catch (reason) {
        if (!signal.aborted) setError(getPymeErrorMessage(reason, 'No fue posible consultar tus solicitudes.'))
      } finally {
        if (!signal.aborted) setLoading(false)
      }
    }

    const timer = window.setTimeout(() => void load(), 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [page, reload])

  return (
    <div className="container accreditation-page accreditation-status-page">
      <header className="accreditation-page__header accreditation-status-page__header">
        <div>
          <h1>Mis solicitudes de acreditación PYME</h1>
          <p>Consulta el estado administrativo y la constancia enviada.</p>
        </div>
        <Button aria-haspopup="dialog" onClick={() => {
          apiRequest.resetError()
          setCreateOpen(true)
        }}>
          Crear solicitud
        </Button>
      </header>
      {(submitted || created) && <Alert title="Solicitud registrada" variant="success">El servidor recibió la solicitud y la dejó Pendiente.</Alert>}
      {error && <Alert title="No pudimos completar la consulta" variant="danger"><p>{error}</p><Button onClick={() => setReload((value) => value + 1)} size="sm" variant="secondary">Reintentar</Button></Alert>}
      {loading && <Skeleton label="Consultando solicitudes" lines={5} />}
      {!loading && result && result.items.length === 0 && <Alert title="Sin solicitudes">Todavía no tienes solicitudes de acreditación registradas.</Alert>}
      {!loading && result && result.items.length > 0 && (
        <section className="accreditation-history" aria-labelledby="api-history-title">
          <h2 id="api-history-title">Historial de solicitudes</h2>
          <div className="accreditation-history__scroll"><table><thead><tr><th>Expediente</th><th>Empresa</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
            {result.items.map((request) => request.id && <tr key={request.id}><td>{request.id}</td><td>{request.nombreEmpresa}</td><td><Badge variant={apiStatusVariants[request.estado]}>{request.estado}</Badge>{request.estado === 'Rechazada' && request.motivoRechazo && <small>{request.motivoRechazo}</small>}</td><td><Button aria-haspopup="dialog" onClick={() => setSelectedId(request.id ?? undefined)} size="sm" variant="secondary">Ver detalle</Button></td></tr>)}
          </tbody></table></div>
          <TablePagination currentPage={result.numeroDePagina} disabled={loading} itemLabel="solicitudes" label="Paginación del historial" onPageChange={setPage} pageSize={result.cantidadPorPagina} totalItems={result.cantidadTotalDeItems} totalPages={result.totalDePaginas} />
        </section>
      )}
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
            submitError={apiRequest.submitError}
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
