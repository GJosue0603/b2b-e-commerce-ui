import { describe, expect, it } from 'vitest'
import {
  validateLoginPassword,
  validatePhone,
  validateRegistration,
  validateRegistrationPassword,
} from './validation'

const validRegistration = {
  apellido1: 'Vargas',
  apellido2: 'Mora',
  confirmPassword: 'Clave1234',
  correo: 'lucia@example.test',
  nombre: 'Lucía',
  password: 'Clave1234',
  telefono: '+506 8888-7777',
}

describe('validaciones compatibles con el registro API', () => {
  it('acepta una contraseña que cumple las reglas del backend', () => {
    expect(validateRegistrationPassword('Clave1234')).toBeUndefined()
  })

  it.each(['clave1234', 'Claveeeee', 'Clave12', '12345678']) (
    'rechaza la contraseña %s cuando no cumple todos los requisitos',
    (password) => {
      expect(validateRegistrationPassword(password)).toMatch(
        /8 caracteres, una letra mayúscula y un número/,
      )
    },
  )

  it('no obliga a cambiar contraseñas existentes al iniciar sesión', () => {
    expect(validateLoginPassword('clave1234')).toBeUndefined()
    expect(validateLoginPassword('')).toBe('La contraseña es obligatoria.')
  })

  it.each(['8888 7777', '+506 8888-7777', '00506 8888-7777']) (
    'acepta el formato de teléfono %s para que el backend haga la validación final',
    (phone) => {
      expect(validatePhone(phone)).toBeUndefined()
    },
  )

  it.each(['----------', '123', '+(506 8888-7777', '1234567890123456', 'teléfono']) (
    'rechaza un teléfono mal formado: %s',
    (phone) => {
      expect(validatePhone(phone)).toBeTruthy()
    },
  )

  it('integra las reglas de contraseña y teléfono en el formulario de registro', () => {
    expect(validateRegistration(validRegistration)).toEqual({})
    expect(
      validateRegistration({
        ...validRegistration,
        password: 'clave1234',
        confirmPassword: 'clave1234',
      }).password,
    ).toMatch(/mayúscula/)
    expect(
      validateRegistration({ ...validRegistration, telefono: '--------' }).telefono,
    ).toMatch(/teléfono válido/)
  })
})
