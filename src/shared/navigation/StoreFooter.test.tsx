import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { StoreFooter } from './StoreFooter'

describe('StoreFooter', () => {
  it('deja visible pero deshabilitada la acreditación para vendedor', () => {
    render(
      <MemoryRouter>
        <StoreFooter authenticated role="vendedor" />
      </MemoryRouter>,
    )

    const accreditation = screen.getByText('Acreditación PYME')
    expect(accreditation).toHaveAttribute('aria-disabled', 'true')
    expect(accreditation.closest('a')).toBeNull()
  })

  it('mantiene la acreditación como enlace para comprador', () => {
    render(
      <MemoryRouter>
        <StoreFooter authenticated role="comprador" />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: 'Acreditación PYME' })).toHaveAttribute(
      'href',
      '/acreditacion/estado',
    )
  })
})
