import { api } from './client'

export function fetchStats(signal) {
  return api.get('/api/stats/', { signal })
}
