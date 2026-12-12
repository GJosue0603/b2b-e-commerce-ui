import { Outlet, useLocation } from 'react-router-dom'
import { DashboardHeader, getDashboardNavigation, StoreFooter, StoreHeader } from '../navigation'
import type { RolUsuario } from '../../domain'
import { routePatterns } from '../../app/router/paths'

export interface StoreLayoutProps {
  readonly authenticated?: boolean
  readonly role?: RolUsuario
  readonly cartItemCount?: number
  readonly cartStatus?: 'loading' | 'success' | 'error' | 'unauthenticated'
  readonly onSignOut?: () => Promise<void> | void
}

export function StoreLayout({
  authenticated = false,
  role,
  cartItemCount = 0,
  cartStatus = 'success',
  onSignOut,
}: StoreLayoutProps) {
  const { pathname } = useLocation()
  const showStoreFooter = pathname !== routePatterns.account

  return (
    <div className="store-layout">
      {authenticated && role && role !== 'comprador' ? (
        <DashboardHeader cartItemCount={cartItemCount} cartStatus={cartStatus} items={getDashboardNavigation(role)} onSignOut={onSignOut ?? (() => {})} role={role} />
      ) : (
        <StoreHeader
          authenticated={authenticated}
          cartItemCount={cartItemCount}
          cartStatus={cartStatus}
          onSignOut={onSignOut}
        />
      )}
      <main className="store-layout__content">
        <Outlet />
      </main>
      {showStoreFooter && <StoreFooter authenticated={authenticated} role={role} />}
    </div>
  )
}
