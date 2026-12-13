import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { LoadingState } from './ui/LoadingState'
import { useAuth } from '../hooks/useAuth'
import { getSafeRedirectTarget } from '../utils/navigation'

export function GuestRoute() {
  const { isInitializing, isAuthenticated } = useAuth()
  const location = useLocation()

  if (isInitializing) {
    return <LoadingState fullScreen message="Checking session..." />
  }

  if (isAuthenticated) {
    const target = getSafeRedirectTarget(location.state?.from)
    return <Navigate to={target} replace />
  }

  return <Outlet />
}
