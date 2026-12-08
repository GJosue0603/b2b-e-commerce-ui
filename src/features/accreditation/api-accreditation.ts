import { ApiHttpError } from '../../api/http-client'
import { pymeApi } from '../../api/services'

export function getPymeErrorMessage(reason: unknown, fallback = 'No fue posible completar la operación.'): string {
  if (reason instanceof ApiHttpError) {
    if (reason.status === 401) return 'La sesión expiró. Inicia sesión nuevamente.'
    if (reason.status === 403) return 'Tu cuenta no tiene permisos para realizar esta operación.'
    if (reason.status === 413) return 'La constancia supera el límite de 10 000 000 bytes.'
    return reason.message || fallback
  }
  return reason instanceof Error ? reason.message : fallback
}

export async function getAvailablePymeCertificate(id: string, signal: AbortSignal): Promise<Blob | undefined> {
  try {
    const pdf = await pymeApi.downloadCertificate(id, signal)
    return pdf?.size && pdf.type === 'application/pdf' ? pdf : undefined
  } catch (error) {
    if (error instanceof ApiHttpError && error.status === 404) return undefined
    throw error
  }
}

export function savePymeCertificate(id: string, blob: Blob): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `constancia-pyme-${id}.pdf`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
