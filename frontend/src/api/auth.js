import { api } from './client'

export function fetchCsrfCookie(signal) {
  return api.get('/api/auth/csrf/', { signal })
}

export function fetchCurrentUser(signal) {
  return api.get('/api/auth/me/', { signal })
}

export function loginRequest({ username, password }, signal) {
  return api.post('/api/auth/login/', { username, password }, { signal })
}

export function registerRequest({ username, email, password }, signal) {
  return api.post('/api/auth/register/', { username, email, password }, { signal })
}

export function logoutRequest(signal) {
  return api.post('/api/auth/logout/', {}, { signal })
}
