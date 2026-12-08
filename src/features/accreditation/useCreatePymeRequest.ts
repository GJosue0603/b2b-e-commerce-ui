import { useRef, useState } from 'react'
import { pymeApi, type ApiCreatedPymeRequest } from '../../api/services'
import { getPymeErrorMessage } from './api-accreditation'
import type { AccreditationRequestValues } from './components'

export function useCreatePymeRequest(onCreated: (request: ApiCreatedPymeRequest) => void) {
  const inFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  async function submit(values: AccreditationRequestValues) {
    if (inFlight.current) return
    inFlight.current = true
    setSubmitting(true)
    setSubmitError('')
    try {
      onCreated(await pymeApi.create(values))
    } catch (reason) {
      setSubmitError(getPymeErrorMessage(reason, 'No fue posible registrar la solicitud.'))
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  return { submitting, submitError, submit, resetError: () => setSubmitError('') }
}
