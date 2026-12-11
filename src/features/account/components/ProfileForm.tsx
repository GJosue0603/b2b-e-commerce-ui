import { useState, type FormEvent } from 'react'
import type { Usuario } from '../../../domain'
import type { BuyerProfileInput } from '../../../services'
import { Button, Notification, TextField } from '../../../shared/ui'
import { hasCompleteAuthProfile, type AuthResult } from '../../auth/state/auth-context'
import { validateBuyerProfile } from '../../auth/validation'

export interface ProfileFormProps {
  readonly emailReadOnly?: boolean
  readonly loading?: boolean
  readonly onSave: (input: BuyerProfileInput) => Promise<AuthResult>
  readonly user: Usuario
}

function splitApellidos(apellidos: string): { apellido1: string; apellido2: string } {
  const [apellido1 = '', ...rest] = apellidos.trim().split(/\s+/)
  return { apellido1, apellido2: rest.join(' ') }
}

function profileFromUser(user: Usuario): BuyerProfileInput {
  const separated = splitApellidos(user.apellidos)
  return {
    apellido1: user.apellido1 ?? separated.apellido1,
    apellido2: user.apellido2 ?? separated.apellido2,
    correo: user.correo,
    nombre: user.nombre,
    telefono: user.telefono,
  }
}

export function ProfileForm({ emailReadOnly = false, loading = false, onSave, user }: ProfileFormProps) {
  const [values, setValues] = useState(() => profileFromUser(user))
  const [errors, setErrors] = useState<
    Partial<Record<keyof BuyerProfileInput, string>>
  >({})
  const [result, setResult] = useState<{ message: string; ok: boolean }>()

  const setValue = (field: keyof BuyerProfileInput, value: string) => {
    setValues((current) => ({ ...current, [field]: value }))
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextErrors = validateBuyerProfile(values)
    setErrors(nextErrors)
    setResult(undefined)
    if (Object.values(nextErrors).some(Boolean)) return
    const nextResult = await onSave(values)
    setResult(nextResult)
    const updatedUser = nextResult.user
    if (nextResult.ok && updatedUser && hasCompleteAuthProfile(updatedUser)) {
      setValues(profileFromUser(updatedUser))
    }
  }

  return (
    <form className="profile-form" noValidate onSubmit={handleSubmit}>
      {result && (
        <Notification
          title={result.ok ? 'Datos actualizados' : 'No pudimos guardar'}
          variant={result.ok ? 'success' : 'danger'}
          message={result.ok ? 'Los cambios del perfil se guardaron correctamente.' : result.message}
        />
      )}
      <section aria-labelledby="profile-personal-title" className="profile-form__section">
        <h3 id="profile-personal-title">Datos personales</h3>
        <div className="profile-form__row">
          <TextField
            autoComplete="given-name"
            error={errors.nombre}
            label="Nombre"
            onChange={(event) => setValue('nombre', event.target.value)}
            required
            value={values.nombre}
          />
          <TextField autoComplete="family-name" error={errors.apellido1} label="Primer apellido" onChange={(event) => setValue('apellido1', event.target.value)} required value={values.apellido1} />
          <TextField autoComplete="additional-name" error={errors.apellido2} label="Segundo apellido" onChange={(event) => setValue('apellido2', event.target.value)} value={values.apellido2} />
        </div>
      </section>
      <section aria-labelledby="profile-contact-title" className="profile-form__section">
        <h3 id="profile-contact-title">Datos de contacto</h3>
        <div className="profile-form__contact-row">
          <TextField
            autoComplete="email"
            error={errors.correo}
            label="Correo electrónico"
            onChange={(event) => setValue('correo', event.target.value)}
            readOnly={emailReadOnly}
            required
            type="email"
            value={values.correo}
          />
          <TextField
            autoComplete="tel"
            error={errors.telefono}
            label="Teléfono"
            onChange={(event) => setValue('telefono', event.target.value)}
            required
            type="tel"
            value={values.telefono}
          />
        </div>
      </section>
      <Button loading={loading} type="submit">Guardar cambios</Button>
    </form>
  )
}
