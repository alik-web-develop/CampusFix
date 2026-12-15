import { useEffect, useMemo, useState } from 'react'
import { Activity, ArrowRight, CheckCircle2, CircleDot, Clock3, Layers3, Plus, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'

import { fetchTicketActivity, fetchTickets } from '../api/tickets'
import { fetchStats } from '../api/stats'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LoadingState } from '../components/ui/LoadingState'
import { TicketTable } from '../components/TicketTable'
import { AmbientBackground } from '../components/AmbientBackground'
import { useAuth } from '../hooks/useAuth'
import { formatTicketDate } from '../utils/ticketPresentation'
import { hasCapability } from '../utils/roles'

const STATUS_ROWS = [
  { key: 'open', label: 'Open', color: 'open' },
  { key: 'in_progress', label: 'In progress', color: 'progress' },
  { key: 'resolved', label: 'Resolved', color: 'resolved' },
]
const EMPTY_TICKETS = []

const ACTIVITY_LABELS = {
  TICKET_CREATED: 'Ticket created',
  CONTENT_UPDATED: 'Ticket details updated',
  STATUS_CHANGED: 'Status changed',
  PRIORITY_CHANGED: 'Priority changed',
  ASSIGNED: 'Technician assigned',
  UNASSIGNED: 'Technician unassigned',
  COMMENT_ADDED: 'Comment added',
  ATTACHMENT_ADDED: 'Image attached',
  ATTACHMENT_REMOVED: 'Image removed',
}

export function DashboardPage() {
  const { user } = useAuth()
  const [reloadNonce, setReloadNonce] = useState(0)
  const [statsState, setStatsState] = useState({ status: 'loading', data: null, error: '', userId: null })
  const [ticketsState, setTicketsState] = useState({ status: 'loading', data: [], error: '', userId: null })
  const [activityState, setActivityState] = useState({ status: 'loading', items: [], error: '', userId: null })

  const userId = user?.id ?? null
  const isTechnician = hasCapability(user, 'tickets:campus')
  const tickets = ticketsState.userId === userId ? ticketsState.data : EMPTY_TICKETS
  const recentTickets = useMemo(() => tickets.slice(0, 6), [tickets])
  const assignedTickets = isTechnician ? tickets.filter((ticket) => ticket.assignee?.id === userId && ticket.status !== 'RESOLVED') : []
  const categoryRows = useMemo(() => {
    const counts = new Map()
    tickets.forEach((ticket) => counts.set(ticket.category.name, (counts.get(ticket.category.name) || 0) + 1))
    return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
  }, [tickets])
  const dashboardReturnState = { returnTo: { pathname: '/dashboard', search: '' } }

  useEffect(() => {
    function refreshDashboard() { setReloadNonce((value) => value + 1) }
    window.addEventListener('campusfix:tickets-changed', refreshDashboard)
    return () => window.removeEventListener('campusfix:tickets-changed', refreshDashboard)
  }, [])

  useEffect(() => {
    if (!userId) return undefined
    const controller = new AbortController()
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return null
      setStatsState((current) => ({ ...current, status: 'loading', userId }))
      return fetchStats(controller.signal)
    })
      .then((data) => data)
      .then((data) => { if (data) setStatsState({ status: 'ready', data, error: '', userId }) })
      .catch((error) => { if (error.name !== 'AbortError') setStatsState({ status: 'error', data: null, error: error.message, userId }) })
    return () => controller.abort()
  }, [userId, reloadNonce])

  useEffect(() => {
    if (!userId) return undefined
    const controller = new AbortController()
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return null
      setTicketsState((current) => ({ ...current, status: 'loading', userId }))
      return fetchTickets({}, controller.signal)
    })
      .then((data) => data)
      .then((data) => { if (data) setTicketsState({ status: 'ready', data, error: '', userId }) })
      .catch((error) => { if (error.name !== 'AbortError') setTicketsState({ status: 'error', data: [], error: error.message, userId }) })
    return () => controller.abort()
  }, [userId, reloadNonce])

  useEffect(() => {
    if (!recentTickets.length) {
      let active = true
      Promise.resolve().then(() => { if (active) setActivityState({ status: 'ready', items: [], error: '', userId }) })
      return () => { active = false }
    }
    const controller = new AbortController()
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return null
      setActivityState({ status: 'loading', items: [], error: '', userId })
      return Promise.allSettled(recentTickets.map((ticket) => fetchTicketActivity(ticket.id, controller.signal)))
    })
      .then((results) => {
        if (controller.signal.aborted || !results) return
        const items = results.flatMap((result, index) => result.status === 'fulfilled' ? result.value.map((event) => ({ ...event, ticketId: recentTickets[index].id })) : [])
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 7)
        setActivityState({ status: results.some((result) => result.status === 'fulfilled') ? 'ready' : 'error', items, error: 'Activity could not be loaded.', userId })
      })
    return () => controller.abort()
  }, [recentTickets, userId])

  function handleRetry() {
    setReloadNonce((value) => value + 1)
  }

  const currentStats = statsState.userId === userId
  const currentTickets = ticketsState.userId === userId
  const currentActivity = activityState.userId === userId
  const chartTotal = STATUS_ROWS.reduce((sum, row) => sum + (statsState.data?.[row.key] || 0), 0)
  const maxCategoryCount = Math.max(1, ...categoryRows.map((row) => row.count))
  const donutRadius = 48
  const donutCircumference = 2 * Math.PI * donutRadius
  const donutSegmentGap = 2.5
  let donutOffset = 0

  return (
    <>
      <div className="page-head dashboard-head">
        <AmbientBackground variant="header" />
        <div className="page-head__text"><span className="page-eyebrow">Campus operations</span><h2 className="page-head__title">Overview</h2><p className="page-head__subtitle">{isTechnician ? 'A live view of maintenance requests across campus.' : 'A live view of the requests you have reported.'}</p></div>
        <Link to="/tickets/new" className="cf-btn cf-btn--primary dashboard-head__action"><Plus size={16} aria-hidden="true" /><span>New ticket</span></Link>
      </div>

      {currentStats && statsState.status === 'error' && <section className="section-card"><Alert variant="error">{statsState.error}</Alert><Button variant="secondary" size="sm" onClick={handleRetry}><RefreshCw size={14} aria-hidden="true" /><span>Retry</span></Button></section>}
      {currentStats && statsState.status === 'ready' && statsState.data && <section className="stats-grid" aria-label="Ticket statistics">
        <article className="stat-card"><div className="stat-card__top"><span className="stat-card__label">Visible tickets</span><Layers3 size={17} className="stat-card__icon" aria-hidden="true" /></div><p className="stat-card__value">{statsState.data.total}</p><span className="stat-card__foot">{isTechnician ? 'Across campus' : 'Submitted by you'}</span></article>
          <Link to="/tickets?status=OPEN" className="stat-card stat-card--link"><div className="stat-card__top"><span className="stat-card__label">Open</span><CircleDot size={16} className="stat-card__icon stat-card__icon--open" aria-hidden="true" /></div><p className="stat-card__value">{statsState.data.open}</p><span className="stat-card__foot">Awaiting work · View tickets</span></Link>
          <Link to="/tickets?status=IN_PROGRESS" className="stat-card stat-card--link"><div className="stat-card__top"><span className="stat-card__label">In progress</span><Clock3 size={16} className="stat-card__icon stat-card__icon--progress" aria-hidden="true" /></div><p className="stat-card__value">{statsState.data.in_progress}</p><span className="stat-card__foot">Work underway · View tickets</span></Link>
          <Link to="/tickets?status=RESOLVED" className="stat-card stat-card--link"><div className="stat-card__top"><span className="stat-card__label">Resolved</span><CheckCircle2 size={16} className="stat-card__icon stat-card__icon--resolved" aria-hidden="true" /></div><p className="stat-card__value">{statsState.data.resolved}</p><span className="stat-card__foot">Completed requests · View tickets</span></Link>
      </section>}
      {(!currentStats || statsState.status === 'loading') && <div className="section-card"><LoadingState message="Loading overview…" /></div>}

      {currentStats && statsState.status === 'ready' && <section className="dashboard-analytics" aria-label="Ticket analytics">
        <article className="section-card dashboard-chart-card" aria-labelledby="status-breakdown-title">
          <div className="section-card__header"><div><h3 className="section-card__title" id="status-breakdown-title">Status breakdown</h3><p className="section-card__description">Current visible workload</p></div></div>
          <div className="status-donut-layout">
            <div className="status-donut" role="img" aria-label={`Ticket status distribution: ${STATUS_ROWS.map((row) => `${row.label} ${statsState.data[row.key]}`).join(', ')}`}>
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle className="status-donut__track" cx="60" cy="60" r={donutRadius} />
                {chartTotal > 0 && STATUS_ROWS.map((row) => {
                  const count = statsState.data[row.key] || 0
                  const length = (count / chartTotal) * donutCircumference
                  const segmentGap = Math.min(donutSegmentGap, length * 0.2)
                  const visibleLength = length - segmentGap
                  const dashOffset = donutOffset
                  donutOffset += length
                  return count > 0 ? <circle key={row.key} className={`status-donut__segment status-donut__segment--${row.color}`} cx="60" cy="60" r={donutRadius} strokeDasharray={`${visibleLength} ${donutCircumference - visibleLength}`} strokeDashoffset={-dashOffset} /> : null
                })}
              </svg>
              <div className="status-donut__center"><strong>{chartTotal}</strong><span>Total</span></div>
            </div>
            <ul className="chart-legend">{STATUS_ROWS.map((row) => {
              const count = statsState.data[row.key] || 0
              const percent = chartTotal ? ((count / chartTotal) * 100).toFixed(1) : '0.0'
              return <li key={row.key}><span className={`chart-legend__swatch chart-legend__swatch--${row.color}`} /><span>{row.label}</span><strong>{count}<small>{percent}%</small></strong></li>
            })}</ul>
          </div>
        </article>
        <article className="section-card dashboard-chart-card" aria-labelledby="category-breakdown-title">
          <div className="section-card__header"><div><h3 className="section-card__title" id="category-breakdown-title">By category</h3><p className="section-card__description">Based on visible tickets</p></div></div>
          {!currentTickets || ticketsState.status === 'loading' ? <LoadingState message="Loading categories…" /> : categoryRows.length ? <ul className="category-chart">{categoryRows.map((row) => <li key={row.name}><div className="category-chart__label"><span>{row.name}</span><strong>{row.count}</strong></div><span className="category-chart__track"><span style={{ width: `${(row.count / maxCategoryCount) * 100}%` }} /></span></li>)}</ul> : <p className="dashboard-empty">No category data yet.</p>}
        </article>
      </section>}

      <div className="dashboard-workspace">
        <section className="section-card dashboard-recent" aria-labelledby="recent-tickets-heading">
          <div className="section-card__header"><div><h3 id="recent-tickets-heading" className="section-card__title">Recent tickets</h3><p className="section-card__description">{isTechnician ? 'Latest campus requests' : 'Your latest requests'}</p></div><Link to="/tickets" className="text-link">View all <ArrowRight size={14} aria-hidden="true" /></Link></div>
          {(!currentTickets || ticketsState.status === 'loading') && <LoadingState message="Loading recent tickets…" />}
          {currentTickets && ticketsState.status === 'error' && <><Alert variant="error">{ticketsState.error}</Alert><Button variant="secondary" size="sm" onClick={handleRetry}>Retry</Button></>}
          {currentTickets && ticketsState.status === 'ready' && <TicketTable tickets={recentTickets} isTechnician={isTechnician} emptyMessage="No tickets yet. Create a request to get started." />}
        </section>
        <div className="dashboard-rail">
          {isTechnician && <section className="section-card dashboard-assigned" aria-labelledby="assigned-tickets-heading"><div className="section-card__header"><div><h3 className="section-card__title" id="assigned-tickets-heading">Assigned to you</h3><p className="section-card__description">Unresolved tickets in your queue</p></div><Link to="/tickets?assigned=me" className="text-link">Open queue <ArrowRight size={14} aria-hidden="true" /></Link></div>{currentTickets && ticketsState.status === 'ready' ? assignedTickets.length ? <ul className="dashboard-compact-list">{assignedTickets.slice(0, 4).map((ticket) => <li key={ticket.id}><Link to={`/tickets/${ticket.id}`} state={dashboardReturnState}><span>{ticket.title}</span><small>#{ticket.id} · {ticket.status === 'OPEN' ? 'Open' : 'In progress'}</small></Link></li>)}</ul> : <p className="dashboard-empty">Nothing assigned to you right now.</p> : <LoadingState message="Loading assignments…" />}</section>}
          <section className="section-card dashboard-activity" aria-labelledby="recent-activity-heading"><div className="section-card__header"><div><h3 className="section-card__title" id="recent-activity-heading">Recent activity</h3><p className="section-card__description">Latest updates on recent tickets</p></div><Activity size={16} className="stat-card__icon" aria-hidden="true" /></div>{!currentActivity || activityState.status === 'loading' ? <LoadingState message="Loading activity…" /> : activityState.status === 'error' ? <><Alert variant="error">{activityState.error}</Alert><Button variant="secondary" size="sm" onClick={handleRetry}>Retry</Button></> : activityState.items.length ? <ul className="dashboard-activity-list">{activityState.items.map((event) => <li key={`${event.ticketId}-${event.id}`}><span className="dashboard-activity-list__marker" /><div><Link to={`/tickets/${event.ticketId}`} state={dashboardReturnState}>{ACTIVITY_LABELS[event.event_type] || 'Ticket updated'} · #{event.ticketId}</Link><small>{event.actor?.username || 'System'} · {formatTicketDate(event.created_at, true)}</small></div></li>)}</ul> : <p className="dashboard-empty">Activity will appear as tickets change.</p>}</section>
        </div>
      </div>
    </>
  )
}
