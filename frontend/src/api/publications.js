import { api } from './client'

export const PUBLICATION_CATEGORIES = [
  { value: 'technology', label: 'Technology' },
  { value: 'competitions', label: 'Competitions' },
  { value: 'school-events', label: 'School events' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'announcements', label: 'General announcements' },
]

export const fetchPublications = (params = {}, signal) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value))
  return api.get(`/api/publications/${query.size ? `?${query}` : ''}`, { signal })
}
export const fetchPublication = (id, signal) => api.get(`/api/publications/${id}/`, { signal })
export const fetchManagedPublications = (params = {}, signal) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value))
  return api.get(`/api/publications/management/${query.size ? `?${query}` : ''}`, { signal })
}
export const createPublication = (body) => api.post('/api/publications/management/', body)
export const updatePublication = (id, body) => api.patch(`/api/publications/management/${id}/`, body)
export const publicationAction = (id, action) => api.post(`/api/publications/management/${id}/action/`, { action })
export const fetchTechnicians = (signal) => api.get('/api/auth/management/technicians/', { signal })
export const setTechnicianAvailability = (id, is_available) => api.patch(`/api/auth/management/technicians/${id}/`, { is_available })
export const fetchRoleUsers = (params = {}, signal) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value))
  return api.get(`/api/auth/management/roles/${query.size ? `?${query}` : ''}`, { signal })
}
export const updateUserRole = (id, role) => api.patch(`/api/auth/management/roles/${id}/`, { role })
