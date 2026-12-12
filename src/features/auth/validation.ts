import type { BuyerProfileInput } from '../../services'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_CHARACTERS_PATTERN = /^(?:\+|00)?[\d\s()-]+$/
const LETTER_PATTERN = /\p{L}/u
const UPPERCASE_PATTERN = /\p{Lu}/u
const DIGIT_PATTERN = /\p{Nd}/u

export interface RegistrationValues extends BuyerProfileInput {
  readonly confirmPassword: string
  readonly password: string
}

export type RegistrationErrors = Partial<
  Record<keyof RegistrationValues, string>
>

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) return 'El correo electrónico es obligatorio.'
  if (!EMAIL_PATTERN.test(email.trim())) return 'Ingresa un correo electrónico válido.'
  return undefined
}

export function validateLoginPassword(password: string): string | undefined {
  if (!password) return 'La contraseña es obligatoria.'
  return undefined
}

export function validateRegistrationPassword(password: string): string | undefined {
  if (!password) return 'La contraseña es obligatoria.'
  if (
    password.length < 8 ||
    !LETTER_PATTERN.test(password) ||
    !UPPERCASE_PATTERN.test(password) ||
    !DIGIT_PATTERN.test(password)
  ) {
    return 'Usa al menos 8 caracteres, una letra mayúscula y un número.'
  }
  return undefined
}

export function validatePhone(phone: string): string | undefined {
  const value = phone.trim()
  const digits = value.replace(/\D/g, '')
  const digitCount = value.startsWith('00') ? digits.length - 2 : digits.length
  const openParentheses = [...value].filter((character) => character === '(').length
  const closeParentheses = [...value].filter((character) => character === ')').length
  const openingIndex = value.indexOf('(')
  const closingIndex = value.indexOf(')')

  if (
    !PHONE_CHARACTERS_PATTERN.test(value) ||
    digitCount < 7 ||
    digitCount > 15 ||
    openParentheses !== closeParentheses ||
    (openingIndex >= 0 && closingIndex < openingIndex)
  ) {
    return 'Ingresa un teléfono válido, por ejemplo +506 8888-7777.'
  }
  return undefined
}

export function validateBuyerProfile(
  values: BuyerProfileInput,
): Partial<Record<keyof BuyerProfileInput, string>> {
  return {
    apellido1: values.apellido1.trim() ? undefined : 'El primer apellido es obligatorio.',
    correo: validateEmail(values.correo),
    nombre: values.nombre.trim() ? undefined : 'El nombre es obligatorio.',
    telefono: validatePhone(values.telefono),
  }
}

export function validateRegistration(
  values: RegistrationValues,
): RegistrationErrors {
  const errors: RegistrationErrors = {
    apellido1: values.apellido1.trim()
      ? undefined
      : 'El primer apellido es obligatorio.',
    correo: validateEmail(values.correo),
    nombre: values.nombre.trim() ? undefined : 'El nombre es obligatorio.',
    telefono: validatePhone(values.telefono),
    password: validateRegistrationPassword(values.password),
    confirmPassword:
      values.confirmPassword === values.password
        ? undefined
        : 'Las contraseñas no coinciden.',
  }
  return Object.fromEntries(
    Object.entries(errors).filter(([, value]) => Boolean(value)),
  ) as RegistrationErrors
}
