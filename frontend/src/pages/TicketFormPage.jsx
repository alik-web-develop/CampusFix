import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Save } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { createTicket, fetchCategories, fetchTicket, notifyTicketsChanged, updateTicket } from '../api/tickets'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { FormField } from '../components/ui/FormField'
import { LoadingState } from '../components/ui/LoadingState'
import { useAuth } from '../hooks/useAuth'

const EMPTY_FORM = { title: '', description: '', location: '', category_id: '' }

export function TicketFormPage() {
  const { id } = useParams()
  const isEditing = Boolean(id)
  const { user } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY_FORM)
  const [categories, setCategories] = useState([])
  const [categoriesState, setCategoriesState] = useState({ status: 'loading', error: '' })
  const [ticketState, setTicketState] = useState({ status: isEditing ? 'loading' : 'ready', ticket: null, error: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [categoryReload, setCategoryReload] = useState(0)
  const [ticketReload, setTicketReload] = useState(0)
  const submitLock = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return null
      setCategoriesState({ status: 'loading', error: '' })
      return fetchCategories(controller.signal)
    }).then((items) => {
      if (!items) return
      setCategories(items)
      setCategoriesState({ status: 'ready', error: '' })
    }).catch((error) => {
        if (error.name !== 'AbortError') setCategoriesState({ status: 'error', error: error.message })
      })
    return () => controller.abort()
  }, [categoryReload])

  useEffect(() => {
    if (!isEditing) return undefined
    const controller = new AbortController()
    fetchTicket(id, controller.signal)
      .then((ticket) => {
        setTicketState({ status: 'ready', ticket, error: '', ticketId: id })
        setForm({ title: ticket.title, description: ticket.description, location: ticket.location, category_id: String(ticket.category.id) })
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setTicketState({ status: 'error', ticket: null, error: error.message, code: error.status, ticketId: id })
      })
    return () => controller.abort()
  }, [id, isEditing, ticketReload])

  const ticket = ticketState.ticket
  const ticketIsCurrent = ticketState.ticketId === id
  const canEdit = !isEditing || Boolean(ticket && ticket.author.id === user?.id && ticket.status === 'OPEN')

  function updateField(name, value) {
    setForm((current) => ({ ...current, [name]: value }))
    setSubmitError('')
    if (fieldErrors[name]) setFieldErrors((current) => ({ ...current, [name]: '' }))
  }

  function retryTicket() {
    setTicketState((current) => ({ ...current, status: 'loading', error: '' }))
    setTicketReload((value) => value + 1)
  }

  function validate() {
    const errors = {}
    if (!form.title.trim()) errors.title = 'Title is required.'
    else if (form.title.trim().length > 120) errors.title = 'Title must be 120 characters or fewer.'
    if (!form.description.trim()) errors.description = 'Description is required.'
    else if (form.description.trim().length > 2000) errors.description = 'Description must be 2,000 characters or fewer.'
    if (!form.location.trim()) errors.location = 'Location is required.'
    else if (form.location.trim().length > 120) errors.location = 'Location must be 120 characters or fewer.'
    if (!form.category_id) errors.category_id = 'Choose a category.'
    return errors
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting || submitLock.current) return
    setSubmitError('')
    const errors = validate()
    if (Object.keys(errors).length) {
      setFieldErrors(errors)
      return
    }
    submitLock.current = true
    setFieldErrors({})
    setIsSubmitting(true)
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      location: form.location.trim(),
      category_id: Number(form.category_id),
    }
    try {
      const saved = isEditing ? await updateTicket(id, payload) : await createTicket(payload)
      notifyTicketsChanged()
      navigate(`/tickets/${saved.id}`, { replace: true, state: { notice: isEditing ? 'Ticket updated.' : 'Ticket created.' } })
    } catch (error) {
      if (error.fieldErrors) setFieldErrors(error.fieldErrors)
      setSubmitError(error.message || 'Unable to save the ticket.')
      if (error.status === 404) setTicketState((current) => ({ ...current, status: 'error', error: 'Ticket not found or no longer visible.', code: 404 }))
    } finally {
      submitLock.current = false
      setIsSubmitting(false)
    }
  }

  if (isEditing && (!ticketIsCurrent || ticketState.status === 'loading')) return <div className="cf-card"><LoadingState message="Loading ticket..." /></div>
  if (isEditing && ticketIsCurrent && ticketState.status === 'error') {
    return <section className="section-card"><Alert variant="error">{ticketState.code === 404 ? 'Ticket not found or you do not have access to it.' : ticketState.error}</Alert><Button variant="secondary" size="sm" onClick={retryTicket}>Retry</Button><Link className="cf-btn cf-btn--ghost cf-btn--sm" to="/tickets">Back to tickets</Link></section>
  }
  if (isEditing && ticket && !canEdit) {
    return <section className="section-card"><Alert variant="error">Only the author can edit their own OPEN ticket.</Alert><Link className="cf-btn cf-btn--secondary cf-btn--sm" to={`/tickets/${id}`}>View ticket</Link></section>
  }
  return (
    <>
      <div className="page-head">
        <div className="page-head__text"><h2 className="page-head__title">{isEditing ? 'Edit ticket' : 'Create a ticket'}</h2><p className="page-head__subtitle">{isEditing ? 'Update the details of your open request.' : 'Describe the issue so campus staff can follow up.'}</p></div>
        <Link to={isEditing ? `/tickets/${id}` : '/tickets'} className="cf-btn cf-btn--secondary"><ArrowLeft size={15} aria-hidden="true" /><span>Back</span></Link>
      </div>
      <section className="section-card ticket-form-card">
        {submitError && <Alert variant="error">{submitError}</Alert>}
        {categoriesState.status === 'error' && <Alert variant="error">Could not load categories: {categoriesState.error} <button className="inline-button" type="button" onClick={() => setCategoryReload((value) => value + 1)}>Retry</button></Alert>}
        {categoriesState.status === 'loading' ? <LoadingState message="Loading categories..." /> : (
          <form className="ticket-form" onSubmit={handleSubmit} noValidate>
            <FormField id="ticket-title" name="title" label="Title" value={form.title} onChange={(event) => updateField('title', event.target.value)} error={fieldErrors.title} placeholder="e.g. Projector not working" disabled={isSubmitting} required />
            <div className="cf-field"><label className="cf-field__label" htmlFor="ticket-description">Description</label><textarea id="ticket-description" className={`ticket-textarea ${fieldErrors.description ? 'ticket-textarea--invalid' : ''}`} value={form.description} onChange={(event) => updateField('description', event.target.value)} maxLength={2000} rows={5} placeholder="Describe what is happening and any useful details." disabled={isSubmitting} required aria-invalid={Boolean(fieldErrors.description)} aria-describedby={fieldErrors.description ? 'ticket-description-error' : undefined} />{fieldErrors.description && <p id="ticket-description-error" className="cf-field__error">{fieldErrors.description}</p>}<span className="ticket-field-hint">{form.description.length}/2000</span></div>
            <FormField id="ticket-location" name="location" label="Location" value={form.location} onChange={(event) => updateField('location', event.target.value)} error={fieldErrors.location} placeholder="Building and room" disabled={isSubmitting} required />
            <div className="cf-field"><label className="cf-field__label" htmlFor="ticket-category">Category</label><select id="ticket-category" className={`ticket-select ${fieldErrors.category_id ? 'ticket-select--invalid' : ''}`} value={form.category_id} onChange={(event) => updateField('category_id', event.target.value)} disabled={isSubmitting || categories.length === 0} required aria-invalid={Boolean(fieldErrors.category_id)} aria-describedby={fieldErrors.category_id ? 'ticket-category-error' : undefined}><option value="">Select a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select>{fieldErrors.category_id && <p id="ticket-category-error" className="cf-field__error">{fieldErrors.category_id}</p>}{categories.length === 0 && categoriesState.status === 'ready' && <span className="ticket-field-hint">No categories are available. Ask an administrator to add one.</span>}</div>
            <div className="ticket-form__actions"><Link to={isEditing ? `/tickets/${id}` : '/tickets'} className="cf-btn cf-btn--ghost">Cancel</Link><Button type="submit" variant="primary" loading={isSubmitting} disabled={categories.length === 0}><Save size={15} aria-hidden="true" /><span>{isEditing ? 'Save changes' : 'Create ticket'}</span></Button></div>
          </form>
        )}
      </section>
    </>
  )
}
