import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  fetchCurrentUser,
  loginRequest,
  logoutRequest,
  registerRequest,
} from '../api/auth'
import { AuthContext } from './authContextValue'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isInitializing, setIsInitializing] = useState(true)
  const [authError, setAuthError] = useState(null)
  const epochRef = useRef(0)

  const syncSession = useCallback(async (signal) => {
    const requestEpoch = ++epochRef.current

    try {
      const currentUser = await fetchCurrentUser(signal)
      if (epochRef.current !== requestEpoch) {
        return null
      }
      setUser(currentUser)
      setAuthError(null)
      setIsInitializing(false)
      return currentUser
    } catch (error) {
      if (error.name === 'AbortError') {
        return null
      }
      if (epochRef.current !== requestEpoch) {
        return null
      }

      if (error.status === 401 || error.status === 403) {
        setUser(null)
        setAuthError(null)
      } else {
        setUser(null)
        setAuthError(
          error.message || 'Unable to verify session with the backend server.',
        )
      }
      setIsInitializing(false)
      return null
    }
  }, [])

  const refreshUser = useCallback(
    async (signal) => {
      setIsInitializing(true)
      setAuthError(null)
      return syncSession(signal)
    },
    [syncSession],
  )

  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => syncSession(controller.signal))
    return () => controller.abort()
  }, [syncSession])

  const login = useCallback(async ({ username, password }) => {
    const authenticatedUser = await loginRequest({ username, password })
    epochRef.current += 1
    setUser(authenticatedUser)
    setAuthError(null)
    setIsInitializing(false)
    return authenticatedUser
  }, [])

  const register = useCallback(async ({ username, email, password }) => {
    return registerRequest({ username, email, password })
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutRequest()
    } catch (error) {
      if (error.status !== 401) {
        throw error
      }
    }
    epochRef.current += 1
    setUser(null)
    setAuthError(null)
    setIsInitializing(false)
  }, [])

  const value = useMemo(
    () => ({
      user,
      isInitializing,
      isAuthenticated: Boolean(user),
      authError,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, isInitializing, authError, login, register, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
