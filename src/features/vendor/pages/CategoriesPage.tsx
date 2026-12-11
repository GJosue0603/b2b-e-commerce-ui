import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ApiPage } from '../../../api/contracts/common'
import { ApiHttpError } from '../../../api/http-client'
import { createAdminCategoriesService } from '../../../api/services/admin-categories'
import { useAppServices } from '../../../app/services'
import type { Categoria, Producto } from '../../../domain'
import { useAuth } from '../../auth/state'
import { resolveCatalogDataMode } from '../../catalog/hooks/useCatalogReader'
import type { CategoryInput } from '../../../services'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  EmptyState,
  KpiCard,
  Notification,
  Skeleton,
  TextField,
  TablePagination,
  DropdownSelect,
  useToast,
  type DataTableColumn,
} from '../../../shared/ui'
import { getAdminApiErrorMessage } from '../../admin/admin-api-errors'
import { CategoryDialog } from '../components'
import { mergeCategoryPagePrefix } from '../merge-category-pages'
import './vendor-pages.css'

const adminCategoriesApi = createAdminCategoriesService()
const PAGE_SIZE = 8
type CategoryStatusFilter = 'activas' | 'inactivas' | 'todas'

function EditIcon() {
  return <svg aria-hidden="true" fill="none" viewBox="0 0 24 24"><path d="M4 20h4l11-11a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>
}

function ToggleIcon({ active }: { readonly active: boolean }) {
  return active
    ? <svg aria-hidden="true" fill="none" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="m6 18 12-12" /></svg>
    : <svg aria-hidden="true" fill="none" viewBox="0 0 24 24"><path d="m5 12 4 4L19 6" /></svg>
}

export function CategoriesPage() {
  const { catalog } = useAppServices()
  const { authMode, signOut, user } = useAuth()
  const apiMode = resolveCatalogDataMode() === 'api'
  const canManageApiCategories =
    authMode === 'api' && user?.rol === 'administrador'
  const [categories, setCategories] = useState<readonly Categoria[]>([])
  const [products, setProducts] = useState<readonly Producto[]>([])
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState<CategoryStatusFilter>('activas')
  const [apiTotals, setApiTotals] = useState<{ readonly active: number; readonly inactive: number | null }>({ active: 0, inactive: null })
  const [pageInfo, setPageInfo] = useState<Pick<
    ApiPage<Categoria>,
    'cantidadTotalDeItems' | 'numeroDePagina' | 'totalDePaginas'
  > | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Categoria | null>(null)
  const [pendingDeactivate, setPendingDeactivate] = useState<Categoria | null>(null)
  const [saving, setSaving] = useState(false)
  const notify = useToast()
  const [actionError, setActionError] = useState<string | null>(null)

  const reload = useCallback(async (signal?: AbortSignal) => {
    try {
      if (apiMode) {
        const options = { signal }
        const activeFirstPage = await adminCategoriesApi.listCategoriesPage(
          { numeroDePagina: 1, cantidadPorPagina: PAGE_SIZE, activo: true }, options,
        )
        const inactiveFirstPage = canManageApiCategories
          ? await adminCategoriesApi.listCategoriesPage(
              { numeroDePagina: 1, cantidadPorPagina: PAGE_SIZE, activo: false }, options,
            )
          : undefined
        if (signal?.aborted) return

        const activeTotal = activeFirstPage.cantidadTotalDeItems
        const inactiveTotal = inactiveFirstPage?.cantidadTotalDeItems ?? null
        setApiTotals({ active: activeTotal, inactive: inactiveTotal })
        const totalItems = statusFilter === 'activas'
          ? activeTotal
          : statusFilter === 'inactivas'
            ? inactiveTotal ?? 0
            : activeTotal + (inactiveTotal ?? 0)
        const totalPages = Math.ceil(totalItems / PAGE_SIZE)
        const requestedPage = Math.max(1, Math.min(page, totalPages || 1))
        if (requestedPage !== page) setPage(requestedPage)

        const loadRange = async (
          active: boolean,
          offset: number,
          count: number,
          firstPage: Awaited<ReturnType<typeof adminCategoriesApi.listCategoriesPage>>,
        ) => {
          const result: Categoria[] = []
          let cursor = offset
          let remaining = count
          while (remaining > 0) {
            const pageNumber = Math.floor(cursor / PAGE_SIZE) + 1
            const response = pageNumber === 1
              ? firstPage
              : await adminCategoriesApi.listCategoriesPage(
                  { numeroDePagina: pageNumber, cantidadPorPagina: PAGE_SIZE, activo: active }, options,
                )
            const offsetInPage = cursor % PAGE_SIZE
            const items = response.items.slice(offsetInPage, offsetInPage + remaining)
            result.push(...items.map((category) => ({ ...category, activo: active })))
            remaining -= items.length
            cursor += items.length
            if (items.length === 0) break
          }
          return result
        }

        const offset = (requestedPage - 1) * PAGE_SIZE
        const count = Math.min(PAGE_SIZE, Math.max(0, totalItems - offset))
        let visible: readonly Categoria[]
        if (statusFilter === 'activas') {
          visible = await loadRange(true, offset, count, activeFirstPage)
        } else if (statusFilter === 'inactivas') {
          visible = inactiveFirstPage
            ? await loadRange(false, offset, count, inactiveFirstPage)
            : []
        } else {
          const mergedPrefix = inactiveFirstPage
            ? await mergeCategoryPagePrefix(
                requestedPage * PAGE_SIZE,
                activeFirstPage,
                inactiveFirstPage,
                (active, pageNumber) => adminCategoriesApi.listCategoriesPage(
                  { numeroDePagina: pageNumber, cantidadPorPagina: PAGE_SIZE, activo: active }, options,
                ),
              )
            : await loadRange(true, 0, requestedPage * PAGE_SIZE, activeFirstPage)
          visible = mergedPrefix.slice(offset, offset + count)
        }
        if (signal?.aborted) return
        setCategories(visible)
        setPageInfo({
          cantidadTotalDeItems: totalItems,
          numeroDePagina: requestedPage,
          totalDePaginas: totalPages,
        })
        setProducts([])
        return
      }

      const [nextCategories, nextProducts] = await Promise.all([
        catalog.listManagedCategories({ signal }),
        catalog.listManagedProducts({ signal }),
      ])
      if (signal?.aborted) return
      setCategories(nextCategories)
      setProducts(nextProducts)
      setPageInfo(null)
    } catch (reason) {
      if (signal?.aborted) return
      if (reason instanceof ApiHttpError && reason.status === 401) {
        void signOut()
      }
      setError(
        apiMode
          ? getAdminApiErrorMessage(reason, 'categoría')
          : 'No se pudo cargar el catálogo demostrativo.',
      )
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [apiMode, canManageApiCategories, catalog, page, statusFilter, signOut])

  useEffect(() => {
    const controller = new AbortController()
    void Promise.resolve().then(() => reload(controller.signal))
    return () => controller.abort()
  }, [reload])

  const filteredCategories = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('es')
    if (!normalized) return categories
    return categories.filter((category) =>
      `${category.nombre} ${category.descripcion}`.toLocaleLowerCase('es').includes(normalized),
    )
  }, [categories, query])
  const demoTotalPages = Math.max(1, Math.ceil(filteredCategories.length / PAGE_SIZE))
  const currentPage = apiMode ? (pageInfo?.numeroDePagina ?? page) : Math.min(page, demoTotalPages)
  const visibleCategories = apiMode
    ? filteredCategories
    : filteredCategories.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const activeCategoriesTotal = apiMode
    ? apiTotals.active
    : categories.filter((category) => category.activo).length
  const inactiveCategoriesTotal = apiMode
    ? apiTotals.inactive
    : categories.filter((category) => !category.activo).length
  const categoriesTotal = inactiveCategoriesTotal === null
    ? activeCategoriesTotal
    : activeCategoriesTotal + inactiveCategoriesTotal

  const openCreate = () => {
    setEditing(null)
    setActionError(null)
    setDialogOpen(true)
  }
  const openEdit = (category: Categoria) => {
    setEditing(category)
    setActionError(null)
    setDialogOpen(true)
  }

  const isCategoryActive = (category: Categoria) =>
    Boolean(category.activo)

  const showActionError = (reason: unknown) => {
    if (reason instanceof ApiHttpError && reason.status === 401) {
      void signOut()
    }
    setActionError(
      apiMode
        ? getAdminApiErrorMessage(reason, 'categoría')
        : 'No se pudo completar la operación demostrativa.',
    )
  }

  const saveCategory = async (input: CategoryInput) => {
    if (apiMode && !canManageApiCategories) {
      setActionError('La gestión real de categorías requiere una sesión API con rol ADMINISTRADOR.')
      return
    }

    setSaving(true)
    setActionError(null)
    setError(null)
    try {
      if (editing) {
        if (apiMode) {
          await adminCategoriesApi.updateCategory(editing.id, input)
        } else {
          await catalog.updateCategory(editing.id, input)
        }
      } else if (apiMode) {
        await adminCategoriesApi.createCategory(input)
      } else {
        await catalog.createCategory(input)
      }
      notify({ message: editing ? 'Categoría actualizada.' : 'Categoría creada.', variant: 'success' })
      setDialogOpen(false)
      setLoading(true)
      await reload()
    } catch (reason) {
      showActionError(reason)
    } finally {
      setSaving(false)
    }
  }

  const deactivateCategory = async () => {
    if (!pendingDeactivate) return
    if (apiMode && !isCategoryActive(pendingDeactivate)) {
      setActionError('El backend no ofrece un endpoint para reactivar categorías.')
      return
    }
    if (apiMode && !canManageApiCategories) {
      setActionError('La gestión real de categorías requiere una sesión API con rol ADMINISTRADOR.')
      return
    }

    setSaving(true)
    setActionError(null)
    setError(null)
    try {
      if (apiMode) {
        await adminCategoriesApi.deactivateCategory(pendingDeactivate.id)
      } else {
        await catalog.setCategoryActive(pendingDeactivate.id, false)
      }
      notify({ message: 'Categoría desactivada.', variant: 'success' })
      setPendingDeactivate(null)
      setLoading(true)
      await reload()
    } catch (reason) {
      showActionError(reason)
    } finally {
      setSaving(false)
    }
  }

  const columns: readonly DataTableColumn<Categoria>[] = [
    { id: 'name', header: 'Nombre', render: (category) => <strong>{category.nombre}</strong> },
    { id: 'description', header: 'Descripción', render: (category) => category.descripcion },
    ...(!apiMode
      ? [{
          id: 'products',
          header: 'Productos',
          align: 'center' as const,
          render: (category: Categoria) =>
            products.filter((product) => product.categoriaId === category.id).length,
        }]
      : []),
    {
      id: 'status',
      header: 'Estado',
      render: (category) => {
        const active = isCategoryActive(category)
        return <Badge variant={active ? 'success' : 'neutral'}>{active ? 'Activa' : 'Inactiva'}</Badge>
      },
    },
    ...(!apiMode || canManageApiCategories ? [
      {
        id: 'actions',
        header: 'Acciones',
        align: 'right' as const,
        render: (category: Categoria) => (
          <div className="vendor-row-actions">
            <Button
              aria-label={`Editar categoría ${category.nombre}`}
              className="vendor-icon-action"
              disabled={apiMode && !isCategoryActive(category)}
              onClick={() => openEdit(category)}
              size="sm"
              title="Editar categoría"
              variant="ghost"
            ><EditIcon /></Button>
            <Button
              aria-label={`${isCategoryActive(category) ? 'Desactivar' : 'Activar'} categoría ${category.nombre}`}
              className="vendor-icon-action"
              onClick={() => { setPendingDeactivate(category); setActionError(null) }}
              size="sm"
              title={`${isCategoryActive(category) ? 'Desactivar' : 'Activar'} categoría`}
              variant={isCategoryActive(category) ? 'danger' : 'ghost'}
            ><ToggleIcon active={isCategoryActive(category)} /></Button>
          </div>
        ),
      },
    ] : []),
  ]

  return (
    <section className="vendor-page">
      <header className="vendor-page__header">
        <div>
          <h1 className="dashboard-page-title">Categorías de productos</h1>
          <p>Organiza la taxonomía del catálogo propio de NexoTech.</p>
        </div>
        <Button disabled={apiMode && !canManageApiCategories} onClick={openCreate}>Nueva categoría</Button>
      </header>

      {apiMode && !canManageApiCategories && (
        <Alert title="Gestión en modo lectura">Las categorías son públicas, pero crear, editar y desactivar requiere autenticación API con rol ADMINISTRADOR.</Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}
      {actionError && <Notification variant="danger" message={actionError} />}

      <div className="vendor-kpis">
        <KpiCard label={apiMode ? 'Total categorías' : 'Total categorías demo'} value={categoriesTotal} />
        <KpiCard label="Categorías activas" tone="success" value={activeCategoriesTotal} />
        <KpiCard label="Categorías inactivas" value={inactiveCategoriesTotal ?? '—'} />
      </div>

      <div className={canManageApiCategories ? 'vendor-filters vendor-filters--category' : 'vendor-filters vendor-filters--single'}>
        <TextField label={apiMode ? 'Buscar en esta página' : 'Buscar categorías'} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Nombre o descripción" type="search" value={query} />
        {canManageApiCategories && <DropdownSelect<CategoryStatusFilter> label="Estado de categorías" onChange={(value) => { setLoading(true); setError(null); setPage(1); setStatusFilter(value) }} options={[{ label: 'Todas', value: 'todas' }, { label: 'Activas', value: 'activas' }, { label: 'Inactivas', value: 'inactivas' }]} value={statusFilter} />}
      </div>

      {loading ? <Skeleton height="16rem" /> : error ? null : filteredCategories.length === 0 ? (
        <EmptyState description={query ? 'Prueba con otra palabra clave.' : 'Aún no hay categorías disponibles.'} title={query ? 'No hay categorías que coincidan' : 'No hay categorías'} />
      ) : (
        <DataTable caption="Categorías del catálogo NexoTech" columns={columns} getRowKey={(category) => category.id} rows={visibleCategories} />
      )}

      {!loading && !error && (pageInfo || (!apiMode && filteredCategories.length > PAGE_SIZE)) && (
        <TablePagination currentPage={currentPage} totalItems={pageInfo?.cantidadTotalDeItems ?? filteredCategories.length} totalPages={pageInfo?.totalDePaginas ?? demoTotalPages} pageSize={PAGE_SIZE} itemLabel="categorías" label="Paginación de categorías" onPageChange={(nextPage) => { setLoading(true); setError(null); setPage(nextPage) }} />
      )}

      {dialogOpen && (
        <CategoryDialog category={editing} key={editing?.id ?? 'new'} loading={saving} onClose={() => setDialogOpen(false)} onSubmit={saveCategory} open />
      )}
      <ConfirmDialog
        confirmLabel={pendingDeactivate && isCategoryActive(pendingDeactivate) ? 'Desactivar categoría' : 'Activar categoría'}
        confirmLoading={saving}
        destructive={Boolean(pendingDeactivate && isCategoryActive(pendingDeactivate))}
        disabled={Boolean(apiMode && pendingDeactivate && !isCategoryActive(pendingDeactivate))}
        onCancel={() => setPendingDeactivate(null)}
        onConfirm={() => void deactivateCategory()}
        open={Boolean(pendingDeactivate)}
        title={pendingDeactivate && isCategoryActive(pendingDeactivate) ? 'Desactivar categoría' : 'Activar categoría'}
      >
        {pendingDeactivate && isCategoryActive(pendingDeactivate)
          ? <p>La categoría dejará de mostrarse en navegación, catálogo y detalle público. Esta acción no elimina sus datos.</p>
          : <p>Esta categoría está inactiva. El backend no ofrece un endpoint para reactivarla, así que no se enviará ninguna solicitud de activación.</p>}
      </ConfirmDialog>
    </section>
  )
}
