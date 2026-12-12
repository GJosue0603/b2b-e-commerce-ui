import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { paths } from '../../../app/router/paths'
import type { Categoria, Producto } from '../../../domain'
import type { ProductInput } from '../../../services'
import { useAppServices } from '../../../app/services'
import { formatCRC } from '../../../shared/utils/pricing'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  DropdownSelect,
  EmptyState,
  KpiCard,
  Modal,
  Notification,
  TablePagination,
  Skeleton,
  TextField,
  type DataTableColumn,
} from '../../../shared/ui'
import { useManagedCatalog } from '../hooks/useManagedCatalog'
import { ProductForm } from '../components'
import { setProductActive, updateProduct } from '../usecases/updateProduct'
import { createProduct } from '../usecases/createProduct'
import { resolveCatalogDataMode, useCatalogReader } from '../../catalog/hooks/useCatalogReader'
import { createCatalogApi } from '../../../api/services/catalog'
import { ApiHttpError } from '../../../api/http-client'
import { useAuth } from '../../auth/state'
import './vendor-pages.css'

type StockFilter = 'todos' | 'disponible' | 'bajo' | 'agotado'
const PAGE_SIZE = 8

export interface ProductsPageProps {
  readonly supervision?: boolean
  readonly initialCreateOpen?: boolean
}

function stockState(product: Producto): Exclude<StockFilter, 'todos'> {
  if ((product.existencias ?? 0) === 0) return 'agotado'
  if ((product.existencias ?? 0) <= 5) return 'bajo'
  return 'disponible'
}

function EditIcon() {
  return (
    <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
      <path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16v4Z" />
      <path d="m13.5 6.5 4 4" />
    </svg>
  )
}

function ToggleIcon({ active }: { readonly active: boolean }) {
  return active ? (
    <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="8.5" />
      <path d="m6 18 12-12" />
    </svg>
  ) : (
    <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
      <path d="m5 12 4 4L19 6" />
    </svg>
  )
}

function ProductImage({ product }: { readonly product: Producto }) {
  const [unavailable, setUnavailable] = useState(false)

  return unavailable || !product.imagenUrl ? (
    <span aria-hidden="true" className="vendor-product-cell__fallback">
      {product.nombre.slice(0, 1)}
    </span>
  ) : (
    <img
      alt=""
      onError={() => setUnavailable(true)}
      src={product.imagenUrl}
    />
  )
}

export function ProductsPage({ initialCreateOpen = false, supervision = false }: ProductsPageProps) {
  const { catalog } = useAppServices()
  const catalogReader = useCatalogReader()
  const { signOut } = useAuth()
  const apiMode = resolveCatalogDataMode() === 'api'
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [categoryId, setCategoryId] = useState('')
  const [stock, setStock] = useState<StockFilter>('todos')
  const [pendingToggle, setPendingToggle] = useState<Producto | null>(null)
  const [editingProduct, setEditingProduct] = useState<Producto | null>(null)
  const [creatingProduct, setCreatingProduct] = useState(initialCreateOpen)
  const [createCategories, setCreateCategories] = useState<readonly Categoria[] | null>(null)
  const [createCategoriesLoading, setCreateCategoriesLoading] = useState(initialCreateOpen)
  const [createCategoriesError, setCreateCategoriesError] = useState<string | null>(null)
  const [categoryReloadKey, setCategoryReloadKey] = useState(0)
  const [pendingImageProductId, setPendingImageProductId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)
  const { categories, error, loading, pageInfo, products, reload } = useManagedCatalog(page, query.trim(), categoryId)

  useEffect(() => {
    if (initialCreateOpen) {
      navigate('/vendedor/productos', { replace: true })
    }
  }, [initialCreateOpen, navigate])

  useEffect(() => {
    if (!creatingProduct) return
    const controller = new AbortController()
    void catalogReader.listCategories({ signal: controller.signal })
      .then((nextCategories) => {
        if (!controller.signal.aborted) setCreateCategories(nextCategories)
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          if (reason instanceof ApiHttpError && reason.status === 401) void signOut()
          setCreateCategoriesError(reason instanceof Error ? reason.message : 'No se pudieron cargar las categorías.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCreateCategoriesLoading(false)
      })
    return () => controller.abort()
  }, [catalogReader, categoryReloadKey, creatingProduct, signOut])

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('es')
    return products.filter((product) =>
      (!normalized || `${product.nombre} ${product.descripcion}`.toLocaleLowerCase('es').includes(normalized)) &&
      (!categoryId || product.categoriaId === categoryId) &&
      (stock === 'todos' || stockState(product) === stock),
    )
  }, [categoryId, products, query, stock])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visibleProducts = apiMode ? filteredProducts : filteredProducts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const categoryNames = new Map(categories.map((category) => [category.id, category.nombre]))
  const columns: readonly DataTableColumn<Producto>[] = [
    {
      id: 'product',
      header: 'Producto',
      render: (product) => (
        <div className="vendor-product-cell">
          <ProductImage product={product} />
          <div>
            <strong>
              {supervision && product.activo && categories.some((category) => category.id === product.categoriaId && category.activo !== false)
                ? <Link to={paths.productDetail(product.id)}>{product.nombre}</Link>
                : product.nombre}
            </strong>
            <span>{categoryNames.get(product.categoriaId) ?? 'Sin categoría'}</span>
          </div>
        </div>
      ),
    },
    { id: 'regular', header: 'Precio regular', align: 'right', render: (product) => product.precioRegular === null ? '—' : formatCRC(product.precioRegular) },
    { id: 'pyme', header: 'Precio PYME', align: 'right', render: (product) => product.precioPyme === null ? '—' : formatCRC(product.precioPyme) },
    { id: 'stock', header: 'Existencias', align: 'center', render: (product) => product.existencias },
    {
      id: 'status',
      header: 'Estado',
      align: 'center',
      render: (product) => (
        <Badge variant={product.activo ? 'success' : 'neutral'}>
          {product.activo ? 'Activo' : 'Inactivo'}
        </Badge>
      ),
    },
    {
      id: 'inventory',
      header: 'Inventario',
      align: 'center',
      render: (product) => (
        <Badge variant={stockState(product) === 'agotado' ? 'danger' : stockState(product) === 'bajo' ? 'warning' : 'success'}>
          {stockState(product) === 'agotado' ? 'Agotado' : stockState(product) === 'bajo' ? 'Bajo stock' : 'Disponible'}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'Acciones',
      align: 'right',
      render: (product: Producto) => (
        <div className="vendor-row-actions">
          <Button
            aria-label="Editar"
            className="vendor-icon-action"
            onClick={() => { setActionError(null); setActionSuccess(null); setEditingProduct(product) }}
            size="sm"
            title="Editar producto"
            variant="ghost"
          >
            <EditIcon />
          </Button>
          {(!apiMode || product.activo) && (
            <Button
              aria-label={product.activo ? 'Desactivar' : 'Activar'}
              className="vendor-icon-action"
              onClick={() => setPendingToggle(product)}
              size="sm"
              title={product.activo ? 'Desactivar producto' : 'Activar producto'}
              variant={product.activo ? 'danger' : 'ghost'}
            >
              <ToggleIcon active={product.activo} />
            </Button>
          )}
        </div>
      ),
    },
  ]

  const confirmToggle = async () => {
    if (!pendingToggle) return
    setSaving(true)
    setActionError(null)
    try {
      if (apiMode) await createCatalogApi().deactivateProduct(pendingToggle.id)
      else await setProductActive(catalog, pendingToggle.id, !pendingToggle.activo)
      setPendingToggle(null)
      await reload()
    } catch (reason) {
      const status = reason instanceof ApiHttpError ? reason.status : 0
      if (status === 401) void signOut()
      setActionError(status === 401 ? 'La sesión expiró. Inicia sesión nuevamente.' : status === 403 ? 'No tienes permisos para desactivar productos.' : status === 404 ? 'El producto ya no existe.' : status === 409 ? 'El producto no puede desactivarse por un conflicto de catálogo.' : 'No se pudo actualizar el estado del producto.')
    } finally {
      setSaving(false)
    }
  }

  const mutationError = (reason: unknown) => {
    const status = reason instanceof ApiHttpError ? reason.status : 0
    if (status === 401) void signOut()
    return status === 401 ? 'La sesión expiró. Inicia sesión nuevamente.'
      : status === 403 ? 'No tienes permisos para gestionar productos.'
        : status === 404 ? 'El producto ya no existe.'
          : status === 409 ? 'La operación entra en conflicto con el estado actual del catálogo.'
            : status === 413 ? 'Las imágenes superan el tamaño máximo permitido por el servidor.'
            : status === 400 && reason instanceof Error ? reason.message
              : reason instanceof Error ? reason.message : 'No fue posible completar la operación.'
  }

  const handleEditSubmit = async (input: ProductInput, images: readonly File[] = []) => {
    if (!editingProduct) return
    try {
      if (apiMode) {
        const api = createCatalogApi()
        await api.updateProduct(editingProduct.id, {
          categoriaId: input.categoriaId,
          descripcion: input.descripcion.trim() || null,
          existencias: null,
          nombre: input.nombre,
          precioPyme: input.precioPyme,
          precioRegular: input.precioRegular,
        })
        if (images.length > 0) await api.uploadImages(editingProduct.id, images)
      } else {
        await updateProduct(catalog, editingProduct.id, input)
      }
      await reload()
      setEditingProduct(null)
      setActionSuccess('Los cambios del producto se guardaron correctamente.')
    } catch (reason) {
      throw new Error(mutationError(reason), { cause: reason })
    }
  }

  const handleCreateSubmit = async (input: ProductInput, images: readonly File[] = []) => {
    try {
      if (!createCategories?.some((category) => category.id === input.categoriaId && category.activo !== false)) {
        throw new Error('Selecciona una categoría activa válida antes de crear el producto.')
      }
      if (apiMode) {
        const api = createCatalogApi()
        if (pendingImageProductId && images.length === 0) {
          throw new Error('El producto ya existe. Selecciona las imágenes pendientes para reintentar su carga.')
        }
        let productId = pendingImageProductId
        if (!productId) {
          const created = await api.createProduct({
            categoriaId: input.categoriaId,
            descripcion: input.descripcion.trim() || null,
            existencias: input.existencias,
            nombre: input.nombre,
            precioPyme: input.precioPyme,
            precioRegular: input.precioRegular,
          })
          if (!created?.id) throw new Error('La API no devolvió el identificador del producto creado.')
          productId = created.id
        }
        if (images.length > 0) {
          try {
            await api.uploadImages(productId, images)
            setPendingImageProductId(null)
          } catch {
            setPendingImageProductId(productId)
            throw new Error('El producto se creó, pero las imágenes quedaron pendientes. Vuelve a seleccionarlas y reintenta; no se creará otro producto.')
          }
        }
      } else {
        await createProduct(catalog, input)
      }
      await reload()
      setCreatingProduct(false)
      setActionSuccess('El producto se creó correctamente.')
    } catch (reason) {
      throw new Error(mutationError(reason), { cause: reason })
    }
  }

  const missingManagedPrices = apiMode && editingProduct !== null &&
    (editingProduct.precioRegular === null || editingProduct.precioPyme === null)

  return (
    <section className="vendor-page">
      <header className="vendor-page__header">
        <div>
          <h1 className="dashboard-page-title">
            {supervision ? 'Supervisión de productos' : 'Productos e inventario'}
          </h1>
          <p>Catálogo compartido de NexoTech con precios regulares, PYME y existencias.</p>
        </div>
        <Button onClick={() => { setActionError(null); setActionSuccess(null); setCreateCategories(null); setCreateCategoriesError(null); setCreateCategoriesLoading(true); setCreatingProduct(true) }}>Nuevo producto</Button>
      </header>

        {!apiMode && (
          <Alert title="Gestión de productos demostrativa">
            Esta pantalla usa el repositorio mock. Sus cambios no se guardan en
            el backend; no existen endpoints de gestión de productos.
          </Alert>
        )}
        {searchParams.get('guardado') && <Notification variant="success" message={apiMode ? 'El producto se guardó correctamente en la API.' : 'El producto se guardó en el repositorio mock y ya está disponible según su estado.'} />}
      {error && <Alert variant="danger">{error}</Alert>}
      {actionError && <Notification variant="danger" message={actionError} />}
      {actionSuccess && <Notification variant="success" message={actionSuccess} />}

      <div className="vendor-kpis">
        <KpiCard detail="Visibles en la tienda" label="Productos activos" tone="success" value={products.filter((product) => product.activo).length} />
        <KpiCard detail="1 a 5 unidades" label="Bajo inventario" tone="warning" value={products.filter((product) => stockState(product) === 'bajo').length} />
        <KpiCard detail="Sin existencias" label="Agotados" tone="danger" value={products.filter((product) => stockState(product) === 'agotado').length} />
      </div>

      <div className="vendor-filters">
        <TextField label="Buscar productos" onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Nombre o descripción" type="search" value={query} />
        <DropdownSelect label="Categoría" onChange={(value) => { setCategoryId(value); setPage(1) }} options={[{ label: 'Todas', value: '' }, ...categories.map((category) => ({ label: category.nombre, value: category.id }))]} value={categoryId} />
        <DropdownSelect<StockFilter> label={apiMode ? 'Inventario en esta página' : 'Inventario'} onChange={(value) => { setStock(value); setPage(1) }} options={[
          { label: 'Todos', value: 'todos' },
          { label: 'Disponible', value: 'disponible' },
          { label: 'Bajo stock', value: 'bajo' },
          { label: 'Agotado', value: 'agotado' },
        ]} value={stock} />
      </div>

      {loading ? (
        <Skeleton height="18rem" />
      ) : filteredProducts.length === 0 ? (
        <EmptyState description="Prueba otra búsqueda o combinación de filtros." title="No hay productos que coincidan" />
      ) : (
        <div className="vendor-products-table">
          <DataTable caption="Productos administrados en NexoTech" columns={columns} getRowKey={(product) => product.id} rows={visibleProducts} scrollable />
        </div>
      )}
      {!loading && !error && (!apiMode || pageInfo) && <TablePagination currentPage={apiMode ? (pageInfo?.numeroDePagina ?? 1) : currentPage} totalItems={apiMode ? (pageInfo?.cantidadTotalDeItems ?? filteredProducts.length) : filteredProducts.length} totalPages={apiMode ? pageInfo?.totalDePaginas : undefined} pageSize={PAGE_SIZE} itemLabel="productos" label="Paginación de productos" onPageChange={setPage} />}

      <ConfirmDialog
        confirmLabel={pendingToggle?.activo ? 'Desactivar' : 'Activar'}
        confirmLoading={saving}
        destructive={pendingToggle?.activo}
        onCancel={() => setPendingToggle(null)}
        onConfirm={() => void confirmToggle()}
        open={Boolean(pendingToggle)}
        title={pendingToggle?.activo ? 'Desactivar producto' : 'Activar producto'}
      >
        <p>{pendingToggle?.activo ? 'El producto dejará de aparecer en la tienda pública.' : 'El producto volverá a aparecer si su categoría también está activa.'}</p>
      </ConfirmDialog>

      {editingProduct && (
        <Modal
          className="vendor-product-edit-modal"
          description="Edita el producto por secciones. Los datos generales se guardan al finalizar."
          onClose={() => setEditingProduct(null)}
          open
          size="lg"
          title={`Editar producto: ${editingProduct.nombre}`}
        >
          {missingManagedPrices && (
            <Notification
              durationMs={7_000}
              message="El backend no expone el precio regular y el precio PYME de este producto. Para evitar sobrescribirlos con datos inventados, solo puedes gestionar su inventario e imágenes."
              title="Edición de datos no disponible"
              variant="warning"
              wide
            />
          )}
          <ProductForm
            apiMode={apiMode}
            categories={categories}
            initialProduct={editingProduct}
            onAdjustInventory={apiMode ? async (delta) => {
              try {
                const result = await createCatalogApi().adjustInventory(editingProduct.id, { cantidad: delta })
                if (result) setEditingProduct((current) => current ? { ...current, disponible: result.existencias > 0, existencias: result.existencias } : current)
                await reload()
              } catch (reason) { throw new Error(mutationError(reason), { cause: reason }) }
            } : undefined}
            onCancel={() => setEditingProduct(null)}
            onDeleteImage={apiMode ? async (imageId) => {
              try {
                await createCatalogApi().deleteImage(editingProduct.id, imageId)
                await reload()
              } catch (reason) { throw new Error(mutationError(reason), { cause: reason }) }
            } : undefined}
            onSubmit={handleEditSubmit}
            onUploadImages={apiMode ? async (images) => {
              try {
                await createCatalogApi().uploadImages(editingProduct.id, images)
                await reload()
              } catch (reason) { throw new Error(mutationError(reason), { cause: reason }) }
            } : undefined}
            productFieldsDisabled={missingManagedPrices}
            role={supervision ? 'administrador' : 'vendedor'}
            submitLabel="Guardar cambios"
            wizard
          />
        </Modal>
      )}

      {creatingProduct && (
        <Modal
          className="vendor-product-edit-modal"
          description="Crea el producto por secciones antes de guardarlo en el catálogo."
          onClose={() => setCreatingProduct(false)}
          open
          size="lg"
          title="Nuevo producto"
        >
          {createCategoriesError && <Notification
            message={createCategoriesError}
            title="No se pudieron cargar las categorías"
            variant="danger"
            wide
          />}
          {!createCategoriesLoading && !createCategoriesError && createCategories?.length === 0 && <Notification
            message="No hay categorías activas disponibles para asignar."
            title="No hay categorías"
            variant="warning"
            wide
          />}
          {createCategoriesError && <Button onClick={() => { setCreateCategoriesError(null); setCreateCategoriesLoading(true); setCategoryReloadKey((current) => current + 1) }} type="button" variant="secondary">Reintentar carga de categorías</Button>}
          <ProductForm
            apiMode={apiMode}
            categories={createCategories ?? []}
            categoriesLoading={createCategoriesLoading}
            onCancel={() => setCreatingProduct(false)}
            onSubmit={handleCreateSubmit}
            productFieldsDisabled={createCategoriesLoading || Boolean(createCategoriesError) || !createCategories?.some((category) => category.activo !== false)}
            role={undefined}
            submitLabel="Crear producto"
            wizard
          />
        </Modal>
      )}
    </section>
  )
}
