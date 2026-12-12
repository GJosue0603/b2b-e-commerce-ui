import type { ApiPaymentCaptured, ApiPaymentCreated } from '../contracts/payments'
import {
  apiClient,
  ApiResponseError,
  type ApiClient,
  type ApiRequestOptions,
} from '../http-client'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function parseCreatedPayment(value: unknown): ApiPaymentCreated {
  if (
    !isRecord(value) ||
    typeof value.pagoId !== 'string' || !value.pagoId ||
    typeof value.estado !== 'string' ||
    !isFiniteNumber(value.montoCrc) ||
    !isFiniteNumber(value.montoUsd) ||
    !isFiniteNumber(value.colonesPorDolar) ||
    typeof value.fechaTipoDeCambio !== 'string' ||
    typeof value.fuenteTipoDeCambio !== 'string' ||
    typeof value.urlAprobacionPayPal !== 'string'
  ) {
    throw new ApiResponseError('La API devolvió una respuesta de pago incompleta.')
  }
  return {
    pagoId: value.pagoId,
    estado: value.estado,
    montoCrc: value.montoCrc,
    montoUsd: value.montoUsd,
    colonesPorDolar: value.colonesPorDolar,
    fechaTipoDeCambio: value.fechaTipoDeCambio,
    fuenteTipoDeCambio: value.fuenteTipoDeCambio,
    urlAprobacionPayPal: value.urlAprobacionPayPal,
  }
}

function parseCapturedPayment(value: unknown): ApiPaymentCaptured {
  if (
    !isRecord(value) ||
    typeof value.pagoId !== 'string' || !value.pagoId ||
    !(typeof value.pedidoId === 'string' || value.pedidoId === null) ||
    typeof value.capturaPayPalId !== 'string' || !value.capturaPayPalId ||
    typeof value.estado !== 'string' ||
    !isFiniteNumber(value.montoUsd)
  ) {
    throw new ApiResponseError('La API devolvió una respuesta de captura incompleta.')
  }
  return {
    pagoId: value.pagoId,
    ...(isRecord(value.usuario) && typeof value.usuario.nombre === 'string'
      ? { usuario: {
          nombre: value.usuario.nombre,
          apellido1: typeof value.usuario.apellido1 === 'string' ? value.usuario.apellido1 : '',
          apellido2: typeof value.usuario.apellido2 === 'string' ? value.usuario.apellido2 : '',
        } } : {}),
    pedidoId: value.pedidoId,
    capturaPayPalId: value.capturaPayPalId,
    estado: value.estado,
    montoUsd: value.montoUsd,
  }
}

function headersWithIdempotencyKey(
  headers: HeadersInit | undefined,
  idempotencyKey: string,
): Headers {
  const result = new Headers(headers)
  result.set('Idempotency-Key', idempotencyKey)
  return result
}

function headersWithoutIdempotencyKey(
  headers: HeadersInit | undefined,
): Headers | undefined {
  if (headers === undefined) return undefined
  const result = new Headers(headers)
  result.delete('Idempotency-Key')
  return result
}

export function createPaymentsApi(client: ApiClient = apiClient) {
  return {
    async createPayment(
      idempotencyKey: string,
      options?: ApiRequestOptions,
    ): Promise<ApiPaymentCreated> {
      const { headers, ...requestOptions } = options ?? {}
      const response = await client.request<unknown>('POST', 'pagos', {
        ...requestOptions,
        headers: headersWithIdempotencyKey(headers, idempotencyKey),
      })
      return parseCreatedPayment(response)
    },

    async capturePayment(
      paymentId: string,
      options?: ApiRequestOptions,
    ): Promise<ApiPaymentCaptured> {
      const { headers, ...requestOptions } = options ?? {}
      const captureHeaders = headersWithoutIdempotencyKey(headers)
      const response = await client.request<unknown>(
        'POST',
        `pagos/${encodeURIComponent(paymentId)}/captura`,
        {
          ...requestOptions,
          ...(captureHeaders ? { headers: captureHeaders } : {}),
        },
      )
      return parseCapturedPayment(response)
    },
  }
}

export const paymentsApi = createPaymentsApi()
