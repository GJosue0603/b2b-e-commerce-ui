import { describe, expect, it, vi } from 'vitest'
import type { Categoria } from '../../domain'
import { mergeCategoryPagePrefix, type CategoryPage } from './merge-category-pages'

function page(items: readonly Categoria[], pageNumber: number, totalItems: number): CategoryPage {
  return {
    cantidadPorPagina: 2,
    cantidadTotalDeItems: totalItems,
    items,
    numeroDePagina: pageNumber,
    totalDePaginas: Math.ceil(totalItems / 2),
  }
}

function category(id: string, nombre: string): Categoria {
  return { id, nombre, descripcion: nombre }
}

describe('combinación alfabética de páginas de categorías', () => {
  it('mezcla activas e inactivas alfabéticamente y conserva el estado de origen', async () => {
    const activeFirst = page([category('a1', 'Alfa'), category('a2', 'Charlie')], 1, 4)
    const inactiveFirst = page([category('i1', 'Bravo'), category('i2', 'Delta')], 1, 4)
    const loader = vi.fn(async (active: boolean, pageNumber: number) =>
      active
        ? page([category('a3', 'Echo'), category('a4', 'Golf')], pageNumber, 4)
        : page([category('i3', 'Foxtrot'), category('i4', 'Hotel')], pageNumber, 4),
    )

    const merged = await mergeCategoryPagePrefix(5, activeFirst, inactiveFirst, loader)

    expect(merged.map(({ nombre, activo }) => [nombre, activo])).toEqual([
      ['Alfa', true], ['Bravo', false], ['Charlie', true], ['Delta', false], ['Echo', true],
    ])
    expect(loader).toHaveBeenCalledWith(true, 2)
    expect(loader).toHaveBeenCalledWith(false, 2)
  })

  it('solo solicita páginas adicionales necesarias para llegar al prefijo pedido', async () => {
    const first = page([category('a1', 'Alfa'), category('a2', 'Charlie')], 1, 4)
    const inactive = page([category('i1', 'Bravo'), category('i2', 'Delta')], 1, 4)
    const loader = vi.fn(async (active: boolean, pageNumber: number) =>
      page([category(`${active ? 'a' : 'i'}3`, active ? 'Echo' : 'Foxtrot'), category(`${active ? 'a' : 'i'}4`, active ? 'Golf' : 'Hotel')], pageNumber, 4),
    )

    await mergeCategoryPagePrefix(3, first, inactive, loader)

    expect(loader).not.toHaveBeenCalled()
  })
})
