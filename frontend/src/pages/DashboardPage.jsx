import { useEffect, useState } from 'react'
import { CheckCircle2, CircleDot, Clock, Layers, Plus, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'

import { fetchTickets } from '../api/tickets'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LoadingState } from '../components/ui/LoadingState'
import { TicketTable } from '../components/TicketTable'
import { useAuth } from '../hooks/useAuth'
import { fetchStats as getStats } from '../api/stats'

export function DashboardPage() {
  const { user } = useAuth()
  const [reloadNonce, setReloadNonce] = useState(0)
  const [statsState, setStatsState] = useState({ status: 'loading', data: null, error: '', userId: null })
  const [ticketsState, setTicketsState] = useState({ status: 'loading', data: [], error: '', userId: null })

  const userId = user?.id ?? null
  const isTechnician = user?.role === 'technician'

  useEffect(() => {
    function refreshDashboard() {
      setReloadNonce((value) => value + 1)
    }
    window.addEventListener('campusfix:tickets-changed', refreshDashboard)
    return () => window.removeEventListener('campusfix:tickets-changed', refreshDashboard)
  }, [])

  useEffect(() => {
    if (!userId) return undefined
    const controller = new AbortController()
    getStats(controller.signal)
      .then((data) => setStatsState({ status: 'ready', data, error: '', userId }))
      .catch((error) => {
        if (error.name !== 'AbortError') setStatsState({ status: 'error', data: null, error: error.message, userId })
      })
    return () => controller.abort()
  }, [userId, reloadNonce])

  useEffect(() => {
    if (!userId) return undefined
    const controller = new AbortController()
    fetchTickets({}, controller.signal)
      .then((data) => setTicketsState({ status: 'ready', data: data.slice(0, 5), error: '', userId }))
      .catch((error) => {
        if (error.name !== 'AbortError') setTicketsState({ status: 'error', data: [], error: error.message, userId })
      })
    return () => controller.abort()
  }, [userId, reloadNonce])

  function handleRetry() {
    setStatsState((current) => ({ ...current, status: 'loading', error: '' }))
    setTicketsState((current) => ({ ...current, status: 'loading', error: '' }))
    setReloadNonce((value) => value + 1)
  }

  const currentStats = statsState.userId === userId
  const currentTickets = ticketsState.userId === userId

  return (
    <>
      <div className="page-head">
        <div className="page-head__text"><h2 className="page-head__title">Dashboard</h2><p className="page-head__subtitle">{isTechnician ? 'Global scope across all campus maintenance tickets.' : 'Personal scope showing tickets you have submitted.'}</p></div>
        <Link to="/tickets/new" className="cf-btn cf-btn--primary"><Plus size={16} aria-hidden="true" /><span>New ticket</span></Link>
      </div>

      {!currentStats || statsState.status === 'loading' ? <div className="cf-card"><LoadingState message="Loading statistics..." /></div> : null}
      {currentStats && statsState.status === 'error' && <section className="section-card" aria-label="Statistics error"><Alert variant="error">{statsState.error}</Alert><Button variant="secondary" size="sm" onClick={handleRetry}><RefreshCw size={14} aria-hidden="true" /><span>Retry</span></Button></section>}
      {currentStats && statsState.status === 'ready' && statsState.data && <section className="stats-grid" aria-label="Ticket statistics">
        <article className="stat-card"><div className="stat-card__top"><span className="stat-card__label">Total tickets</span><Layers size={16} className="stat-card__icon" aria-hidden="true" /></div><p className="stat-card__value">{statsState.data.total}</p></article>
        <article className="stat-card"><div className="stat-card__top"><span className="stat-card__label">Open</span><CircleDot size={16} className="stat-card__icon stat-card__icon--open" aria-hidden="true" /></div><p className="stat-card__value">{statsState.data.open}</p></article>
        <article className="stat-card"><div className="stat-card__top"><span className="stat-card__label">In progress</span><Clock size={16} className="stat-card__icon stat-card__icon--progress" aria-hidden="true" /></div><p className="stat-card__value">{statsState.data.in_progress}</p></article>
        <article className="stat-card"><div className="stat-card__top"><span className="stat-card__label">Resolved</span><CheckCircle2 size={16} className="stat-card__icon stat-card__icon--resolved" aria-hidden="true" /></div><p className="stat-card__value">{statsState.data.resolved}</p></article>
      </section>}

      <section className="section-card" aria-labelledby="recent-tickets-heading">
        <div className="section-card__header"><h3 id="recent-tickets-heading" className="section-card__title">Recent tickets</h3><span className="section-card__meta">{isTechnician ? 'All campus requests' : 'Your submitted requests'}</span></div>
        {!currentTickets || ticketsState.status === 'loading' ? <LoadingState message="Loading recent tickets..." /> : null}
        {currentTickets && ticketsState.status === 'error' && <><Alert variant="error">{ticketsState.error}</Alert><Button variant="secondary" size="sm" onClick={handleRetry}><RefreshCw size={14} aria-hidden="true" /><span>Retry</span></Button></>}
        {currentTickets && ticketsState.status === 'ready' && <TicketTable tickets={ticketsState.data} isTechnician={isTechnician} emptyMessage="No tickets have been submitted yet." />}
        <div className="dashboard-list-footer"><Link to="/tickets" className="cf-btn cf-btn--secondary cf-btn--sm">View all tickets</Link></div>
      </section>
    </>
  )
}
