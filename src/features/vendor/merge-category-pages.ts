import type { ApiPage } from '../../api/contracts/common'
import type { Categoria } from '../../domain'

export type CategoryPage = ApiPage<Categoria>
export type CategoryPageLoader = (active: boolean, pageNumber: number) => Promise<CategoryPage>

function compareCategories(left: Categoria, right: Categoria): number {
  if (left.nombre < right.nombre) return -1
  if (left.nombre > right.nombre) return 1
  if (left.id < right.id) return -1
  if (left.id > right.id) return 1
  return 0
}

export async function mergeCategoryPagePrefix(
  limit: number,
  activeFirstPage: CategoryPage,
  inactiveFirstPage: CategoryPage,
  loadPage: CategoryPageLoader,
): Promise<readonly Categoria[]> {
  type Stream = {
    readonly active: boolean
    readonly totalPages: number
    pageNumber: number
    itemIndex: number
    items: readonly Categoria[]
  }

  const streams: Stream[] = [
    { active: true, totalPages: activeFirstPage.totalDePaginas, pageNumber: 1, itemIndex: 0, items: activeFirstPage.items },
    { active: false, totalPages: inactiveFirstPage.totalDePaginas, pageNumber: 1, itemIndex: 0, items: inactiveFirstPage.items },
  ]
  const ensureCandidate = async (stream: Stream) => {
    while (stream.itemIndex >= stream.items.length && stream.pageNumber < stream.totalPages) {
      stream.pageNumber += 1
      const response = await loadPage(stream.active, stream.pageNumber)
      stream.items = response.items
      stream.itemIndex = 0
    }
  }

  const merged: Categoria[] = []
  while (merged.length < limit) {
    await Promise.all(streams.map(ensureCandidate))
    const activeCategory = streams[0]!.items[streams[0]!.itemIndex]
    const inactiveCategory = streams[1]!.items[streams[1]!.itemIndex]
    if (!activeCategory && !inactiveCategory) break

    const stream = !inactiveCategory || (activeCategory && compareCategories(activeCategory, inactiveCategory) <= 0)
      ? streams[0]!
      : streams[1]!
    const category = stream.items[stream.itemIndex++]!
    merged.push({ ...category, activo: stream.active })
  }
  return merged
}
