import { profileName } from '../utils/profile'
import type { ApiUser } from '../../api/contracts/users'

export function TransactionUser({ user, fallback, detail = false }: {
  user?: ApiUser | null
  fallback?: string
  detail?: boolean
}) {
  if (!user) return <span>{fallback || 'Sin perfil registrado'}</span>
  return (
    <div style={{ overflowWrap: 'anywhere' }}>
      <strong>{profileName(user)}</strong>
      <div>{user.correo}</div>
      {detail && user.telefono && <div>{user.telefono}</div>}
    </div>
  )
}
