import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { routePatterns } from '../../../app/router/paths'
import { useAppServices } from '../../../app/services'
import type { Categoria, Producto } from '../../../domain'
import type { ProductInput } from '../../../services'
import { Alert, Skeleton } from '../../../shared/ui'
import { resolveCatalogDataMode } from '../../catalog/hooks/useCatalogReader'
import { ProductForm } from '../components'
import { createProduct } from '../usecases/createProduct'
import { updateProduct } from '../usecases/updateProduct'
import { createCatalogApi } from '../../../api/services/catalog'
import { mapApiManagedProduct } from '../../../api/mappers/catalog'
import { loadAllApiPages } from '../../../api/pagination'
import { ApiHttpError } from '../../../api/http-client'
import { useAuth } from '../../auth/state'
import './vendor-pages.css'

export interface EditProductPageProps {
  readonly mode: 'create' | 'edit'
}

export function EditProductPage({ mode }: EditProductPageProps) {
  const { catalog } = useAppServices()
  const apiCatalogMode = resolveCatalogDataMode() === 'api'
  const { signOut, user } = useAuth()
  const navigate = useNavigate()
  const { productId } = useParams()
  const [categories, setCategories] = useState<readonly Categoria[]>([])
  const [product, setProduct] = useState<Producto | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let active = true
    void (async () => {
      const [nextCategories, products] = apiCatalogMode
        ? await Promise.all([
            catalog.listCategories(),
            mode === 'edit'
              ? loadAllApiPages((numeroDePagina, cantidadPorPagina) => createCatalogApi().listManagedProducts({ numeroDePagina, cantidadPorPagina })).then((items) => items.map(mapApiManagedProduct))
              : Promise.resolve([]),
          ])
        : await Promise.all([
            catalog.listManagedCategories(),
            mode === 'edit' ? catalog.listManagedProducts() : Promise.resolve([]),
          ])
      if (!active) return
      setCategories(nextCategories)
      if (mode === 'edit') {
        const found = products.find((item) => item.id === productId) ?? null
        setProduct(found)
        setNotFound(!found)
      }
      setLoading(false)
    })()
    return () => { active = false }
  }, [apiCatalogMode, catalog, mode, productId])

  const apiError = (reason: unknown) => {
    if (!(reason instanceof ApiHttpError)) return reason instanceof Error ? reason.message : 'No fue posible completar la operación.'
    if (reason.status === 401) { void signOut(); return 'La sesión expiró. Inicia sesión nuevamente.' }
    if (reason.status === 403) return 'No tienes permisos para gestionar productos.'
    if (reason.status === 404) return 'El producto ya no existe.'
    if (reason.status === 409) return 'La operación entra en conflicto con el estado actual del catálogo.'
    if (reason.status === 400) return reason.message || 'Revisa los datos enviados.'
    return 'No fue posible completar la operación.'
  }

  const handleSubmit = async (input: ProductInput, images: readonly File[] = []) => {
    if (!apiCatalogMode) {
      if (mode === 'create') await createProduct(catalog, input)
      else if (productId) await updateProduct(catalog, productId, input)
    } else {
      const api = createCatalogApi()
      const payload = { nombre: input.nombre, descripcion: input.descripcion.trim() || null, categoriaId: input.categoriaId, precioRegular: input.precioRegular, precioPyme: input.precioPyme }
      try {
        if (mode === 'create') {
          const created = await api.createProduct({ ...payload, existencias: input.existencias })
          if (!created?.id) throw new Error('La API no devolvió el identificador del producto creado.')
          if (images.length) {
            try { await api.uploadImages(created.id, images) }
            catch { throw new Error('El producto quedó creado, pero falló la carga de imágenes. Puedes abrirlo desde el listado e intentarlo nuevamente.') }
          }
        } else if (productId) {
          await api.updateProduct(productId, { ...payload, existencias: null })
          if (images.length) await api.uploadImages(productId, images)
        }
      } catch (reason) {
        if (reason instanceof Error && reason.message.startsWith('El producto quedó creado')) throw reason
        throw new Error(apiError(reason), { cause: reason })
      }
    }
    navigate(`${routePatterns.sellerProducts}?guardado=${mode === 'create' ? 'creado' : 'editado'}`)
  }

  if (loading) return <Skeleton height="28rem" />
  if (notFound) return <Alert variant="danger">El producto solicitado no existe en el catálogo demo.</Alert>
  const missingManagedPrices = apiCatalogMode && mode === 'edit' && product !== null &&
    (product.precioRegular === null || product.precioPyme === null)

  return (
    <section className="vendor-page">
      <header className="vendor-page__header">
        <div>
          <h1
            aria-label={mode === 'create' ? undefined : `Editar: ${product?.nombre ?? ''}`}
            className="dashboard-page-title"
          >
            {mode === 'create' ? 'Nuevo producto' : `Editar producto: ${product?.nombre ?? ''}`}
          </h1>
          <p>Configura datos, precios, inventario, imagen y visibilidad en catálogo.</p>
        </div>
      </header>
      {!apiCatalogMode && <Alert title="Modo de demostración">
        Los cambios se guardan únicamente en el repositorio local de mocks; no
        se persisten en el backend.
      </Alert>}
      {missingManagedPrices && <Alert title="Edición de datos no disponible" variant="warning">
        El backend no expone precio regular y precio PYME en la lectura de gestión.
        Para evitar inventar o sobrescribir precios, los datos generales no se pueden
        guardar. Los ajustes de inventario y la gestión de imágenes siguen disponibles.
      </Alert>}
      <ProductForm
        apiMode={apiCatalogMode}
        categories={categories}
        initialProduct={product ?? undefined}
        onCancel={() => navigate(routePatterns.sellerProducts)}
        onAdjustInventory={apiCatalogMode && productId ? async (delta) => {
          try {
            const result = await createCatalogApi().adjustInventory(productId, { cantidad: delta })
            if (result) setProduct((current) => current ? { ...current, existencias: result.existencias, disponible: result.existencias > 0 } : current)
          } catch (reason) { throw new Error(apiError(reason), { cause: reason }) }
        } : undefined}
        onDeleteImage={apiCatalogMode && productId ? async (imageId) => {
          try { await createCatalogApi().deleteImage(productId, imageId) }
          catch (reason) { throw new Error(apiError(reason), { cause: reason }) }
        } : undefined}
        onUploadImages={apiCatalogMode && productId ? async (images) => {
          try { await createCatalogApi().uploadImages(productId, images) }
          catch (reason) { throw new Error(apiError(reason), { cause: reason }) }
        } : undefined}
        onSubmit={handleSubmit}
        productFieldsDisabled={missingManagedPrices}
        role={user?.rol}
        submitLabel={mode === 'create' ? 'Crear producto' : 'Guardar cambios'}
      />
    </section>
  )
}
