import { apiClient, type ApiClient } from '../../http-client'
import type {
  ApiCreatedPymeRequest,
  ApiPage,
  ApiPymeListQuery,
  ApiPymeRequest,
  CreatePymeRequestInput,
  ResolvePymeRequestInput,
} from './contracts'

function toQueryString(query: ApiPymeListQuery): string {
  const search = new URLSearchParams({ mias: String(query.mias) })
  if (query.estado) search.set('estado', query.estado)
  if (query.numeroDePagina) {
    search.set('numeroDePagina', String(query.numeroDePagina))
  }
  if (query.cantidadPorPagina) {
    search.set('cantidadPorPagina', String(query.cantidadPorPagina))
  }
  return search.toString()
}

export function createPymeApi(client: ApiClient = apiClient) {
  return {
    async create(input: CreatePymeRequestInput): Promise<ApiCreatedPymeRequest> {
      const form = new FormData()
      form.set('nombreEmpresa', input.nombreEmpresa)
      form.set('identificacionEmpresa', input.identificacionEmpresa)
      form.set('constancia', input.constancia)
      if (input.observaciones) form.set('observaciones', input.observaciones)
      const response = await client.post<ApiCreatedPymeRequest, FormData>(
        'solicitudes-pyme',
        form,
      )
      if (!response) throw new Error('La API no devolvió la solicitud creada.')
      return response
    },

    async list(query: ApiPymeListQuery, signal?: AbortSignal): Promise<ApiPage<ApiPymeRequest>> {
      const response = await client.get<ApiPage<ApiPymeRequest>>(
        `solicitudes-pyme?${toQueryString(query)}`,
        { signal },
      )
      if (!response) throw new Error('La API no devolvió el listado solicitado.')
      return response
    },

    async getById(id: string, signal?: AbortSignal): Promise<ApiPymeRequest> {
      const response = await client.get<ApiPymeRequest>(
        `solicitudes-pyme/${encodeURIComponent(id)}`,
        { signal },
      )
      if (!response) throw new Error('La API no devolvió la solicitud.')
      return response
    },

    downloadCertificate(id: string, signal?: AbortSignal): Promise<Blob> {
      return client.getBlob(
        `solicitudes-pyme/${encodeURIComponent(id)}/constancia`,
        { signal },
      )
    },

    async resolve(
      id: string,
      input: ResolvePymeRequestInput,
    ): Promise<ApiPymeRequest> {
      const response = await client.put<ApiPymeRequest, ResolvePymeRequestInput>(
        `solicitudes-pyme/${encodeURIComponent(id)}/resolucion`,
        input,
      )
      if (!response) throw new Error('La API no devolvió la solicitud resuelta.')
      return response
    },
  }
}

export const pymeApi = createPymeApi()
export type PymeApi = ReturnType<typeof createPymeApi>
