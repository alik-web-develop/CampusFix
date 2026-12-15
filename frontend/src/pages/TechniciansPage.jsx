import { useEffect, useMemo, useRef, useState } from 'react'
import { ClipboardList, Search } from 'lucide-react'
import { Link } from 'react-router-dom'

import { fetchTechnicians, setTechnicianAvailability } from '../api/publications'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { LoadingState } from '../components/ui/LoadingState'

function getInitials(username) {
  const parts = username.trim().split(/[\s._-]+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : parts[0].slice(0, 2)).toUpperCase()
}

export function TechniciansPage() {
  const [items, setItems] = useState([])
  const [search, setSearch] = useState('')
  const [availability, setAvailability] = useState('all')
  const [pendingIds, setPendingIds] = useState({})
  const pendingIdsRef = useRef(new Set())
  const [state, setState] = useState({ status: 'loading', error: '' })

  useEffect(() => {
    const controller = new AbortController()
    fetchTechnicians(controller.signal)
      .then((data) => {
        setItems(data)
        setState({ status: 'ready', error: '' })
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ status: 'error', error: error.message })
      })
    return () => controller.abort()
  }, [])

  const filtered = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    return items.filter((item) => (
      item.username.toLowerCase().includes(normalizedSearch)
      && (availability === 'all'
        || availability === 'available' && item.is_available
        || availability === 'unavailable' && !item.is_available)
    ))
  }, [items, search, availability])

  const workload = useMemo(() => ({
    technicians: items.length,
    available: items.filter((item) => item.is_available).length,
    activeAssignments: items.reduce((total, item) => total + item.open_count + item.in_progress_count, 0),
  }), [items])

  async function toggle(item) {
    if (pendingIdsRef.current.has(item.id)) return
    pendingIdsRef.current.add(item.id)
    setPendingIds((current) => ({ ...current, [item.id]: true }))
    try {
      const result = await setTechnicianAvailability(item.id, !item.is_available)
      setItems((current) => current.map((entry) => (
        entry.id === result.id ? { ...entry, is_available: result.is_available } : entry
      )))
      setState((current) => ({ ...current, error: '' }))
    } catch (error) {
      setState((current) => ({ ...current, error: error.message }))
    } finally {
      pendingIdsRef.current.delete(item.id)
      setPendingIds((current) => {
        const next = { ...current }
        delete next[item.id]
        return next
      })
    }
  }

  return (
    <div className="technicians-page">
      <div className="page-head">
        <div className="page-head__text">
          <span className="page-eyebrow">Management</span>
          <h2 className="page-head__title">Technicians</h2>
          <p className="page-head__subtitle">Review workloads and manage who can receive new assignments.</p>
        </div>
      </div>

      {state.error && <Alert variant="error">{state.error}</Alert>}

      {state.status === 'ready' && (
        <section className="technicians-workload" aria-label="Technician workload overview">
          <article className="technicians-metric">
            <span>Total technicians</span>
            <strong>{workload.technicians}</strong>
          </article>
          <article className="technicians-metric">
            <span>Available technicians</span>
            <strong>{workload.available}</strong>
          </article>
          <article className="technicians-metric">
            <span>Active assignments</span>
            <strong>{workload.activeAssignments}</strong>
            <small>Open and in progress</small>
          </article>
        </section>
      )}

      <section className="technicians-directory" aria-labelledby="technician-directory-title">
        <div className="technicians-directory__heading">
          <div>
            <h3 id="technician-directory-title">Technician directory</h3>
            <p>
              {state.status === 'loading' ? 'Loading technician records…' : state.status === 'error'
                ? 'Technician count unavailable'
                : `${filtered.length} matching ${filtered.length === 1 ? 'technician' : 'technicians'}`}
            </p>
          </div>
        </div>

        <div className="technicians-toolbar management-filters">
          <label className="ticket-filter-search technician-search">
            <Search size={16} aria-hidden="true" />
            <span className="visually-hidden">Search technicians</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search technicians" />
          </label>
          <select aria-label="Filter technicians by availability" value={availability} onChange={(event) => setAvailability(event.target.value)}>
            <option value="all">All availability</option>
            <option value="available">Available</option>
            <option value="unavailable">Unavailable</option>
          </select>
        </div>

        {state.status === 'loading' ? <LoadingState message="Loading technicians…" /> : state.status === 'error' ? (
          <p className="technicians-empty" role="status">Technician directory could not be loaded.</p>
        ) : filtered.length ? (
          <div className="technicians-table-wrap">
            <table className="technicians-table">
              <thead>
                <tr>
                  <th scope="col">Technician</th>
                  <th scope="col">Availability</th>
                  <th scope="col" className="technicians-table__number">Open</th>
                  <th scope="col" className="technicians-table__number">In progress</th>
                  <th scope="col" className="technicians-table__number">Resolved</th>
                  <th scope="col" className="technicians-table__number">Total assignments</th>
                  <th scope="col" className="technicians-table__actions-heading">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => {
                  const nextAvailability = item.is_available ? 'unavailable' : 'available'
                  return (
                    <tr key={item.id}>
                      <td data-label="Technician">
                        <div className="technician-identity">
                          <span className="technician-avatar" aria-hidden="true">{getInitials(item.username)}</span>
                          <strong title={item.username}>{item.username}</strong>
                        </div>
                      </td>
                      <td data-label="Availability">
                        <span className={`technician-availability ${item.is_available ? 'is-available' : ''}`}>
                          <span className="technician-availability__dot" aria-hidden="true" />
                          {item.is_available ? 'Available' : 'Unavailable'}
                        </span>
                      </td>
                      <td data-label="Open" className="technicians-table__number">{item.open_count}</td>
                      <td data-label="In progress" className="technicians-table__number">{item.in_progress_count}</td>
                      <td data-label="Resolved" className="technicians-table__number">{item.resolved_count}</td>
                      <td data-label="Total assignments" className="technicians-table__number">{item.total_count}</td>
                      <td data-label="Actions" className="technicians-table__actions">
                        <Link className="technician-assigned-button" to={`/tickets?assignee=${item.id}`} aria-label={`View assigned tickets for ${item.username}`} title={`View assigned tickets for ${item.username}`}>
                          <ClipboardList size={16} aria-hidden="true" />
                        </Link>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={Boolean(pendingIds[item.id])}
                          loading={Boolean(pendingIds[item.id])}
                          aria-label={`Set ${nextAvailability} for ${item.username}`}
                          title={`Set ${nextAvailability} for ${item.username}`}
                          onClick={() => toggle(item)}
                        >
                          {item.is_available ? 'Set unavailable' : 'Set available'}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="technicians-empty">
            {items.length ? 'No technicians match this search and availability filter.' : 'No active technicians are available to manage.'}
          </p>
        )}
      </section>
    </div>
  )
}
