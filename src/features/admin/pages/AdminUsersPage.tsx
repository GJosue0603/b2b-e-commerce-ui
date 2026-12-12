import { useEffect, useMemo, useState } from 'react'
import type { ApiPage } from '../../../api/contracts/common'
import { ApiHttpError } from '../../../api/http-client'
import { createAdminUsersService } from '../../../api/services/admin-users'
import { useAppServices } from '../../../app/services'
import type { RolUsuario, Usuario } from '../../../domain'
import { useAuth } from '../../auth/state'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DropdownSelect,
  EmptyState,
  KpiCard,
  Modal,
  Skeleton,
  TextField,
  TablePagination,
} from '../../../shared/ui'
import { getAdminApiErrorMessage } from '../admin-api-errors'
import { formatAdminDate } from './admin-utils'
import './admin-pages.css'

const adminUsersApi = createAdminUsersService()
const PAGE_SIZE = 8

export function AdminUsersPage() {
  const { users } = useAppServices()
  const { authMode, signOut, user: currentUser } = useAuth()
  const [pending, setPending] = useState<Usuario | null>(null)
  const [saving, setSaving] = useState(false)
  const [changeError, setChangeError] = useState('')
  const [revision, setRevision] = useState(0)
  const [directory, setDirectory] = useState<readonly Usuario[]>([])
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<RolUsuario | 'todos'>('todos')
  const [activeFilter, setActiveFilter] = useState<'todos' | 'activos' | 'inactivos'>('todos')
  const apiActiveFilter = authMode === 'api' ? activeFilter : 'todos'
  const [page, setPage] = useState(1)
  const [pageInfo, setPageInfo] = useState<Pick<
    ApiPage<Usuario>,
    'cantidadTotalDeItems' | 'numeroDePagina' | 'totalDePaginas'
  > | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const [detailUser, setDetailUser] = useState<Usuario | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string>()

  useEffect(() => {
    let active = true
    const controller = new AbortController()

    const loadDirectory = async () => {
      if (authMode === 'api') {
        const result = await adminUsersApi.listUsersPage(
          { numeroDePagina: page, cantidadPorPagina: PAGE_SIZE, ...(apiActiveFilter !== 'todos' ? { activo: apiActiveFilter === 'activos' } : {}) },
          { signal: controller.signal },
        )
        if (!active) return
        setDirectory(result.items)
        setPageInfo({
          cantidadTotalDeItems: result.cantidadTotalDeItems,
          numeroDePagina: result.numeroDePagina,
          totalDePaginas: result.totalDePaginas,
        })
        return
      }

      const nextUsers = await users.list({ signal: controller.signal })
      if (!active) return
      setDirectory(nextUsers)
      setPageInfo(null)
    }

    void loadDirectory()
      .catch((reason: unknown) => {
        if (!active || controller.signal.aborted) return
        if (reason instanceof ApiHttpError && reason.status === 401) {
          void signOut()
        }
        setError(
          authMode === 'api'
            ? getAdminApiErrorMessage(reason, 'usuario')
            : 'No se pudo cargar el directorio de usuarios demostrativo.',
        )
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
      controller.abort()
    }
  }, [apiActiveFilter, authMode, page, revision, signOut, users])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('es')
    return directory.filter((user) => {
      const matchesRole = role === 'todos' || user.rol === role
      const matchesActive = activeFilter === 'todos' || user.activo === (activeFilter === 'activos')
      const matchesText = !normalized || `${user.nombre} ${user.apellidos} ${user.correo} ${user.id}`.toLocaleLowerCase('es').includes(normalized)
      return matchesRole && matchesActive && matchesText
    })
  }, [activeFilter, directory, query, role])

  const changeStatus = async () => {
    if (!pending || pending.id === currentUser?.id || saving) return
    setSaving(true)
    setChangeError('')
    try {
      const updated = await adminUsersApi.setActive(pending.id, !pending.activo)
      setDirectory((items) => items.map((item) => item.id === updated.id ? updated : item))
      setPending(null)
      setLoading(true)
      if (apiActiveFilter !== 'todos' && directory.length === 1 && page > 1) setPage(page - 1)
      setRevision((value) => value + 1)
    } catch (reason) {
      if (reason instanceof ApiHttpError && reason.status === 401) await signOut()
      setChangeError('No se pudo cambiar el estado. Verifica los permisos y vuelve a intentarlo.')
    } finally {
      setSaving(false)
    }
  }

  const count = (value: RolUsuario) => directory.filter((user) => user.rol === value).length
  const loadUserDetail = async (userId: string) => {
    setDetailUser(null)
    setDetailError(undefined)
    setDetailLoading(true)
    try {
      const user =
        authMode === 'api'
          ? await adminUsersApi.getUserById(userId)
          : await users.getById(userId)
      if (!user) throw new Error('No se encontró el usuario solicitado.')
      setDetailUser(user)
    } catch (reason) {
      if (reason instanceof ApiHttpError && reason.status === 401) {
        void signOut()
      }
      setDetailError(
        authMode === 'api'
          ? getAdminApiErrorMessage(reason, 'usuario')
          : 'No se pudo cargar el detalle demostrativo del usuario.',
      )
    } finally {
      setDetailLoading(false)
    }
  }

  return (
    <section className="admin-page">
      <header className="admin-page__header">
        <div><h1 aria-label="Usuarios" className="dashboard-page-title">Gestión de Usuarios del Sistema</h1><p>Administración centralizada de compradores, vendedores y administradores.</p></div>
      </header>
      <div className="admin-toolbar admin-toolbar--filters admin-users-toolbar">
        <TextField label={authMode === 'api' ? 'Buscar en esta página' : 'Buscar usuarios'} onChange={(event) => { setQuery(event.target.value); if (authMode === 'api' && page !== 1) { setLoading(true); setError(undefined); setPage(1) } }} placeholder="Nombre, correo o ID" type="search" value={query} />
        <DropdownSelect<RolUsuario | 'todos'> label="Filtrar por rol" onChange={(value) => { setRole(value); if (authMode === 'api' && page !== 1) { setLoading(true); setError(undefined); setPage(1) } }} options={[{ label: 'Todos los roles', value: 'todos' }, { label: 'Compradores', value: 'comprador' }, { label: 'Vendedores', value: 'vendedor' }, { label: 'Administradores', value: 'administrador' }]} value={role} />
        <DropdownSelect<typeof activeFilter> label="Filtrar por estado" onChange={(value) => { setActiveFilter(value); if (authMode === 'api') { setLoading(true); setError(undefined); setPage(1) } }} options={[{ label: 'Todos los estados', value: 'todos' }, { label: 'Activos', value: 'activos' }, { label: 'Inactivos', value: 'inactivos' }]} value={activeFilter} />
      </div>
      <div className="admin-kpis">
        <KpiCard label={pageInfo ? 'Total usuarios' : 'Total usuarios demo'} value={pageInfo?.cantidadTotalDeItems ?? directory.length} />
        <KpiCard label={pageInfo ? 'Compradores en página' : 'Compradores'} tone="success" value={count('comprador')} />
        <KpiCard label={pageInfo ? 'Vendedores en página' : 'Vendedores'} value={count('vendedor')} />
        <KpiCard label={pageInfo ? 'Administradores en página' : 'Administradores'} value={count('administrador')} />
      </div>
      {loading && <Skeleton height="24rem" />}
      {error && <Alert variant="danger">{error}</Alert>}
      {!loading && !error && (
        filtered.length === 0 ? (
          <EmptyState description={query || role !== 'todos' || activeFilter !== 'todos' ? 'Prueba con otros términos, rol o estado.' : 'No hay usuarios en esta página.'} title="No se encontraron usuarios" />
        ) : (
          <div className="admin-table-scroll table-scroll-region" tabIndex={0}><table className="admin-table"><thead><tr><th>Usuario</th><th>Correo electrónico</th><th>Rol</th><th>Estado</th><th>Fecha de creación</th><th>Acciones</th></tr></thead><tbody>
            {filtered.map((user) => <tr key={user.id}><td><strong>{user.nombre} {user.apellidos}</strong><small>{user.id}</small></td><td>{user.correo}</td><td><Badge variant={user.rol === 'administrador' ? 'neutral' : user.rol === 'vendedor' ? 'primary' : 'success'}>{user.rol.toUpperCase()}</Badge></td><td><Badge variant={user.activo ? 'success' : 'danger'}>{user.activo ? 'Activo' : 'Inactivo'}</Badge></td><td>{formatAdminDate(user.fechaCreacion)}</td><td><div className="admin-user-actions"><Button aria-haspopup="dialog" className="admin-user-detail-trigger" disabled={detailLoading} onClick={() => void loadUserDetail(user.id)} size="sm" variant="secondary">Ver detalle</Button>
              {authMode === 'api' && currentUser && user.id !== currentUser.id && (
                <Button size="sm" variant={user.activo ? 'danger' : 'secondary'} aria-haspopup="dialog"
                  onClick={() => { setChangeError(''); setPending(user) }}>
                  {user.activo ? 'Inactivar' : 'Activar'}
                </Button>
              )}
            </div></td></tr>)}
          </tbody></table></div>
        )
      )}
      {pageInfo && !loading && !error && (
        <TablePagination currentPage={pageInfo.numeroDePagina} totalItems={pageInfo.cantidadTotalDeItems} totalPages={pageInfo.totalDePaginas} pageSize={PAGE_SIZE} itemLabel="usuarios" label="Paginación de usuarios" onPageChange={(nextPage) => { setLoading(true); setError(undefined); setPage(nextPage) }} />
      )}
      {pending && <ConfirmDialog open title={pending.activo ? 'Inactivar usuario' : 'Activar usuario'}
        confirmLabel={pending.activo ? 'Inactivar' : 'Activar'} confirmLoading={saving}
        destructive={pending.activo} onCancel={() => { if (!saving) setPending(null) }}
        onConfirm={() => void changeStatus()}>
        <p>{pending.nombre} {pending.apellidos} ({pending.correo}) {pending.activo
          ? 'perderá el acceso al sistema. Se conservarán sus pedidos e historial.'
          : 'podrá volver a iniciar sesión.'}</p>
        {changeError && <Alert variant="danger">{changeError}</Alert>}
      </ConfirmDialog>}
      <Modal className="admin-user-detail-modal" description="Información de la cuenta y acceso al sistema." onClose={() => { setDetailUser(null); setDetailError(undefined) }} open={detailLoading || Boolean(detailUser) || Boolean(detailError)} title="Detalle del usuario">
        {detailLoading && <Skeleton height="8rem" />}
        {detailError && <Alert variant="danger">{detailError}</Alert>}
        {detailUser && (
          <div className="admin-user-detail">
            <header className="admin-user-detail__identity">
              <span aria-hidden="true" className="admin-user-detail__avatar">{`${detailUser.nombre[0] ?? ''}${detailUser.apellidos[0] ?? ''}`}</span>
              <div><h3>{detailUser.nombre} {detailUser.apellidos}</h3><p>{detailUser.correo}</p></div>
            </header>
            <div className="admin-user-detail__badges"><Badge variant={detailUser.rol === 'administrador' ? 'neutral' : detailUser.rol === 'vendedor' ? 'primary' : 'success'}>{detailUser.rol.toUpperCase()}</Badge><Badge variant={detailUser.activo ? 'success' : 'danger'}>{detailUser.activo ? 'Activo' : 'Inactivo'}</Badge></div>
            <dl className="admin-description-list">
              <div><dt>ID de usuario</dt><dd>{detailUser.id}</dd></div>
              <div><dt>Teléfono</dt><dd>{detailUser.telefono || '—'}</dd></div>
              <div><dt>Fecha de creación</dt><dd>{formatAdminDate(detailUser.fechaCreacion)}</dd></div>
          </dl>
          </div>
        )}
      </Modal>
    </section>
  )
}
