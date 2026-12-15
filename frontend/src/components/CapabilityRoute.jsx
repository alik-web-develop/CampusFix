import { Navigate, Outlet } from 'react-router-dom'

import { useAuth } from '../hooks/useAuth'
import { hasCapability } from '../utils/roles'

export function CapabilityRoute({ capability }) {
  const { user } = useAuth()
  return hasCapability(user, capability) ? <Outlet /> : <Navigate to="/home" replace />
}
