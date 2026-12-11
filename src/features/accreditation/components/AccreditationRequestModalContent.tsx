import { useEffect, useState } from 'react'
import { pymeApi, type ApiPymeRequest } from '../../../api/services'
import { Alert, Button, Skeleton } from '../../../shared/ui'
import type { AsyncState } from '../../../services'
import { getAvailablePymeCertificate, getPymeErrorMessage, savePymeCertificate } from '../api-accreditation'
import { ApiHttpError } from '../../../api/http-client'
import { useAuth } from '../../auth/state'
import { ApiAccreditationRequestDetail } from './ApiAccreditationRequestDetail'

type CertificateState = 'checking' | 'unavailable' | Blob

export function AccreditationRequestModalContent({ requestId }: { readonly requestId: string }) {
  const { signOut } = useAuth()
  const [detail, setDetail] = useState<AsyncState<ApiPymeRequest>>({ status: 'loading' })
  const [certificate, setCertificate] = useState<CertificateState>('checking')
  const [certificateError, setCertificateError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function load() {
      try {
        const request = await pymeApi.getById(requestId, signal)
        if (signal.aborted) return
        setDetail({ status: 'success', data: request })
      } catch (error) {
        if (error instanceof ApiHttpError && error.status === 401) await signOut()
        if (!signal.aborted) {
          setDetail({ status: 'error', error: new Error(getPymeErrorMessage(error)) })
        }
        return
      }

      try {
        const pdf = await getAvailablePymeCertificate(requestId, signal)
        if (!signal.aborted) {
          setCertificate(pdf ?? 'unavailable')
        }
      } catch (error) {
        if (signal.aborted) return
        if (error instanceof ApiHttpError && error.status === 401) await signOut()
        setCertificate('unavailable')
        setCertificateError(getPymeErrorMessage(error, 'No fue posible consultar la constancia.'))
      }
    }

    void load()
    return () => controller.abort()
  }, [requestId, signOut])

  if (detail.status === 'error') {
    return <Alert title="No se pudo consultar la solicitud" variant="danger">{detail.error.message}</Alert>
  }
  if (detail.status !== 'success') {
    return <Skeleton label="Consultando detalle" lines={3} />
  }

  return (
    <>
      <ApiAccreditationRequestDetail inModal request={detail.data} />
      {detail.data.estado === 'Pendiente' && (
        <Alert variant="info">Tu solicitud está a la espera de revisión administrativa.</Alert>
      )}
      {typeof certificate !== 'string' && (
        <div className="accreditation-request-modal__certificate">
          <Button onClick={() => savePymeCertificate(requestId, certificate)} variant="secondary">
            Descargar constancia PDF
          </Button>
        </div>
      )}
      {certificateError && <Alert variant="warning">{certificateError}</Alert>}
      {certificate === 'checking' && (
        <p className="accreditation-request-modal__certificate-status" role="status">
          Comprobando disponibilidad de la constancia…
        </p>
      )}
    </>
  )
}
