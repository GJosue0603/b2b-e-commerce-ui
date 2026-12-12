import type { ApiUser } from '../../api/contracts/users'

export function profileName(user: Pick<ApiUser, 'nombre' | 'apellido1' | 'apellido2'>) {
  return [user.nombre, user.apellido1, user.apellido2].filter(Boolean).join(' ')
}

export function profileText(user?: ApiUser | null) {
  return user ? [profileName(user), user.correo].join(' ') : ''
}
