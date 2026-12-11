import { useRef, useState } from 'react'
import { pymeApi, type ApiCreatedPymeRequest } from '../../api/services'
import { ApiHttpError } from '../../api/http-client'
import { useAuth } from '../auth/state'
import { useToast } from '../../shared/ui'
import { getPymeErrorMessage } from './api-accreditation'
import type { AccreditationRequestValues } from './components'

export function useCreatePymeRequest(onCreated: (request: ApiCreatedPymeRequest) => void) {
  const inFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const notify = useToast()
  const { signOut } = useAuth()

  async function submit(values: AccreditationRequestValues) {
    if (inFlight.current) return
    inFlight.current = true
    setSubmitting(true)
    try {
      const request = await pymeApi.create(values)
      onCreated(request)
      notify({
        title: 'Solicitud registrada',
        message: 'Tu solicitud quedó pendiente de revisión.',
        variant: 'success',
      })
    } catch (reason) {
      if (reason instanceof ApiHttpError && reason.status === 401) await signOut()
      notify({
        title: 'No se pudo registrar la solicitud',
        message: getPymeErrorMessage(reason, 'Intenta enviar la solicitud de nuevo.'),
        variant: 'danger',
      })
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  return { submitting, submit }
}
