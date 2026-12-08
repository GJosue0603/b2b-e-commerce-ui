import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderTestApp } from '../../../test/renderApp'

describe('AccreditationRequestPage', () => {
  it('presenta validación accesible para todos los datos obligatorios', async () => {
    const user = userEvent.setup()
    renderTestApp('/acreditacion/solicitar', 'buyer-regular')

    await user.click(
      await screen.findByRole('button', {
        name: 'Enviar solicitud de acreditación',
      }),
    )

    expect(screen.getByText('Ingresa el nombre de la empresa.')).toBeVisible()
    expect(
      screen.getByText('Ingresa la identificación de la empresa.'),
    ).toBeVisible()
    expect(screen.getByText('Adjunta la constancia PYME en formato PDF.')).toBeVisible()
    expect(
      screen.getByText('Debes aceptar la declaración para continuar.'),
    ).toBeVisible()
  })

  it('lista el documento local y valida un formulario completo', async () => {
    const user = userEvent.setup()
    const { router, services } = renderTestApp(
      '/acreditacion/solicitar',
      'buyer-regular',
    )
    await screen.findByRole('heading', {
      name: 'Solicitar acreditación PYME o MicroPYME',
    })

    await user.type(screen.getByLabelText(/Nombre de la empresa/), 'Nexo Café')
    await user.type(
      screen.getByLabelText(/Identificación de la empresa/),
      '3-101-999999',
    )
    await user.type(screen.getByLabelText(/Observaciones/), 'Comercio')
    await user.upload(
      screen.getByLabelText(/Constancia PYME/),
      new File(['demo'], 'personeria.pdf', { type: 'application/pdf' }),
    )
    await user.click(screen.getByRole('checkbox'))
    await user.click(
      screen.getByRole('button', { name: 'Enviar solicitud de acreditación' }),
    )

    expect(
      await screen.findByRole('heading', {
        name: 'Mi acreditación PYME o MicroPYME',
      }),
    ).toBeVisible()
    expect(router.state.location.pathname).toBe('/acreditacion/estado')
    await expect(
      services.pyme.getRequestByUser('demo-usuario-comprador-regular'),
    ).resolves.toMatchObject({
      estado: 'pendiente',
      documentos: ['local-demo://personeria.pdf'],
      nombreComercial: 'Nexo Café',
    })
  })
})
