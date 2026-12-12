import { useEffect, useState } from 'react'
import type { Categoria, Producto } from '../../../domain'
import type { AsyncState } from '../../../services'
import { useCatalogReader } from './useCatalogReader'
import { CATALOG_PAGE_SIZE } from '../catalog-filtering'
import type { CatalogQuery } from '../catalog-query'
import { resolveCatalogDataMode } from './useCatalogReader'
import { createCatalogApi } from '../../../api/services/catalog'
import { mapApiProduct } from '../../../api/mappers/catalog'

export interface CatalogData {
  readonly categories: readonly Categoria[]
  readonly products: readonly Producto[]
  readonly page?: { readonly current: number; readonly totalItems: number; readonly totalPages: number }
}

export function useCatalogData(filters: CatalogQuery): AsyncState<CatalogData> {
  const catalog = useCatalogReader()
  const apiMode = resolveCatalogDataMode() === 'api'
  const [state, setState] = useState<AsyncState<CatalogData>>({
    status: 'loading',
  })

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      const categoriesPromise = catalog.listCategories({ signal: controller.signal })
      if (apiMode) {
        const [categories, response] = await Promise.all([
          categoriesPromise,
          createCatalogApi().listProducts({ activo: true, numeroDePagina: filters.page, cantidadPorPagina: CATALOG_PAGE_SIZE, busqueda: filters.query || undefined, categoriaId: filters.categoryId || undefined, gestion: false }, { signal: controller.signal }),
        ])
        if (!response) throw new Error('La API devolvió una página de productos vacía.')
        return { categories, products: response.items.map(mapApiProduct), page: { current: response.numeroDePagina, totalItems: response.cantidadTotalDeItems, totalPages: response.totalDePaginas } }
      }
      const [categories, products] = await Promise.all([categoriesPromise, catalog.listProducts({ signal: controller.signal })])
      return { categories, products }
    })().then(({ categories, products, page }) => {
      setState({ status: 'success', data: { categories: categories.filter((category) => category.activo !== false), products, ...(page ? { page } : {}) } })
    })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return
        setState({
          status: 'error',
          error:
            reason instanceof Error
              ? reason
              : new Error('No fue posible cargar el catálogo.'),
        })
      })

    return () => controller.abort()
  }, [apiMode, catalog, filters.categoryId, filters.page, filters.query])

  return state
}
