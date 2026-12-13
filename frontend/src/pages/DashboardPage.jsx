import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  CircleDot,
  Clock,
  Layers,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { fetchStats } from '../api/stats'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LoadingState } from '../components/ui/LoadingState'
import { useAuth } from '../hooks/useAuth'

export function DashboardPage() {
  const { user } = useAuth()
  const [reloadNonce, setReloadNonce] = useState(0)
  const [statsState, setStatsState] = useState({
    status: 'loading',
    data: null,
    error: '',
    userId: null,
  })

  const userId = user?.id ?? null
  const isTechnician = user?.role === 'technician'

  useEffect(() => {
    if (!userId) {
      return undefined
    }

    const controller = new AbortController()

    async function loadStats() {
      try {
        const data = await fetchStats(controller.signal)
        setStatsState({
          status: 'ready',
          data,
          error: '',
          userId,
        })
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }
        setStatsState({
          status: 'error',
          data: null,
          error: error.message || 'Unable to load ticket statistics.',
          userId,
        })
      }
    }

    loadStats()
    return () => controller.abort()
  }, [userId, reloadNonce])

  function handleRetry() {
    setStatsState({
      status: 'loading',
      data: null,
      error: '',
      userId,
    })
    setReloadNonce((prev) => prev + 1)
  }

  const isCurrentUserData = statsState.userId === userId
  const effectiveStatus = isCurrentUserData ? statsState.status : 'loading'
  const stats = isCurrentUserData ? statsState.data : null

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h2 className="page-head__title">Dashboard</h2>
          <p className="page-head__subtitle">
            {isTechnician
              ? 'Global scope across all campus maintenance tickets.'
              : 'Personal scope showing tickets you have submitted.'}
          </p>
        </div>

        <Link to="/tickets/new" className="cf-btn cf-btn--primary">
          <Plus size={16} aria-hidden="true" />
          <span>New ticket</span>
        </Link>
      </div>

      {effectiveStatus === 'loading' && (
        <div className="cf-card">
          <LoadingState message="Loading statistics..." />
        </div>
      )}

      {effectiveStatus === 'error' && (
        <section className="section-card" aria-label="Statistics error">
          <Alert variant="error">{statsState.error}</Alert>
          <div>
            <Button variant="secondary" size="sm" onClick={handleRetry}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        </section>
      )}

      {effectiveStatus === 'ready' && stats && (
        <section className="stats-grid" aria-label="Ticket statistics">
          <article className="stat-card">
            <div className="stat-card__top">
              <span className="stat-card__label">Total tickets</span>
              <Layers size={16} className="stat-card__icon" aria-hidden="true" />
            </div>
            <p className="stat-card__value">{stats.total}</p>
          </article>

          <article className="stat-card">
            <div className="stat-card__top">
              <span className="stat-card__label">Open</span>
              <CircleDot
                size={16}
                className="stat-card__icon stat-card__icon--open"
                aria-hidden="true"
              />
            </div>
            <p className="stat-card__value">{stats.open}</p>
          </article>

          <article className="stat-card">
            <div className="stat-card__top">
              <span className="stat-card__label">In progress</span>
              <Clock
                size={16}
                className="stat-card__icon stat-card__icon--progress"
                aria-hidden="true"
              />
            </div>
            <p className="stat-card__value">{stats.in_progress}</p>
          </article>

          <article className="stat-card">
            <div className="stat-card__top">
              <span className="stat-card__label">Resolved</span>
              <CheckCircle2
                size={16}
                className="stat-card__icon stat-card__icon--resolved"
                aria-hidden="true"
              />
            </div>
            <p className="stat-card__value">{stats.resolved}</p>
          </article>
        </section>
      )}

      <section className="section-card" aria-labelledby="recent-tickets-heading">
        <div className="section-card__header">
          <h3 id="recent-tickets-heading" className="section-card__title">
            Recent tickets
          </h3>
          <span className="section-card__meta">
            {isTechnician ? 'All campus requests' : 'Your submitted requests'}
          </span>
        </div>

        <div className="placeholder-box">
          <p className="placeholder-box__title">Ticket list coming in Phase 5</p>
          <p className="placeholder-box__desc">
            The live ticket table, search, filters, and detail actions will be connected
            here in Phase 5. Authentication and real statistics from{' '}
            <code>/api/stats/</code> are active.
          </p>
          <Link to="/tickets" className="cf-btn cf-btn--secondary cf-btn--sm">
            Go to tickets view
          </Link>
        </div>
      </section>
    </>
  )
}
