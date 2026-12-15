import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Pencil, RefreshCw, Trash2, Wrench } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { deleteTicket, fetchTicket, notifyTicketsChanged, updateTicketStatus } from '../api/tickets'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { formatTicketDate, priorityVariant, statusLabel, statusVariant } from '../utils/ticketPresentation'
import { LoadingState } from '../components/ui/LoadingState'
import { StatusDot } from '../components/ui/StatusDot'
import { Select } from '../components/ui/Select'
import { useAuth } from '../hooks/useAuth'
import { hasCapability } from '../utils/roles'
import { AttachmentGallery } from '../components/attachments/AttachmentGallery'
import { TicketActivityTimeline, TicketAssignment, TicketComments } from '../components/TicketCollaboration'

export function TicketDetailsPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [ticket, setTicket] = useState(null)
  const [requestState, setRequestState] = useState({ status: 'loading', error: '', code: 0 })
  const [actionError, setActionError] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchTicket(id, controller.signal)
      .then((data) => {
        setTicket(data)
        setRequestState({ status: 'ready', error: '', code: 0, ticketId: id })
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setRequestState({ status: 'error', error: error.message, code: error.status, ticketId: id })
      })
    return () => controller.abort()
  }, [id, reload])

  async function updateStatus(changes) {
    if (isUpdating) return
    setIsUpdating(true)
    setActionError('')
    try {
      const updated = await updateTicketStatus(id, changes)
      setTicket(updated)
      notifyTicketsChanged()
    } catch (error) {
      setActionError(error.message || 'Unable to update this ticket.')
      if (error.status === 404) setRequestState({ status: 'error', error: 'Ticket not found or no longer visible.', code: 404, ticketId: id })
    } finally {
      setIsUpdating(false)
    }
  }

  async function handleDelete() {
    if (isDeleting || !window.confirm('Delete this open ticket? This action cannot be undone.')) return
    setIsDeleting(true)
    setActionError('')
    try {
      await deleteTicket(id)
      notifyTicketsChanged()
      navigate('/tickets', { replace: true, state: { notice: 'Ticket deleted.' } })
    } catch (error) {
      setActionError(error.message || 'Unable to delete this ticket.')
    } finally {
      setIsDeleting(false)
    }
  }

  function retryTicket() {
    setRequestState((current) => ({ ...current, status: 'loading', error: '' }))
    setReload((value) => value + 1)
  }

  if (requestState.ticketId !== id || requestState.status === 'loading') return <div className="cf-card"><LoadingState message="Loading ticket..." /></div>
  if (requestState.status === 'error') return <section className="section-card"><Alert variant="error">{requestState.code === 404 ? 'Ticket not found or you do not have access to it.' : requestState.error}</Alert><div className="ticket-form__actions"><Button variant="secondary" size="sm" onClick={retryTicket}><RefreshCw size={14} aria-hidden="true" /><span>Retry</span></Button><Link to="/tickets" className="cf-btn cf-btn--ghost cf-btn--sm">Back to tickets</Link></div></section>
  if (!ticket) return null

  const isTechnician = hasCapability(user, 'tickets:process')
  const isOwner = ticket.author.id === user?.id
  const canEdit = isOwner && ticket.status === 'OPEN'
  const nextStatus = ticket.status === 'OPEN' ? 'IN_PROGRESS' : ticket.status === 'IN_PROGRESS' ? 'RESOLVED' : null
  const returnTo = location.state?.returnTo

  return (
    <>
      <div className="page-head"><div className="page-head__text"><span className="page-eyebrow">Ticket workspace · #{ticket.id}</span><h2 className="page-head__title">{ticket.title}</h2><p className="page-head__subtitle">{ticket.location} · opened {formatTicketDate(ticket.created_at)}</p></div>{returnTo ? <Button variant="secondary" onClick={() => navigate(-1)}><ArrowLeft size={15} aria-hidden="true" /><span>Back to list</span></Button> : <Link to="/tickets" className="cf-btn cf-btn--secondary"><ArrowLeft size={15} aria-hidden="true" /><span>Back to tickets</span></Link>}</div>
      {location.state?.notice && <Alert variant="success">{location.state.notice}</Alert>}
      {actionError && <Alert variant="error">{actionError}</Alert>}
      <section className="ticket-workspace" aria-label="Ticket workspace">
        <div className="ticket-workspace__main">
          <article className="section-card ticket-detail-main"><div className="section-card__header"><div><h3 className="section-card__title">Issue description</h3><p className="section-card__description">Reported by {ticket.author.username}{isOwner ? ' · you' : ''}</p></div></div><p className="ticket-detail-description">{ticket.description}</p></article>
          <AttachmentGallery key={ticket.id} ticket={ticket} />
          <TicketComments key={ticket.id} ticket={ticket} canComment={ticket.status !== 'RESOLVED' && (isTechnician || isOwner)} />
          <TicketActivityTimeline key={ticket.id} ticketId={ticket.id} />
        </div>
        <aside className="ticket-workspace__side">
          <section className="section-card ticket-detail-summary"><div className="section-card__header"><div><h3 className="section-card__title">Ticket details</h3><span className="ticket-id-label">Ticket #{ticket.id}</span></div><StatusDot variant={statusVariant(ticket.status)}>{statusLabel(ticket.status)}</StatusDot></div><dl className="ticket-meta-grid"><div><dt>Priority</dt><dd><StatusDot variant={priorityVariant(ticket.priority)}>{ticket.priority}</StatusDot></dd></div><div><dt>Category</dt><dd>{ticket.category.name}</dd></div><div><dt>Location</dt><dd>{ticket.location}</dd></div><div><dt>Reporter</dt><dd>{ticket.author.username}{isOwner ? ' (you)' : ''}</dd></div><div><dt>Assignee</dt><dd>{ticket.assignee?.username || 'Unassigned'}</dd></div><div><dt>Created</dt><dd>{formatTicketDate(ticket.created_at, true)}</dd></div><div><dt>Updated</dt><dd>{formatTicketDate(ticket.updated_at, true)}</dd></div>{ticket.status === 'RESOLVED' && <div><dt>Resolved</dt><dd>{ticket.resolved_at ? formatTicketDate(ticket.resolved_at, true) : 'Time not recorded'}</dd></div>}</dl></section>
          <section className="section-card ticket-detail-actions"><h3 className="section-card__title">Actions</h3>
          {canEdit ? <><Link to={`/tickets/${ticket.id}/edit`} className="cf-btn cf-btn--secondary"><Pencil size={15} aria-hidden="true" /><span>Edit ticket</span></Link><Button variant="danger" loading={isDeleting} onClick={handleDelete}><Trash2 size={15} aria-hidden="true" /><span>Delete ticket</span></Button></> : isOwner && ticket.status !== 'OPEN' ? <p className="ticket-action-note">Your ticket can no longer be edited because work has started.</p> : null}
          {isTechnician && ticket.status !== 'RESOLVED' && <div className="ticket-tech-controls"><label className="cf-field__label" htmlFor="ticket-priority">Priority</label><Select id="ticket-priority" className="ticket-select" value={ticket.priority} onChange={(event) => updateStatus({ priority: event.target.value })} disabled={isUpdating}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></Select>{nextStatus && <Button variant="primary" loading={isUpdating} onClick={() => updateStatus({ status: nextStatus })}>{nextStatus === 'IN_PROGRESS' ? <Wrench size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}<span>{nextStatus === 'IN_PROGRESS' ? 'Start work' : 'Mark resolved'}</span></Button>}</div>}
          {ticket.status === 'RESOLVED' && <p className="ticket-action-note">This ticket is resolved and read-only.</p>}
          {isTechnician && ticket.status !== 'RESOLVED' && <p className="ticket-action-note">Status follows OPEN → IN_PROGRESS → RESOLVED. Priority can change while unresolved.</p>}
          {isTechnician && ticket.status !== 'RESOLVED' && <TicketAssignment ticket={ticket} onTicketChange={setTicket} />}
          </section>
        </aside>
      </section>
    </>
  )
}
