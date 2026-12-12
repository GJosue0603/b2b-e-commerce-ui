import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { AcreditacionPyme, Categoria, ItemCarrito, Producto } from '../../../domain'
import { paths } from '../../../app/router/paths'
import type { CartMutationResult } from '../../cart/state'
import {
  Alert,
  Button,
  EmptyState,
  Modal,
  Notification,
  Pagination,
  Select,
  Skeleton,
} from '../../../shared/ui'
import { CATALOG_PAGE_SIZE, filterCatalogProducts } from '../catalog-filtering'
import {
  clearCatalogFilters,
  parseCatalogQuery,
  patchCatalogQuery,
  type CatalogQueryPatch,
} from '../catalog-query'
import { CatalogFilters } from '../components/CatalogFilters'
import { CatalogActiveFilters, ProductCard } from '../components'
import { useCatalogData, type CatalogData } from '../hooks/useCatalogData'
import './catalog-page.css'

export interface CatalogPageProps {
  readonly accreditation?: AcreditacionPyme | null
  readonly onAddToCart?: (
    product: Producto,
    quantity: number,
  ) => CartMutationResult | Promise<CartMutationResult>
  readonly cartItems?: readonly ItemCarrito[]
  readonly onUpdateCartQuantity?: (
    product: Producto,
    quantity: number,
  ) => CartMutationResult | Promise<CartMutationResult>
}

export function CatalogPage({ accreditation, cartItems, onAddToCart, onUpdateCartQuantity }: CatalogPageProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const filters = parseCatalogQuery(searchParams)
  const dataState = useCatalogData(filters)

  const updateFilters = (patch: CatalogQueryPatch) => {
    setSearchParams(patchCatalogQuery(searchParams, patch))
  }

  const clearFilters = () => setSearchParams(clearCatalogFilters(searchParams))

  return (
    <div className="container catalog-page">
      <header className="catalog-page__header">
        <div className="catalog-page__heading">
          <div>
            <h1>Catálogo de Tecnología</h1>
            <p>
              Equipamiento certificado para hogar, estudio y entornos
              profesionales con entrega en Costa Rica.
            </p>
          </div>
          <div className="catalog-page__metadata" aria-label="Información comercial">
            <span>San José, Costa Rica</span>
            <span>Precios en colones (₡)</span>
          </div>
        </div>
      </header>

      {dataState.status === 'loading' && <CatalogLoading />}
      {dataState.status === 'error' && (
        <Alert title="No pudimos cargar el catálogo" variant="danger">
          Intenta nuevamente dentro de unos instantes.
        </Alert>
      )}
      {dataState.status === 'success' && (
        <CatalogContent
          accreditation={accreditation}
          categories={dataState.data.categories}
          clearFilters={clearFilters}
          filters={filters}
          mobileFiltersOpen={mobileFiltersOpen}
          onCloseMobileFilters={() => setMobileFiltersOpen(false)}
          onOpenMobileFilters={() => setMobileFiltersOpen(true)}
          onAddToCart={onAddToCart}
          cartItems={cartItems}
          onUpdateCartQuantity={onUpdateCartQuantity}
          products={dataState.data.products}
          serverPage={dataState.data.page}
          searchParams={searchParams}
          setSearchParams={setSearchParams}
          updateFilters={updateFilters}
        />
      )}
    </div>
  )
}

interface CatalogContentProps {
  readonly accreditation?: AcreditacionPyme | null
  readonly categories: readonly Categoria[]
  readonly clearFilters: () => void
  readonly filters: ReturnType<typeof parseCatalogQuery>
  readonly mobileFiltersOpen: boolean
  readonly onCloseMobileFilters: () => void
  readonly onOpenMobileFilters: () => void
  readonly onAddToCart?: CatalogPageProps['onAddToCart']
  readonly cartItems?: CatalogPageProps['cartItems']
  readonly onUpdateCartQuantity?: CatalogPageProps['onUpdateCartQuantity']
  readonly products: readonly Producto[]
  readonly serverPage?: CatalogData['page']
  readonly searchParams: URLSearchParams
  readonly setSearchParams: ReturnType<typeof useSearchParams>[1]
  readonly updateFilters: (patch: CatalogQueryPatch) => void
}

function CatalogContent({
  accreditation,
  categories,
  clearFilters,
  filters,
  mobileFiltersOpen,
  onCloseMobileFilters,
  onOpenMobileFilters,
  onAddToCart,
  cartItems,
  onUpdateCartQuantity,
  products,
  serverPage,
  searchParams,
  setSearchParams,
  updateFilters,
}: CatalogContentProps) {
  const localFilters = serverPage ? { ...filters, categoryId: '', page: 1, query: '' } : filters
  const localResult = filterCatalogProducts(products, localFilters, accreditation)
  const hasPageLocalFilters = filters.availability !== 'all' || filters.minimumPrice !== undefined || filters.maximumPrice !== undefined
  const result = serverPage && !hasPageLocalFilters
    ? { ...localResult, currentPage: serverPage.current, totalItems: serverPage.totalItems, totalPages: Math.max(1, serverPage.totalPages) }
    : localResult
  const [pendingProductId, setPendingProductId] = useState<string>()
  const [cartAction, setCartAction] = useState<CartMutationResult>()
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.nombre]),
  )

  const handleAddToCart = async (product: Producto) => {
    if (!onAddToCart) return
    setCartAction(undefined)
    setPendingProductId(product.id)
    try {
      setCartAction(await onAddToCart(product, 1))
    } catch (reason) {
      setCartAction({
        message:
          reason instanceof Error
            ? reason.message
            : 'No fue posible agregar el producto al carrito.',
        ok: false,
      })
    } finally {
      setPendingProductId(undefined)
    }
  }

  const handleQuantityChange = async (product: Producto, quantity: number) => {
    if (!onUpdateCartQuantity || pendingProductId) return
    setCartAction(undefined)
    setPendingProductId(product.id)
    try {
      setCartAction(await onUpdateCartQuantity(product, quantity))
    } catch (reason) {
      setCartAction({
        message:
          reason instanceof Error
            ? reason.message
            : 'No fue posible actualizar la cantidad del carrito.',
        ok: false,
      })
    } finally {
      setPendingProductId(undefined)
    }
  }

  const filtersElement = (
    <CatalogFilters
      categories={categories}
      filters={filters}
      onChange={updateFilters}
      onClear={clearFilters}
      onSubmit={onCloseMobileFilters}
    />
  )

  return (
    <div className="catalog-layout">
      <aside aria-label="Filtros del catálogo" className="catalog-sidebar">
        <div className="catalog-sidebar__filters">{filtersElement}</div>
        <div className="catalog-pyme-callout">
          <strong>¿Comprador empresarial?</strong>
          <p>
            Solicita la acreditación PYME desde tu cuenta para acceder a precios
            preferenciales durante su vigencia.
          </p>
          <Link to={paths.accreditationStatus}>Consultar acreditación PYME →</Link>
        </div>
      </aside>

      <section aria-labelledby="catalog-results-title" className="catalog-results">
        <div className="catalog-toolbar">
          <div>
            <h2 id="catalog-results-title" aria-live="polite">
              {result.totalItems === 1
                ? 'Mostrando 1 producto'
                : `Mostrando ${result.totalItems} productos`}
            </h2>
            <CatalogActiveFilters
              categoryName={categoryNames.get(filters.categoryId)}
              filters={filters}
              onChange={updateFilters}
            />
          </div>
          <Button
            className="catalog-mobile-filter-button"
            onClick={onOpenMobileFilters}
            variant="ghost"
          >
            Filtros
          </Button>
          <Select
            className="catalog-sort"
            label="Ordenar por"
            onChange={(event) =>
              updateFilters({
                sort: event.target.value as ReturnType<
                  typeof parseCatalogQuery
                >['sort'],
              })
            }
            value={filters.sort}
          >
            <option value="name-asc">Nombre: A–Z</option>
            <option value="name-desc">Nombre: Z–A</option>
            <option value="price-asc">Precio: menor a mayor</option>
            <option value="price-desc">Precio: mayor a menor</option>
          </Select>
        </div>
        {cartAction && (
          <Notification
            title={cartAction.ok ? 'Carrito actualizado' : 'No se pudo agregar'}
            variant={cartAction.ok ? 'success' : 'danger'}
            message={cartAction.message}
          />
        )}

        {result.totalItems === 0 ? (
          <EmptyState
            action={
              <Button onClick={clearFilters} variant="ghost">
                Limpiar filtros
              </Button>
            }
            description="Prueba una búsqueda más amplia o elimina algunos filtros."
            icon="◇"
            title="No encontramos productos"
          />
        ) : (
          <>
            <div className="catalog-grid">
              {result.items.map((product) => (
                <ProductCard
                  accreditation={accreditation}
                  categoryName={categoryNames.get(product.categoriaId)}
                  cta={
                    onAddToCart
                      ? {
                          kind: 'add-to-cart',
                          label: 'Agregar al carrito',
                          loading: pendingProductId === product.id,
                          disabled: pendingProductId !== undefined,
                          onClick: () => void handleAddToCart(product),
                        }
                      : {
                          kind: 'detail',
                          label: 'Ver detalle',
                          to: paths.productDetail(product.id),
                        }
                  }
                  detailPath={paths.productDetail(product.id)}
                  image={{ alt: product.nombre, src: product.imagenUrl }}
                  key={product.id}
                  onQuantityChange={onUpdateCartQuantity ? (quantity) => void handleQuantityChange(product, quantity) : undefined}
                  product={product}
                  quantity={cartItems?.find((item) => item.productoId === product.id)?.cantidad}
                  quantityPending={pendingProductId === product.id}
                />
              ))}
            </div>
            <Pagination
              currentPage={result.currentPage}
              label="Paginación del catálogo"
              onPageChange={(page) =>
                setSearchParams(
                  patchCatalogQuery(searchParams, { page }, false),
                )
              }
              totalPages={result.totalPages}
            />
          </>
        )}
      </section>

      <div className="catalog-mobile-filters">
        <Modal
          description="Combina búsqueda, categoría, precios y disponibilidad."
          onClose={onCloseMobileFilters}
          open={mobileFiltersOpen}
          size="sm"
          title="Filtrar productos"
        >
          {filtersElement}
        </Modal>
      </div>
    </div>
  )
}

function CatalogLoading() {
  return (
    <div aria-label="Cargando catálogo" className="catalog-loading">
      <Skeleton height="18rem" />
      <div className="catalog-grid">
        {Array.from({ length: CATALOG_PAGE_SIZE }, (_, index) => (
          <Skeleton height="22rem" key={index} />
        ))}
      </div>
    </div>
  )
}
