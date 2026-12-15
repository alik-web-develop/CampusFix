import { useEffect, useState } from 'react'
import { ClipboardList, Plus, RefreshCw, Search, X } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { fetchCategories, fetchTickets } from '../api/tickets'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LoadingState } from '../components/ui/LoadingState'
import { TicketTable } from '../components/TicketTable'
import { TicketBoard } from '../components/TicketBoard'
import { Select } from '../components/ui/Select'
import { useAuth } from '../hooks/useAuth'
import { hasCapability } from '../utils/roles'

const EMPTY_FILTERS = { search: '', status: '', priority: '', category: '' }

export function TicketsPage() {
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const initialParams = new URLSearchParams(location.search)
  const isTechnician = hasCapability(user, 'tickets:campus')
  const [filters, setFilters] = useState(() => ({
    search: initialParams.get('search') || '', status: initialParams.get('status') || '',
    priority: initialParams.get('priority') || '', category: initialParams.get('category') || '',
  }))
  const [searchQuery, setSearchQuery] = useState('')
  const [categories, setCategories] = useState([])
  const [categoryError, setCategoryError] = useState('')
  const [categoryReload, setCategoryReload] = useState(0)
  const [reload, setReload] = useState(0)
  const [state, setState] = useState({ status: 'loading', tickets: [], error: '' })
  const [ticketScope, setTicketScope] = useState(initialParams.get('scope') === 'mine' ? 'mine' : 'all')
  const [viewMode, setViewMode] = useState(initialParams.get('view') === 'board' ? 'board' : 'table')
  const assignedOnly = user?.capabilities?.includes('tickets:assignments') && new URLSearchParams(location.search).get('assigned') === 'me'
  const assignmentParams = new URLSearchParams(location.search)
  assignmentParams.set('assigned', 'me')
  assignmentParams.delete('scope')
  const { status, priority, category } = filters

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearchQuery(filters.search.trim()), 300)
    return () => window.clearTimeout(timeout)
  }, [filters.search])

  useEffect(() => {
    const controller = new AbortController()
    fetchCategories(controller.signal)
      .then(setCategories)
      .catch((error) => {
        if (error.name !== 'AbortError') setCategoryError(error.message)
      })
    return () => controller.abort()
  }, [categoryReload])

  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return null
      setState({ status: 'loading', tickets: [], error: '' })
      return fetchTickets({ status, priority, category, search: searchQuery, ...(assignedOnly ? { assigned: 'me' } : {}) }, controller.signal)
    }).then((tickets) => {
      if (!tickets) return
      setState({ status: 'ready', tickets, error: '' })
    }).catch((error) => {
        if (error.name !== 'AbortError') {
          setState({ status: 'error', tickets: [], error: error.message })
        }
      })
    return () => controller.abort()
  }, [status, priority, category, searchQuery, reload, assignedOnly])

  function updateFilter(name, value) {
    setFilters((current) => ({ ...current, [name]: value }))
    const params = new URLSearchParams(location.search)
    if (value) params.set(name, value)
    else params.delete(name)
    navigate({ pathname: '/tickets', search: params.toString() ? `?${params}` : '' }, { replace: true })
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS)
    const params = new URLSearchParams(location.search)
    for (const name of Object.keys(EMPTY_FILTERS)) params.delete(name)
    navigate({ pathname: '/tickets', search: params.toString() ? `?${params}` : '' }, { replace: true })
  }

  function setView(value) {
    setViewMode(value)
    const params = new URLSearchParams(location.search)
    if (value === 'table') params.delete('view')
    else params.set('view', value)
    navigate({ pathname: '/tickets', search: params.toString() ? `?${params}` : '' }, { replace: true })
  }

  function setScope(value) {
    setTicketScope(value)
    const params = new URLSearchParams(location.search)
    if (value === 'all') params.delete('scope')
    else params.set('scope', value)
    params.delete('assigned')
    navigate({ pathname: '/tickets', search: params.toString() ? `?${params}` : '' }, { replace: true })
  }

  function retry() {
    setCategoryError('')
    setCategoryReload((value) => value + 1)
    setReload((value) => value + 1)
  }

  const visibleTickets = isTechnician && !assignedOnly && ticketScope === 'mine'
    ? state.tickets.filter((ticket) => ticket.author.id === user?.id)
    : state.tickets
  const activeFilterCount = Object.values(filters).filter(Boolean).length

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <span className="page-eyebrow">Requests</span>
          <h2 className="page-head__title">{assignedOnly ? 'My assignments' : isTechnician ? 'All tickets' : 'My tickets'}</h2>
          <p className="page-head__subtitle">
            {assignedOnly ? 'Unresolved and resolved requests assigned to you.' : isTechnician ? 'Campus requests visible to your technician role.' : 'Requests submitted from your account.'}
          </p>
        </div>
        <Link to="/tickets/new" className="cf-btn cf-btn--primary"><Plus size={16} aria-hidden="true" /><span>New ticket</span></Link>
      </div>

      {location.state?.notice && <Alert variant="success">{location.state.notice}</Alert>}

      <section className="section-card ticket-filters" aria-label="Filter tickets">
        <div className="section-card__header ticket-filters__header"><div><h3 className="section-card__title">Filters</h3><p className="section-card__description">Narrow the list by keyword or request details.</p></div>{activeFilterCount > 0 && <span className="filter-count">{activeFilterCount} active</span>}</div>
        <div className="ticket-filter-search">
          <Search size={16} aria-hidden="true" />
          <label className="visually-hidden" htmlFor="ticket-search">Search tickets</label>
          <input id="ticket-search" value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} placeholder="Search title, description, location" />
        </div>
        <div className="ticket-filter-selects">
          <label className="visually-hidden" htmlFor="filter-status">Filter by status</label>
          <Select id="filter-status" value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
            <option value="">All statuses</option><option value="OPEN">Open</option><option value="IN_PROGRESS">In progress</option><option value="RESOLVED">Resolved</option>
          </Select>
          <label className="visually-hidden" htmlFor="filter-priority">Filter by priority</label>
          <Select id="filter-priority" value={filters.priority} onChange={(event) => updateFilter('priority', event.target.value)}>
            <option value="">All priorities</option><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
          </Select>
          <label className="visually-hidden" htmlFor="filter-category">Filter by category</label>
          <Select id="filter-category" value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
            <option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </Select>
          <Button variant="ghost" size="sm" onClick={clearFilters} disabled={!activeFilterCount}><X size={14} aria-hidden="true" /><span>Clear filters</span></Button>
        </div>
        {categoryError && <Alert variant="error">Could not load categories: {categoryError} <button className="inline-button" type="button" onClick={() => setCategoryReload((value) => value + 1)}>Retry</button></Alert>}
      </section>

      <section className="section-card" aria-label={isTechnician ? 'All tickets' : 'My tickets'}>
        <div className="section-card__header"><div><h3 className="section-card__title">{assignedOnly ? 'Assigned to you' : isTechnician ? (ticketScope === 'mine' ? 'Your requests' : 'Campus requests') : 'Your requests'}</h3>{state.status === 'ready' && <p className="section-card__description">{visibleTickets.length} {visibleTickets.length === 1 ? 'ticket' : 'tickets'}{activeFilterCount ? ' matching your filters' : ''}</p>}</div><div className="section-card__header-actions">{isTechnician && <div className="ticket-scope" role="group" aria-label="Ticket visibility"><button type="button" aria-pressed={!assignedOnly && ticketScope === 'all'} onClick={() => setScope('all')}>All tickets</button><button type="button" aria-pressed={!assignedOnly && ticketScope === 'mine'} onClick={() => setScope('mine')}>My tickets</button><Link to={{ pathname: '/tickets', search: assignmentParams.toString() ? `?${assignmentParams}` : '' }} className="ticket-scope__link" aria-current={assignedOnly ? 'page' : undefined}><ClipboardList size={13} aria-hidden="true" />My assignments</Link></div>}<div className="ticket-view-toggle" role="group" aria-label="Ticket view"><button type="button" aria-pressed={viewMode === 'table'} onClick={() => setView('table')}>Table</button><button type="button" aria-pressed={viewMode === 'board'} onClick={() => setView('board')}>Board</button></div></div></div>
        {state.status === 'loading' && <LoadingState message="Loading tickets..." />}
        {state.status === 'error' && <><Alert variant="error">{state.error}</Alert><Button variant="secondary" size="sm" onClick={retry}><RefreshCw size={14} aria-hidden="true" /><span>Retry</span></Button></>}
        {state.status === 'ready' && (viewMode === 'table' ? <TicketTable tickets={visibleTickets} isTechnician={isTechnician} /> : <TicketBoard tickets={visibleTickets} />)}
      </section>
    </>
  )
}
