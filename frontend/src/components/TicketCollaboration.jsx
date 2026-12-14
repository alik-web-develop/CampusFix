import { useEffect, useRef, useState } from 'react'
import { Activity, ClipboardList, MessageSquare, Paperclip, Pencil, RefreshCw, UserRound, UserRoundCheck, Wrench } from 'lucide-react'

import { addTicketComment, fetchTechnicians, fetchTicketActivity, fetchTicketComments, notifyTicketsChanged, updateTicketAssignment } from '../api/tickets'
import { Alert } from './ui/Alert'
import { Button } from './ui/Button'
import { LoadingState } from './ui/LoadingState'
import { Select } from './ui/Select'
import { formatTicketDate } from '../utils/ticketPresentation'

export function TicketAssignment({ ticket, onTicketChange }) {
  const [technicians, setTechnicians] = useState([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [reload, setReload] = useState(0)
  const lock = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    fetchTechnicians(controller.signal)
      .then(setTechnicians)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') setError(requestError.message)
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reload])

  async function changeAssignment(event) {
    const value = event.target.value
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setFeedback('')
    try {
      const updated = await updateTicketAssignment(ticket.id, value ? Number(value) : null)
      onTicketChange(updated)
      setFeedback('Assignment updated.')
      notifyTicketsChanged()
    } catch (requestError) {
      setError(requestError.message || 'Could not update the assignment. Refresh the ticket and try again.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <div className="ticket-collab-block">
      <label className="cf-field__label" htmlFor="ticket-assignee">Assigned technician</label>
      {loading ? <LoadingState message="Loading technicians..." /> : (
        <Select id="ticket-assignee" className="ticket-select" value={ticket.assignee?.id ?? ''} onChange={changeAssignment} disabled={busy}>
          <option value="">Unassigned</option>
          {technicians.map((technician) => <option key={technician.id} value={technician.id}>{technician.username}</option>)}
        </Select>
      )}
      {busy && <span className="ticket-collab-status" role="status">Saving assignment...</span>}
      {feedback && <span className="ticket-collab-status" role="status">{feedback}</span>}
      {error && <Alert variant="error">{error} <button type="button" className="inline-button" onClick={() => { setError(''); setLoading(true); setReload((value) => value + 1) }}>Retry</button></Alert>}
    </div>
  )
}

export function TicketComments({ ticket, canComment }) {
  const [comments, setComments] = useState([])
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => controller.signal.aborted ? null : fetchTicketComments(ticket.id, controller.signal))
      .then((items) => items)
      .then((items) => { if (items) { setComments(items); setState('ready'); setError('') } })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') { setError(requestError.message); setState('error') }
      })
    return () => controller.abort()
  }, [ticket.id, reload])

  async function submit(event) {
    event.preventDefault()
    if (submitLock.current || !body.trim()) return
    submitLock.current = true
    setSubmitting(true)
    setError('')
    try {
      const created = await addTicketComment(ticket.id, body.trim())
      setComments((current) => [...current, created])
      setState('ready')
      setError('')
      setBody('')
      notifyTicketsChanged()
    } catch (requestError) {
      setError(requestError.message || 'Comment was not sent. Check your connection and retry.')
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  return (
    <section className="section-card ticket-collab-card" aria-labelledby="ticket-comments-title">
      <div className="section-card__header"><h3 className="section-card__title" id="ticket-comments-title"><MessageSquare size={17} aria-hidden="true" /> Conversation</h3></div>
      {state === 'loading' && <LoadingState message="Loading conversation..." />}
      {state === 'error' && <><Alert variant="error">{error}</Alert><Button variant="secondary" size="sm" onClick={() => setReload((value) => value + 1)}><RefreshCw size={14} aria-hidden="true" /><span>Retry</span></Button></>}
      {state === 'ready' && (comments.length ? <ol className="ticket-comments">{comments.map((comment) => <li className="ticket-comment" key={comment.id}><div className="ticket-comment__head"><strong>{comment.author.username}</strong><time dateTime={comment.created_at}>{formatTicketDate(comment.created_at, true)}</time></div><p>{comment.body}</p></li>)}</ol> : <p className="ticket-collab-empty">No comments yet.</p>)}
      {canComment && <form className="ticket-comment-form" onSubmit={submit}><label className="cf-field__label" htmlFor="ticket-comment">Add a comment</label><textarea id="ticket-comment" value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} rows={3} required disabled={submitting} placeholder="Share an update or ask a question..."/><div className="ticket-comment-form__footer"><span>{body.trim().length}/2000</span><Button type="submit" variant="primary" size="sm" loading={submitting} disabled={!body.trim()}>Send comment</Button></div>{error && state !== 'error' && <Alert variant="error">{error}</Alert>}</form>}
      {!canComment && <p className="ticket-collab-empty">Comments are read-only for resolved tickets.</p>}
    </section>
  )
}

const EVENT_VIEW = {
  TICKET_CREATED: { icon: ClipboardList, label: () => 'Ticket created' },
  CONTENT_UPDATED: { icon: Pencil, label: (details) => `Ticket details updated${details.changed_fields?.length ? `: ${details.changed_fields.join(', ')}` : ''}` },
  STATUS_CHANGED: { icon: Wrench, label: (details) => `Status changed from ${details.before} to ${details.after}` },
  PRIORITY_CHANGED: { icon: Activity, label: (details) => `Priority changed from ${details.before} to ${details.after}` },
  ASSIGNED: { icon: UserRoundCheck, label: (details) => `Assigned to ${details.after?.username || 'a technician'}` },
  UNASSIGNED: { icon: UserRound, label: (details) => `Unassigned${details.before?.username ? ` from ${details.before.username}` : ''}` },
  COMMENT_ADDED: { icon: MessageSquare, label: () => 'Comment added' },
  ATTACHMENT_ADDED: { icon: Paperclip, label: () => 'Image attached' },
  ATTACHMENT_REMOVED: { icon: Paperclip, label: () => 'Image removed' },
}

export function TicketActivityTimeline({ ticketId }) {
  const [events, setEvents] = useState([])
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => controller.signal.aborted ? null : fetchTicketActivity(ticketId, controller.signal))
      .then((items) => items)
      .then((items) => { if (items) { setEvents(items); setState('ready'); setError('') } })
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') { setError(requestError.message); setState('error') }
      })
    const refresh = () => setReload((value) => value + 1)
    window.addEventListener('campusfix:tickets-changed', refresh)
    return () => {
      controller.abort()
      window.removeEventListener('campusfix:tickets-changed', refresh)
    }
  }, [ticketId, reload])

  return (
    <section className="section-card ticket-collab-card" aria-labelledby="ticket-activity-title">
      <div className="section-card__header"><h3 className="section-card__title" id="ticket-activity-title"><Activity size={17} aria-hidden="true" /> Activity</h3></div>
      {state === 'loading' && <LoadingState message="Loading activity..." />}
      {state === 'error' && <><Alert variant="error">{error}</Alert><Button variant="secondary" size="sm" onClick={() => setReload((value) => value + 1)}><RefreshCw size={14} aria-hidden="true" /><span>Retry</span></Button></>}
      {state === 'ready' && (events.length ? <ol className="ticket-activity">{events.map((event) => {
        const view = EVENT_VIEW[event.event_type] || { icon: Activity, label: () => 'Ticket updated' }
        const Icon = view.icon
        return <li className="ticket-activity__item" key={event.id}><span className="ticket-activity__icon"><Icon size={15} aria-hidden="true" /></span><div><p>{view.label(event.details || {})}</p><span>{event.actor?.username || 'System'} · <time dateTime={event.created_at}>{formatTicketDate(event.created_at, true)}</time></span></div></li>
      })}</ol> : <p className="ticket-collab-empty">No tracked activity yet.</p>)}
    </section>
  )
}
