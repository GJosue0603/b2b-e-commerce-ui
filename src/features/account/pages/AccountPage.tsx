import { Link } from 'react-router-dom'
import { routePatterns } from '../../../app/router/paths'
import { Alert, Badge, Button, Skeleton } from '../../../shared/ui'
import { ProfileForm } from '../components'
import { useAuth } from '../../auth/state'
import { hasCompleteAuthProfile } from '../../auth/state/auth-context'
import './account-page.css'

export function AccountPage() {
  const { actionStatus, authMode, profileError, profileStatus, reloadProfile, updateProfile, user } = useAuth()
  if (!user) return null
  if (profileStatus === 'loading') return <div className="container account-page"><header className="account-page__header"><div><h1>Mi cuenta</h1><p>Cargando tus datos personales y de contacto.</p></div></header><Skeleton height="12rem" /></div>
  if (profileStatus === 'error') return <div className="container account-page"><header className="account-page__header"><div><h1>Mi cuenta</h1><p>No pudimos cargar los datos de tu perfil.</p></div></header><Alert title="Perfil no disponible" variant="danger">{profileError ?? 'No se pudo consultar el perfil.'}<Button onClick={reloadProfile} size="sm" type="button" variant="secondary">Reintentar</Button></Alert></div>
  if (!hasCompleteAuthProfile(user)) {
    return (
      <div className="container account-page">
        <header className="account-page__header">
          <div>
            <h1>Mi cuenta</h1>
            <p>Consulta tus datos personales y de contacto.</p>
          </div>
        </header>
        <Alert title="Perfil incompleto" variant="warning">No se recibieron todos los datos personales para mostrar el formulario.</Alert>
      </div>
    )
  }

  return (
    <div className="container account-page">
      <header className="account-page__header">
        <div>
          <h1>Mi cuenta</h1>
          <p>Actualiza tus datos personales para compras y facturación.</p>
        </div>
        <Link className="account-page__orders" to={routePatterns.orders}>
          Ver mis pedidos
        </Link>
      </header>
      <div className="account-page__layout">
        <section className="account-card" aria-labelledby="profile-title">
          <h2 id="profile-title">Datos Personales y de Contacto</h2>
          <ProfileForm
            emailReadOnly={authMode === 'api'}
            key={user.id}
            loading={actionStatus === 'loading'}
            onSave={updateProfile}
            user={user}
          />
        </section>
        <div className="account-page__aside">
          <aside className="account-card account-card--pyme">
            <Badge variant="success">Beneficio opcional</Badge>
            <h2>Acreditación PYME</h2>
            <p>
              Consulta tu solicitud y vigencia. La acreditación no cambia tu rol
              Comprador.
            </p>
            <Link to={routePatterns.accreditationStatus}>
              Ver estado de acreditación <span aria-hidden="true">→</span>
            </Link>
          </aside>
          <aside className="account-card account-card--security">
            <span>♢</span>
            <div>
              <h2>Seguridad de la cuenta</h2>
              <p>Protección de datos, contraseña y métodos de acceso.</p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
