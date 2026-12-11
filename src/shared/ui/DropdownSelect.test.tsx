import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { DropdownSelect } from './DropdownSelect'

describe('DropdownSelect', () => {
  it('muestra opciones, actualiza la selección y permite navegar con teclado', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<DropdownSelect
      label="Inventario"
      onChange={onChange}
      options={[
        { label: 'Todos', value: 'todos' },
        { label: 'Disponible', value: 'disponible' },
        { label: 'Agotado', value: 'agotado' },
      ]}
      value="todos"
    />)

    const trigger = screen.getByRole('button', { name: 'Inventario Todos' })
    await user.click(trigger)
    const listbox = screen.getByRole('listbox', { name: 'Inventario' })
    expect(listbox).toBeVisible()
    expect(screen.getByRole('option', { name: 'Todos' })).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledWith('disponible')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('cierra con Escape y al hacer clic fuera', async () => {
    const user = userEvent.setup()
    render(<><DropdownSelect label="Categoría" onChange={() => {}} options={[{ label: 'Todas', value: '' }, { label: 'Audio', value: 'audio' }]} value="" /><button>Fuera</button></>)
    const trigger = screen.getByRole('button', { name: 'Categoría Todas' })

    await user.click(trigger)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()

    await user.click(trigger)
    await user.click(screen.getByRole('button', { name: 'Fuera' }))
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
