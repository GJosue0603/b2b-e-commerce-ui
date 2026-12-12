import { useCallback, useEffect, useState } from 'react'
import { useAppServices } from '../../../app/services'
import { createCatalogApi } from '../../../api/services/catalog'
import { mapApiManagedProduct } from '../../../api/mappers/catalog'
import type { ApiPage } from '../../../api/contracts/common'
import type { Categoria, Producto } from '../../../domain'
import { ApiHttpError } from '../../../api/http-client'
import { useAuth } from '../../auth/state'
import {
  resolveCatalogDataMode,
  useCatalogReader,
} from '../../catalog/hooks/useCatalogReader'

function getCatalogErrorMessage(reason: unknown, apiMode: boolean) {
  if (reason instanceof Error) return reason.message
  return apiMode
    ? 'No se pudo cargar el catálogo de la API.'
    : 'No se pudo cargar el catálogo demostrativo.'
}

export function useManagedCatalog(page: number, query: string, categoryId: string) {
  const { signOut } = useAuth()
  const { catalog } = useAppServices()
  const catalogReader = useCatalogReader()
  const apiMode = resolveCatalogDataMode() === 'api'
  const [products, setProducts] = useState<readonly Producto[]>([])
  const [categories, setCategories] = useState<readonly Categoria[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pageInfo, setPageInfo] = useState<Pick<ApiPage<Producto>, 'cantidadTotalDeItems' | 'numeroDePagina' | 'totalDePaginas'> | null>(null)

  const fetchCatalog = useCallback(
    async (signal?: AbortSignal) => {
      const options = signal ? { signal } : undefined
      return apiMode
        ? Promise.all([
            createCatalogApi().listManagedProducts(
              { numeroDePagina: page, cantidadPorPagina: 8, busqueda: query || undefined, categoriaId: categoryId || undefined }, options,
            ).then((response) => {
              if (!response) throw new Error('La API devolvió una página de productos vacía.')
              setPageInfo({ cantidadTotalDeItems: response.cantidadTotalDeItems, numeroDePagina: response.numeroDePagina, totalDePaginas: response.totalDePaginas })
              return response.items.map(mapApiManagedProduct)
            }),
            catalogReader.listCategories(options),
          ])
        : Promise.all([
            catalog.listManagedProducts(options),
            catalog.listManagedCategories(options),
          ])
    },
    [apiMode, catalog, catalogReader, page, query, categoryId],
  )

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [nextProducts, nextCategories] = await fetchCatalog()
      setProducts(nextProducts)
      setCategories(nextCategories)
      if (!apiMode) setPageInfo(null)
    } catch (reason) {
      if (reason instanceof ApiHttpError && reason.status === 401) await signOut()
      setError(getCatalogErrorMessage(reason, apiMode))
    } finally {
      setLoading(false)
    }
  }, [apiMode, fetchCatalog, signOut])

  useEffect(() => {
    const controller = new AbortController()
    void fetchCatalog(controller.signal)
      .then(([nextProducts, nextCategories]) => {
        if (controller.signal.aborted) return
        setProducts(nextProducts)
        setCategories(nextCategories)
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          if (reason instanceof ApiHttpError && reason.status === 401) void signOut()
          setError(getCatalogErrorMessage(reason, apiMode))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [apiMode, fetchCatalog, signOut])

  return { categories, error, loading, pageInfo, products, reload }
}
