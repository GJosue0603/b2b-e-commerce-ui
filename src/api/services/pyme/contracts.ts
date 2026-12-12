import type { ApiUser } from '../../contracts/users'

export type ApiPymeRequestStatus = 'Pendiente' | 'Aprobada' | 'Rechazada'

export interface ApiPymeRequest {
  readonly usuario?: ApiUser | null
  readonly id: string | null
  readonly nombreEmpresa: string
  readonly identificacionEmpresa: string
  readonly observaciones: string | null
  readonly estado: ApiPymeRequestStatus
  readonly motivoRechazo: string | null
  readonly fechaCreacion: string
  readonly fechaModificacion: string
}

export interface ApiCreatedPymeRequest {
  readonly id: string
  readonly estado: ApiPymeRequestStatus
  readonly fechaCreacion: string
}

export interface ApiPage<T> {
  readonly cantidadTotalDeItems: number
  readonly items: readonly T[]
  readonly numeroDePagina: number
  readonly cantidadPorPagina: number
  readonly totalDePaginas: number
}

export interface ApiPymeListQuery {
  readonly estado?: ApiPymeRequestStatus
  readonly numeroDePagina?: number
  readonly cantidadPorPagina?: number
  readonly mias: boolean
}

export interface CreatePymeRequestInput {
  readonly nombreEmpresa: string
  readonly identificacionEmpresa: string
  readonly constancia: File
  readonly observaciones?: string
}

export interface ResolvePymeRequestInput {
  readonly estado: 'Aprobada' | 'Rechazada'
  readonly motivoRechazo?: string
}
