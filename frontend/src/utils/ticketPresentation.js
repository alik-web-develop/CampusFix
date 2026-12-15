export function statusLabel(status) {
  return status === 'IN_PROGRESS' ? 'In progress' : status.charAt(0) + status.slice(1).toLowerCase()
}

export function statusVariant(status) {
  return status === 'OPEN' ? 'status-open' : status === 'IN_PROGRESS' ? 'status-progress' : 'status-resolved'
}

export function priorityVariant(priority) {
  return priority === 'HIGH' ? 'danger' : priority === 'LOW' ? 'neutral' : 'warning'
}

export function formatTicketDate(value, includeTime = false) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        ...(includeTime ? { timeStyle: 'short' } : {}),
      }).format(date)
}
