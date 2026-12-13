import { Navigate, Outlet, useLocation } from 'react-router-dom'

import { BrandMark } from './BrandMark'
import { Alert } from './ui/Alert'
import { Button } from './ui/Button'
import { LoadingState } from './ui/LoadingState'
import { useAuth } from '../hooks/useAuth'

export function ProtectedRoute() {
  const { isInitializing, isAuthenticated, authError, refreshUser } = useAuth()
  const location = useLocation()

  if (isInitializing) {
    return <LoadingState fullScreen message="Checking session..." />
  }

  if (authError) {
    return (
      <main className="recovery-screen">
        <section className="cf-card recovery-screen__card" aria-labelledby="recovery-title">
          <BrandMark />
          <h1 id="recovery-title" className="recovery-screen__title">
            Backend connection unavailable
          </h1>
          <Alert variant="error">{authError}</Alert>
          <Button variant="primary" onClick={() => refreshUser()}>
            Retry connection
          </Button>
        </section>
      </main>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return <Outlet />
}
