import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, LoaderCircle, Save, Trash2, UploadCloud } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { createTicket, fetchCategories, fetchTicket, fetchTicketAttachments, notifyTicketsChanged, updateTicket, uploadTicketAttachment } from '../api/tickets'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { FormField } from '../components/ui/FormField'
import { Select } from '../components/ui/Select'
import { LoadingState } from '../components/ui/LoadingState'
import { OperationProgress } from '../components/ui/OperationProgress'
import { useAuth } from '../hooks/useAuth'
import { AttachmentDropzone } from '../components/attachments/AttachmentDropzone'
import { newIdempotencyKey, readTicketDraft, removeTicketDraft, writeTicketDraft } from '../utils/ticketDrafts'
import { formatFileSize, prepareImageFile } from '../utils/imageProcessing'

const EMPTY_FORM = { title: '', description: '', location: '', category_id: '' }

function payloadFromForm(form) {
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    location: form.location.trim(),
    category_id: Number(form.category_id),
  }
}

function validationErrors(form) {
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

function ticketPayloadMatches(ticket, form) {
  return ticket.title === form.title?.trim()
    && ticket.description === form.description?.trim()
    && ticket.location === form.location?.trim()
    && String(ticket.category?.id) === String(form.category_id)
}

export function TicketFormPage() {
  const { id } = useParams()
  const isEditing = Boolean(id)
  const { user } = useAuth()
  const navigate = useNavigate()
  const userId = user?.id
  const [form, setForm] = useState(EMPTY_FORM)
  const [categories, setCategories] = useState([])
  const [categoriesState, setCategoriesState] = useState({ status: 'loading', error: '' })
  const [ticketState, setTicketState] = useState({ status: isEditing ? 'loading' : 'ready', ticket: null, error: '' })
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [categoryReload, setCategoryReload] = useState(0)
  const [ticketReload, setTicketReload] = useState(0)
  const [evidenceFiles, setEvidenceFiles] = useState([])
  const [createdTicket, setCreatedTicket] = useState(null)
  const [savedTicketId, setSavedTicketId] = useState(null)
  const [operation, setOperation] = useState(null)
  const [draftHydratedUserId, setDraftHydratedUserId] = useState(null)
  const [draftStatus, setDraftStatus] = useState('loading')
  const [draftRestored, setDraftRestored] = useState(false)
  const [draftStorageError, setDraftStorageError] = useState('')
  const [draftStorageAvailable, setDraftStorageAvailable] = useState(true)
  const [draftRestoreError, setDraftRestoreError] = useState('')
  const [recoveryReady, setRecoveryReady] = useState(true)
  const [creationUnknown, setCreationUnknown] = useState(false)
  const [idempotencyKey, setIdempotencyKey] = useState('')
  const [draftDirty, setDraftDirty] = useState(false)
  const [hydrationReload, setHydrationReload] = useState(0)
  const [isOptimizing, setIsOptimizing] = useState(false)
  const [restoringImages, setRestoringImages] = useState(false)
  const submitLock = useRef(false)
  const skipPersistence = useRef(false)
  const dirtyRef = useRef(false)
  const hydratedUserRef = useRef(null)
  const latestDraftRef = useRef(null)
  const saveSequence = useRef(0)
  const saveTimer = useRef(null)
  const writeQueue = useRef(Promise.resolve())

  const currentSnapshot = {
    form,
    idempotencyKey,
    ticketId: savedTicketId,
    creationState: creationUnknown ? 'creating' : savedTicketId ? 'partial' : 'editing',
    attachments: evidenceFiles,
  }
  if (draftHydratedUserId === userId) latestDraftRef.current = { ...currentSnapshot, userId }
  dirtyRef.current = draftDirty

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

  const persistDraft = useCallback(async (snapshot = latestDraftRef.current) => {
    if (!userId || !snapshot || skipPersistence.current) return false
    const sequence = ++saveSequence.current
    setDraftStatus('saving')
    const task = writeQueue.current.catch(() => {}).then(() => writeTicketDraft(userId, snapshot))
    writeQueue.current = task
    try {
      await task
      if (sequence === saveSequence.current && hydratedUserRef.current === userId) {
        setDraftStatus('saved')
        setDraftStorageError('')
        setDraftStorageAvailable(true)
        setDraftDirty(false)
        dirtyRef.current = false
      }
      return true
    } catch (error) {
      if (sequence === saveSequence.current) {
        setDraftStorageError(error.message || 'Draft could not be saved. Free browser storage or remove an image.')
        setDraftStorageAvailable(false)
        setDraftStatus('error')
      }
      return false
    }
  }, [userId])

  async function reconcileTicket(ticketId, entries) {
    const remoteAttachments = await fetchTicketAttachments(ticketId)
    const uploadedIds = new Map(remoteAttachments.filter((item) => item.upload_id).map((item) => [item.upload_id, item]))
    const reconciled = entries.map((entry) => {
      const uploaded = uploadedIds.get(entry.uploadId)
      if (uploaded) return { ...entry, uploadState: 'uploaded', attachmentId: uploaded.id, error: '' }
      if (entry.uploadState === 'uploading') {
        return { ...entry, uploadState: 'failed', error: 'Upload was interrupted; retry is safe and will not create another copy.' }
      }
      return entry
    })
    setEvidenceFiles(reconciled)
    setDraftDirty(true)
    dirtyRef.current = true
    setDraftRestoreError('')
    setRecoveryReady(true)
    return { entries: reconciled, remoteAttachments }
  }

  useEffect(() => {
    if (isEditing || !userId) return undefined
    let active = true
    skipPersistence.current = true
    hydratedUserRef.current = null
    Promise.resolve().then(() => {
      if (active) {
        setForm(EMPTY_FORM)
        setEvidenceFiles([])
        setCreatedTicket(null)
        setSavedTicketId(null)
        setCreationUnknown(false)
        setIdempotencyKey('')
        setDraftHydratedUserId(null)
        setDraftStatus('loading')
        setDraftRestored(false)
      }
      return readTicketDraft(userId)
    }).then(async (draft) => {
      if (!active) return
      const restoredForm = draft?.form || EMPTY_FORM
      let restoredFiles = Array.isArray(draft?.attachments) ? draft.attachments : []
      if (restoredFiles.some((entry) => entry.uploadState === 'optimizing')) {
        setRestoringImages(true)
        restoredFiles = await Promise.all(restoredFiles.map(async (entry) => {
          if (entry.uploadState !== 'optimizing') return entry
          try {
            const prepared = await prepareImageFile(entry.file)
            return { ...entry, ...prepared, uploadId: entry.uploadId, uploadState: 'pending', error: '' }
          } catch (error) {
            return { ...entry, uploadState: 'failed', error: error.message || 'This saved image could not be validated.' }
          }
        }))
        setRestoringImages(false)
      }
      const restoredKey = draft?.idempotencyKey || newIdempotencyKey()
      setForm(restoredForm)
      setEvidenceFiles(restoredFiles)
      setIdempotencyKey(restoredKey)
      setSavedTicketId(draft?.ticketId || null)
      setCreationUnknown(Boolean(!draft?.ticketId && draft?.creationState === 'creating'))
      setDraftDirty(false)
      dirtyRef.current = false
      if (draft?.ticketId) {
        setRecoveryReady(false)
        try {
          const restoredTicket = await fetchTicket(draft.ticketId)
          if (!active) return
          if (!ticketPayloadMatches(restoredTicket, restoredForm)) {
            throw new Error('The saved ticket no longer matches this draft. Open ticket details to continue safely.')
          }
          setCreatedTicket(restoredTicket)
          await reconcileTicket(restoredTicket.id, restoredFiles)
        } catch (error) {
          if (!active) return
          setRecoveryReady(false)
          setDraftRestoreError(error.message || 'Could not reconcile uploaded images. Retry before uploading more.')
        }
      } else {
        setRecoveryReady(true)
      }
      if (!active) return
      hydratedUserRef.current = userId
      setDraftHydratedUserId(userId)
      setDraftStatus(draft ? 'restored' : 'idle')
      setDraftRestored(Boolean(draft))
      skipPersistence.current = false
    }).catch((error) => {
      if (!active) return
      setDraftStorageError(error.message || 'Local draft storage is unavailable.')
      setDraftStorageAvailable(false)
      setDraftStatus('error')
      setForm(EMPTY_FORM)
      setEvidenceFiles([])
      setIdempotencyKey(newIdempotencyKey())
      hydratedUserRef.current = userId
      setDraftHydratedUserId(userId)
      skipPersistence.current = false
    })
    return () => { active = false }
  }, [userId, isEditing, hydrationReload])

  useEffect(() => {
    if (isEditing || !userId || draftHydratedUserId !== userId || !draftDirty || skipPersistence.current) return undefined
    const sequence = saveSequence.current + 1
    saveTimer.current = window.setTimeout(() => {
      if (sequence <= saveSequence.current) return
      void persistDraft(latestDraftRef.current)
    }, 350)
    return () => window.clearTimeout(saveTimer.current)
  }, [form, evidenceFiles, savedTicketId, creationUnknown, idempotencyKey, draftDirty, draftHydratedUserId, userId, isEditing, persistDraft])

  useEffect(() => {
    if (isEditing || !userId) return undefined
    function persistBeforeExit() {
      const snapshot = latestDraftRef.current
      if (snapshot?.userId === userId && hydratedUserRef.current === userId && dirtyRef.current && !skipPersistence.current) {
        void writeTicketDraft(userId, snapshot)
      }
    }
    window.addEventListener('pagehide', persistBeforeExit)
    return () => {
      window.removeEventListener('pagehide', persistBeforeExit)
      const snapshot = latestDraftRef.current
      if (snapshot?.userId === userId && hydratedUserRef.current === userId && dirtyRef.current && !skipPersistence.current) {
        void writeTicketDraft(userId, snapshot)
      }
    }
  }, [userId, isEditing])

  const ticket = ticketState.ticket
  const ticketIsCurrent = ticketState.ticketId === id
  const canEdit = !isEditing || Boolean(ticket && ticket.author.id === userId && ticket.status === 'OPEN')
  const uploadedFiles = evidenceFiles.filter((entry) => entry.uploadState === 'uploaded')
  const remainingFiles = evidenceFiles.filter((entry) => entry.uploadState !== 'uploaded')

  function updateField(name, value) {
    setForm((current) => ({ ...current, [name]: value }))
    setSubmitError('')
    setDraftDirty(true)
    dirtyRef.current = true
    if (fieldErrors[name]) setFieldErrors((current) => ({ ...current, [name]: '' }))
  }

  function updateEvidenceFiles(next) {
    setEvidenceFiles(next)
    setDraftDirty(true)
    dirtyRef.current = true
    setSubmitError('')
  }

  function updateRemainingFiles(nextRemaining) {
    updateEvidenceFiles([...uploadedFiles, ...nextRemaining])
  }

  async function persistQueuedFiles(nextFiles) {
    setEvidenceFiles(nextFiles)
    setDraftDirty(true)
    dirtyRef.current = true
    return persistDraft({
      form,
      idempotencyKey,
      ticketId: savedTicketId,
      creationState: savedTicketId ? 'partial' : 'editing',
      attachments: nextFiles,
    })
  }

  async function persistQueuedRemainingFiles(nextRemaining) {
    const nextFiles = [...uploadedFiles, ...nextRemaining]
    setEvidenceFiles(nextFiles)
    setDraftDirty(true)
    dirtyRef.current = true
    return persistDraft({
      form,
      idempotencyKey,
      ticketId: savedTicketId,
      creationState: 'partial',
      attachments: nextFiles,
    })
  }

  function retryTicket() {
    setTicketState((current) => ({ ...current, status: 'loading', error: '' }))
    setTicketReload((value) => value + 1)
  }

  async function saveSnapshotOrStop(snapshot) {
    if (!draftStorageAvailable) {
      setSubmitError('Draft storage is unavailable. Enable IndexedDB or free browser storage before continuing.')
      return false
    }
    const saved = await persistDraft(snapshot)
    if (!saved) setSubmitError('The draft could not be saved, so the request was not started. Free browser storage and retry.')
    return saved
  }

  function submitValidation() {
    const errors = validationErrors(form)
    if (Object.keys(errors).length) {
      setFieldErrors(errors)
      return false
    }
    setFieldErrors({})
    return true
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting || submitLock.current || createdTicket) return
    if (!creationUnknown && !submitValidation()) return
    submitLock.current = true
    setIsSubmitting(true)
    setSubmitError('')
    if (isEditing) {
      try {
        const saved = await updateTicket(id, payloadFromForm(form))
        notifyTicketsChanged()
        navigate(`/tickets/${saved.id}`, { replace: true, state: { notice: 'Ticket updated.' } })
      } catch (error) {
        if (error.fieldErrors) setFieldErrors(error.fieldErrors)
        setSubmitError(error.message || 'Unable to save the ticket.')
        if (error.status === 404) setTicketState((current) => ({ ...current, status: 'error', error: 'Ticket not found or no longer visible.', code: 404 }))
      } finally {
        setIsSubmitting(false)
        submitLock.current = false
      }
      return
    }
    setOperation({ stage: 'creating', waiting: true })
    const key = idempotencyKey || newIdempotencyKey()
    if (!idempotencyKey) setIdempotencyKey(key)
    const payload = payloadFromForm(form)
    const beforeSubmit = {
      form,
      idempotencyKey: key,
      ticketId: null,
      creationState: 'creating',
      attachments: evidenceFiles.map((entry) => ({ ...entry, uploadState: 'pending', error: '' })),
    }

    try {
      if (!await saveSnapshotOrStop(beforeSubmit)) {
        setOperation(null)
        return
      }
      setCreationUnknown(true)
      setEvidenceFiles(beforeSubmit.attachments)
      const saved = await createTicket(payload, key)
      setCreatedTicket(saved)
      setSavedTicketId(saved.id)
      setCreationUnknown(false)
      notifyTicketsChanged()

      const partialSnapshot = {
        ...beforeSubmit,
        ticketId: saved.id,
        creationState: 'partial',
      }
      if (!await saveSnapshotOrStop(partialSnapshot)) {
        setRecoveryReady(false)
        setDraftRestoreError('Ticket saved, but the local recovery state could not be written. Retry draft saving before uploading evidence.')
        return
      }

      if (!partialSnapshot.attachments.length) {
        await completeAndNavigate(saved, 'Ticket created.')
        return
      }

      setRecoveryReady(false)
      try {
        const reconciled = await reconcileTicket(saved.id, partialSnapshot.attachments)
        const result = await uploadEvidence(saved, reconciled.entries)
        if (result.failures.length) {
          setOperation(null)
          setSubmitError('The ticket is saved, but some images still need attention. Remove or replace failed images, then retry; this will not create another ticket.')
          return
        }
        await completeAndNavigate(saved, 'Ticket and evidence saved.')
      } catch (error) {
        setRecoveryReady(false)
        setDraftRestoreError(error.message || 'Could not check which images reached the server. Retry reconciliation before uploading.')
      }
    } catch (error) {
      setOperation(null)
      if (error.fieldErrors) {
        setCreationUnknown(false)
        setFieldErrors(error.fieldErrors)
        await persistDraft({ ...beforeSubmit, creationState: 'editing' })
      } else if (error.isNetworkError || error.status === 0 || error.status >= 500 || error.status === 409) {
        setCreationUnknown(true)
        await persistDraft(beforeSubmit)
        setSubmitError(error.status === 409
          ? `${error.message} The same saved request key is retained. Retry this exact request; do not start a second ticket.`
          : 'The server response was uncertain. Retry the same request safely; the saved request key prevents a duplicate ticket.')
      } else {
        setCreationUnknown(false)
        setSubmitError(error.message || 'Unable to create the ticket.')
        await persistDraft({ ...beforeSubmit, creationState: 'editing' })
      }
    } finally {
      setIsSubmitting(false)
      submitLock.current = false
    }
  }

  async function uploadEvidence(ticketToUpload, entries) {
    let completed = 0
    let working = entries.map((entry) => ({ ...entry }))
    const batch = working.filter((entry) => entry.uploadState !== 'uploaded')
    const failures = []

    for (let index = 0; index < batch.length; index += 1) {
      const entry = batch[index]
      working = working.map((item) => item.uploadId === entry.uploadId ? { ...item, uploadState: 'uploading', error: '' } : item)
      setEvidenceFiles(working)
      setOperation({ stage: 'uploading', completed, total: batch.length, current: index + 1, waiting: true, retry: savedTicketId != null })
      if (!await saveSnapshotOrStop({
        form,
        idempotencyKey,
        ticketId: ticketToUpload.id,
        creationState: 'partial',
        attachments: working,
      })) {
        setOperation(null)
        return { failures: batch.map((item) => ({ ...item, message: 'Draft storage failed before upload; retry after restoring browser storage.' })), completed, stopped: true }
      }
      try {
        const uploaded = await uploadTicketAttachment(ticketToUpload.id, entry.file, 'REPORT', entry.uploadId)
        working = working.map((item) => item.uploadId === entry.uploadId
          ? { ...item, uploadState: 'uploaded', attachmentId: uploaded.id, error: '' }
          : item)
        completed += 1
        setEvidenceFiles(working)
        await saveSnapshotOrStop({
          form,
          idempotencyKey,
          ticketId: ticketToUpload.id,
          creationState: 'partial',
          attachments: working,
        })
        setOperation({ stage: 'uploading', completed, total: batch.length, current: index + 1, waiting: false, retry: true })
      } catch (error) {
        const message = error.isNetworkError
          ? 'Connection failed. The upload may have reached the server; retry will reconcile it safely.'
          : error.status === 403
            ? `${error.message} Confirm that your session is active and the ticket still accepts uploads.`
            : error.status === 409
              ? `${error.message} Refresh and check the ticket attachment limit before retrying.`
              : error.message || 'The server rejected this image. Check its format and dimensions.'
        working = working.map((item) => item.uploadId === entry.uploadId ? { ...item, uploadState: 'failed', error: message } : item)
        failures.push({ ...entry, message })
        setEvidenceFiles(working)
        await persistDraft({ form, idempotencyKey, ticketId: ticketToUpload.id, creationState: 'partial', attachments: working })
        setOperation({ stage: 'uploading', completed, total: batch.length, current: index + 1, waiting: false, retry: true })
      }
    }

    return { failures, completed, total: batch.length }
  }

  async function reconcileAndRetry() {
    if (isSubmitting || submitLock.current || !savedTicketId) return
    submitLock.current = true
    setIsSubmitting(true)
    setSubmitError('')
    setDraftRestoreError('')
    setRecoveryReady(false)
    try {
      const ticketToUpload = createdTicket || await fetchTicket(savedTicketId)
      setCreatedTicket(ticketToUpload)
      const reconciled = await reconcileTicket(savedTicketId, evidenceFiles)
      const attached = reconciled.remoteAttachments.length
      if (attached + reconciled.entries.filter((entry) => entry.uploadState !== 'uploaded').length > 5) {
        throw new Error('This ticket has fewer image slots remaining than this draft. Remove extra pending images before retrying.')
      }
      setRecoveryReady(true)
      const result = await uploadEvidence(ticketToUpload, reconciled.entries)
      if (result.failures.length) {
        setOperation(null)
        setSubmitError('Some images could not be uploaded. Remove or replace the failed files, then retry.')
      } else {
        await completeAndNavigate(ticketToUpload, 'Ticket and evidence saved.')
      }
    } catch (error) {
      setRecoveryReady(false)
      setOperation(null)
      setDraftRestoreError(error.message || 'Could not reconcile the attachment list. Retry when the server is available.')
    } finally {
      setIsSubmitting(false)
      submitLock.current = false
    }
  }

  async function completeAndNavigate(saved, notice) {
    setOperation({ stage: 'completed', completed: evidenceFiles.length, total: evidenceFiles.length, current: evidenceFiles.length, waiting: false })
    skipPersistence.current = true
    dirtyRef.current = false
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    await writeQueue.current.catch(() => {})
    try {
      await removeTicketDraft(userId)
      navigate(`/tickets/${saved.id}`, { replace: true, state: { notice } })
    } catch (error) {
      skipPersistence.current = false
      setDraftStorageError(error.message || 'Ticket is complete, but its local draft could not be cleared.')
      setSubmitError('Ticket and attachments are saved. Draft cleanup failed; discard the completed local draft before leaving this page.')
    }
  }

  async function discardDraft() {
    if (!window.confirm(savedTicketId
      ? `Discard the remaining local draft and pending images? Ticket #${savedTicketId} and already uploaded images will stay saved.`
      : 'Discard this ticket draft and all selected images?')) return
    if (creationUnknown) {
      setSubmitError('Resolve the pending ticket request first. Retry with its saved request key so a possibly-created ticket is not duplicated.')
      return
    }
    skipPersistence.current = true
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    await writeQueue.current.catch(() => {})
    try {
      await removeTicketDraft(userId)
      if (savedTicketId) {
        navigate(`/tickets/${savedTicketId}`, { replace: true, state: { notice: 'Local draft discarded. The saved ticket remains.' } })
        return
      }
      setForm(EMPTY_FORM)
      setEvidenceFiles([])
      setCreatedTicket(null)
      setSavedTicketId(null)
      setIdempotencyKey(newIdempotencyKey())
      setFieldErrors({})
      setSubmitError('')
      setDraftStatus('idle')
      skipPersistence.current = false
    } catch (error) {
      skipPersistence.current = false
      setDraftStorageError(error.message || 'Could not discard the local draft.')
      setDraftStorageAvailable(false)
    }
  }

  async function retryDraftStorage() {
    if (!userId) return
    try {
      await writeTicketDraft(userId, latestDraftRef.current)
      setDraftStorageAvailable(true)
      setDraftStorageError('')
      setDraftStatus('saved')
      setDraftDirty(false)
      dirtyRef.current = false
    } catch (error) {
      setDraftStorageError(error.message || 'Draft storage is still unavailable.')
      setDraftStorageAvailable(false)
    }
  }

  async function retryDraftRestore() {
    if (!savedTicketId) {
      setHydrationReload((value) => value + 1)
      return
    }
    await reconcileAndRetry()
  }

  const freeAttachmentSlots = Math.max(0, 5 - uploadedFiles.length - remainingFiles.length)
  const dropzoneMaxFiles = remainingFiles.length + freeAttachmentSlots

  if (isEditing && (!ticketIsCurrent || ticketState.status === 'loading')) return <div className="cf-card"><LoadingState message="Loading ticket..." /></div>
  if (!isEditing && (draftHydratedUserId !== userId || userId == null)) return <div className="cf-card"><LoadingState message={restoringImages ? 'Optimizing restored images...' : 'Restoring your ticket draft...'} /></div>
  if (isEditing && ticketIsCurrent && ticketState.status === 'error') {
    return <section className="section-card"><Alert variant="error">{ticketState.code === 404 ? 'Ticket not found or you do not have access to it.' : ticketState.error}</Alert><Button variant="secondary" size="sm" onClick={retryTicket}>Retry</Button><Link className="cf-btn cf-btn--ghost cf-btn--sm" to="/tickets">Back to tickets</Link></section>
  }
  if (isEditing && ticket && !canEdit) {
    return <section className="section-card"><Alert variant="error">Only the author can edit their own OPEN ticket.</Alert><Link className="cf-btn cf-btn--secondary cf-btn--sm" to={`/tickets/${id}`}>View ticket</Link></section>
  }

  return (
    <>
      <div className="page-head">
        <div className="page-head__text"><span className="page-eyebrow">Requests</span><h2 className="page-head__title">{isEditing ? 'Edit ticket' : savedTicketId ? 'Finish ticket evidence' : 'Create a ticket'}</h2><p className="page-head__subtitle">{isEditing ? 'Update the details of your open request.' : savedTicketId ? `Ticket #${savedTicketId} is saved. You can finish or retry its images safely.` : 'Describe the issue so campus staff can follow up.'}</p></div>
        <Link to={savedTicketId ? `/tickets/${savedTicketId}` : isEditing ? `/tickets/${id}` : '/tickets'} className="cf-btn cf-btn--secondary"><ArrowLeft size={15} aria-hidden="true" /><span>Back</span></Link>
      </div>
      <section className="section-card ticket-form-card">
        {!isEditing && <p className={`ticket-draft-state ticket-draft-state--${draftStatus}`} role="status" aria-live="polite">
          {draftStatus === 'saving' ? <><LoaderCircle size={15} className="cf-spin" aria-hidden="true" /> Saving draft…</> : draftStatus === 'restored' ? 'Draft restored from this browser.' : draftStatus === 'saved' ? 'Draft saved in this browser.' : 'Draft changes are saved automatically.'}
        </p>}
        {draftStorageError && <Alert variant="error">{draftStorageError}</Alert>}
        {draftRestored && !savedTicketId && <Alert variant="success">Your saved ticket draft was restored. It is private to this account in this browser.</Alert>}
        {!draftStorageAvailable && !isEditing && <Button variant="secondary" size="sm" onClick={retryDraftStorage}>Retry draft storage</Button>}
        {draftRestoreError && <Alert variant="error">{draftRestoreError} <button className="inline-button" type="button" onClick={retryDraftRestore}>Retry recovery</button></Alert>}
        {operation && <OperationProgress {...operation} />}
        {submitError && <Alert variant="error">{submitError}</Alert>}
        {creationUnknown && !savedTicketId && <Alert variant="warning">The ticket request may have reached the server. Its fields are locked; retrying uses the same saved request key and safely recovers the original ticket.</Alert>}

        {savedTicketId ? (
          <div className="ticket-draft-recovery">
            <div className="ticket-draft-recovery__summary"><strong>Ticket #{savedTicketId}</strong><span>{createdTicket?.title || form.title}</span><span>{uploadedFiles.length} of {evidenceFiles.length} selected images confirmed on the server</span></div>
            {uploadedFiles.length > 0 && <ul className="ticket-draft-uploaded-list" aria-label="Uploaded draft images">{uploadedFiles.map((entry) => <li key={entry.uploadId}><span>{entry.originalName}</span><span>Uploaded · original {formatFileSize(entry.originalSize)} · upload {formatFileSize(entry.file.size)}</span></li>)}</ul>}
            {remainingFiles.length > 0 && <>
              <AttachmentDropzone files={remainingFiles} setFiles={updateRemainingFiles} onFilesQueued={persistQueuedRemainingFiles} onProcessingChange={setIsOptimizing} maxFiles={dropzoneMaxFiles} disabled={isSubmitting || !recoveryReady} />
              <ul className="attachment-failure-list" aria-label="Images pending upload">{remainingFiles.map((entry) => <li key={entry.uploadId}><strong>{entry.originalName}</strong><span>{entry.error || 'Waiting to upload'} · original {formatFileSize(entry.originalSize)} · upload {formatFileSize(entry.file.size)}</span><button type="button" className="inline-button" disabled={isSubmitting} onClick={() => updateEvidenceFiles(evidenceFiles.filter((item) => item.uploadId !== entry.uploadId))}>Remove</button></li>)}</ul>
              <Button variant="primary" loading={isSubmitting} disabled={!recoveryReady || !remainingFiles.length} onClick={reconcileAndRetry}><UploadCloud size={15} aria-hidden="true" /><span>{isSubmitting ? 'Uploading…' : remainingFiles.some((entry) => entry.uploadState === 'failed' || entry.uploadState === 'uploading') ? 'Retry remaining images' : 'Upload remaining images'}</span></Button>
            </>}
            {remainingFiles.length === 0 && <Button variant="primary" disabled={isSubmitting} onClick={() => completeAndNavigate(createdTicket, 'Ticket and evidence saved.')}><Save size={15} aria-hidden="true" /><span>Finish and open ticket</span></Button>}
            <Button variant="ghost" size="sm" disabled={isSubmitting || creationUnknown} onClick={discardDraft}><Trash2 size={14} aria-hidden="true" /><span>Discard draft</span></Button>
          </div>
        ) : (
          <>
            {categoriesState.status === 'error' && <Alert variant="error">Could not load categories: {categoriesState.error} <button className="inline-button" type="button" onClick={() => setCategoryReload((value) => value + 1)}>Retry</button></Alert>}
            {(categoriesState.status === 'loading' ? <LoadingState message="Loading categories..." /> : (
              <form className={`ticket-form${isEditing ? ' ticket-form--edit' : ''}`} onSubmit={handleSubmit} noValidate>
                <div className="ticket-form__layout">
                  <section className="ticket-form__details">
                    <div className="ticket-form__intro"><h3>{isEditing ? 'Update request details' : 'Describe the issue'}</h3><p>{isEditing ? 'Keep the details clear so the team can act on them.' : 'A clear location and description help the right team respond.'}</p></div>
                    <FormField id="ticket-title" name="title" label="Title" value={form.title} onChange={(event) => updateField('title', event.target.value)} error={fieldErrors.title} placeholder="e.g. Projector not working" disabled={isSubmitting || creationUnknown} required />
                    <div className="cf-field"><label className="cf-field__label" htmlFor="ticket-description">Description</label><textarea id="ticket-description" className={`ticket-textarea ${fieldErrors.description ? 'ticket-textarea--invalid' : ''}`} value={form.description} onChange={(event) => updateField('description', event.target.value)} maxLength={2000} rows={5} placeholder="Describe what is happening and any useful details." disabled={isSubmitting || creationUnknown} required aria-invalid={Boolean(fieldErrors.description)} aria-describedby={fieldErrors.description ? 'ticket-description-error' : undefined} />{fieldErrors.description && <p id="ticket-description-error" className="cf-field__error">{fieldErrors.description}</p>}<span className="ticket-field-hint">{form.description.length}/2000</span></div>
                    <div className="ticket-form__details-grid"><FormField id="ticket-location" name="location" label="Location" value={form.location} onChange={(event) => updateField('location', event.target.value)} error={fieldErrors.location} placeholder="Building and room" disabled={isSubmitting || creationUnknown} required />
                      <div className="cf-field"><label className="cf-field__label" htmlFor="ticket-category">Category</label><Select id="ticket-category" className={`ticket-select ${fieldErrors.category_id ? 'ticket-select--invalid' : ''}`} value={form.category_id} onChange={(event) => updateField('category_id', event.target.value)} disabled={isSubmitting || creationUnknown || categories.length === 0} required aria-invalid={Boolean(fieldErrors.category_id)} aria-describedby={fieldErrors.category_id ? 'ticket-category-error' : undefined}><option value="">Select a category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</Select>{fieldErrors.category_id && <p id="ticket-category-error" className="cf-field__error">{fieldErrors.category_id}</p>}{categories.length === 0 && categoriesState.status === 'ready' && <span className="ticket-field-hint">No categories are available. Ask an administrator to add one.</span>}</div></div>
                  </section>
                  {!isEditing && <section className="ticket-form__evidence"><div><h4>Evidence</h4><p>Add photos that help explain the issue. You can continue without images.</p></div><AttachmentDropzone files={evidenceFiles} setFiles={updateEvidenceFiles} onFilesQueued={persistQueuedFiles} onProcessingChange={setIsOptimizing} disabled={isSubmitting || creationUnknown} /></section>}
                </div>
                <div className="ticket-form__actions"><Link to={isEditing ? `/tickets/${id}` : '/tickets'} className="cf-btn cf-btn--ghost">Cancel</Link>{!isEditing && <Button type="button" variant="ghost" size="sm" disabled={isSubmitting || isOptimizing} onClick={discardDraft}><Trash2 size={14} aria-hidden="true" /><span>Discard draft</span></Button>}<Button type="submit" variant="primary" loading={isSubmitting} disabled={categories.length === 0 || isOptimizing || !draftStorageAvailable && !isEditing}>{isSubmitting && operation?.stage === 'creating' ? creationUnknown ? 'Waiting for ticket…' : 'Creating ticket…' : creationUnknown ? 'Retry ticket request' : isEditing && isSubmitting ? 'Saving changes…' : isEditing ? 'Save changes' : 'Create ticket'}<Save size={15} aria-hidden="true" /></Button></div>
                {!isEditing && !draftStorageAvailable && <p className="ticket-action-note">Ticket creation is paused until this draft can be saved safely in IndexedDB.</p>}
              </form>
            ))}
          </>
        )}
      </section>
    </>
  )
}
