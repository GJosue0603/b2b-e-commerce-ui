import type { ApiPaymentCreated } from '../../api/contracts/payments'

export type StoredPaymentDetails = Omit<ApiPaymentCreated, 'urlAprobacionPayPal'>

export interface PendingPaymentAttempt {
  readonly userId: string
  readonly idempotencyKey: string
  readonly pagoId?: string
  readonly payment?: StoredPaymentDetails
}

export type PaymentAttemptRead =
  | { readonly status: 'missing' }
  | { readonly status: 'invalid' }
  | { readonly status: 'valid'; readonly attempt: PendingPaymentAttempt }

const STORAGE_PREFIX = 'nexotech.payment-attempt.'
const UUID_PATTERN = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPaymentDetails(value: unknown): value is StoredPaymentDetails {
  if (!isRecord(value)) return false
  return typeof value.pagoId === 'string' &&
    typeof value.estado === 'string' &&
    typeof value.montoCrc === 'number' && Number.isFinite(value.montoCrc) &&
    typeof value.montoUsd === 'number' && Number.isFinite(value.montoUsd) &&
    typeof value.colonesPorDolar === 'number' && Number.isFinite(value.colonesPorDolar) &&
    typeof value.fechaTipoDeCambio === 'string' &&
    typeof value.fuenteTipoDeCambio === 'string'
}

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(userId)}`
}

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}

export function createIdempotencyKey(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 0x0f) | 0x40
  bytes[8] = (bytes[8]! & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function readPaymentAttempt(userId: string): PaymentAttemptRead {
  const serialized = sessionStorage.getItem(storageKey(userId))
  if (serialized === null) return { status: 'missing' }

  try {
    const value: unknown = JSON.parse(serialized)
    if (
      !isRecord(value) ||
      value.userId !== userId ||
      typeof value.idempotencyKey !== 'string' ||
      !isUuid(value.idempotencyKey) ||
      (value.pagoId !== undefined && (typeof value.pagoId !== 'string' || !value.pagoId)) ||
      (value.payment !== undefined && !isPaymentDetails(value.payment))
    ) {
      return { status: 'invalid' }
    }

    return {
      status: 'valid',
      attempt: {
        userId,
        idempotencyKey: value.idempotencyKey,
        ...(typeof value.pagoId === 'string' ? { pagoId: value.pagoId } : {}),
        ...(isPaymentDetails(value.payment) ? { payment: value.payment } : {}),
      },
    }
  } catch {
    return { status: 'invalid' }
  }
}

export function savePaymentAttempt(attempt: PendingPaymentAttempt): void {
  if (!isUuid(attempt.idempotencyKey)) throw new Error('La clave de idempotencia no tiene formato UUID.')
  sessionStorage.setItem(storageKey(attempt.userId), JSON.stringify(attempt))
}

export function clearPaymentAttempt(userId: string): void {
  sessionStorage.removeItem(storageKey(userId))
}

export function isRecognizedPaymentCancellation(searchParams: URLSearchParams): boolean {
  const cancel = searchParams.get('cancel')?.toLowerCase()
  const cancelled = searchParams.get('cancelled')?.toLowerCase()
  const outcome = searchParams.get('resultado')?.toLowerCase()
  return cancel === 'true' || cancel === '1' ||
    cancelled === 'true' || cancelled === '1' ||
    outcome === 'cancelado'
}
