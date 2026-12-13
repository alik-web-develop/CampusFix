import { api } from './client'

export function fetchCategories(signal) {
  return api.get('/api/categories/', { signal })
}

export function fetchTickets(filters = {}, signal) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === 'string' && value.trim()) {
      params.set(key, value.trim())
    }
  }
  const query = params.toString()
  return api.get(`/api/tickets/${query ? `?${query}` : ''}`, { signal })
}

export function fetchTicket(id, signal) {
  return api.get(`/api/tickets/${encodeURIComponent(id)}/`, { signal })
}

export function createTicket(ticket) {
  return api.post('/api/tickets/', ticket)
}

export function updateTicket(id, ticket) {
  return api.patch(`/api/tickets/${encodeURIComponent(id)}/`, ticket)
}

export function deleteTicket(id) {
  return api.delete(`/api/tickets/${encodeURIComponent(id)}/`)
}

export function updateTicketStatus(id, changes) {
  return api.patch(`/api/tickets/${encodeURIComponent(id)}/status/`, changes)
}

export function fetchTicketAttachments(ticketId, signal) {
  return api.get(`/api/tickets/${encodeURIComponent(ticketId)}/attachments/`, { signal })
}

export function uploadTicketAttachment(ticketId, file, kind = 'REPORT') {
  const body = new FormData()
  body.append('image', file)
  body.append('kind', kind)
  return api.post(`/api/tickets/${encodeURIComponent(ticketId)}/attachments/`, body)
}

export function deleteTicketAttachment(ticketId, attachmentId) {
  return api.delete(`/api/tickets/${encodeURIComponent(ticketId)}/attachments/${encodeURIComponent(attachmentId)}/`)
}

export function notifyTicketsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('campusfix:tickets-changed'))
  }
}
