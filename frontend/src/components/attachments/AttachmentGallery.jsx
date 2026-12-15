import { useCallback, useEffect, useState } from 'react'
import { ImagePlus, RefreshCw, Trash2, X } from 'lucide-react'

import { deleteTicketAttachment, fetchTicketAttachments, notifyTicketsChanged, uploadTicketAttachment } from '../../api/tickets'
import { useAuth } from '../../hooks/useAuth'
import { hasCapability } from '../../utils/roles'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { LoadingState } from '../ui/LoadingState'
import { OperationProgress } from '../ui/OperationProgress'
import { AttachmentDropzone } from './AttachmentDropzone'

export function AttachmentGallery({ ticket }) {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [files, setFiles] = useState([])
  const [state, setState] = useState({ status: 'loading', error: '' })
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [operation, setOperation] = useState(null)
  const [uploadErrors, setUploadErrors] = useState([])
  const [lightbox, setLightbox] = useState(null)
  const [actionError, setActionError] = useState('')
  const unresolved = ticket.status !== 'RESOLVED'
  const canUpload = unresolved && (hasCapability(user, 'tickets:process') || ticket.author.id === user?.id && ticket.status === 'OPEN')

  const load = useCallback((signal) => fetchTicketAttachments(ticket.id, signal), [ticket.id])
  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).then((result) => { setItems(result); setState({ status: 'ready', error: '' }) }).catch((error) => { if (error.name !== 'AbortError') setState({ status: 'error', error: error.message }) })
    return () => controller.abort()
  }, [load, reload])

  function retryLoad() {
    setState({ status: 'loading', error: '' })
    setReload((value) => value + 1)
  }

  function updateSelectedFiles(update) {
    setFiles(update)
    setOperation(null)
    setUploadErrors([])
    setActionError('')
  }

  useEffect(() => {
    if (!lightbox) return undefined
    function closeOnEscape(event) { if (event.key === 'Escape') setLightbox(null) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [lightbox])

  async function uploadFiles() {
    if (busy || files.length === 0) return
    const retry = uploadErrors.length > 0
    const batch = files
    setBusy(true)
    setActionError('')
    setUploadErrors([])
    let completed = 0
    const failed = []
    const uploaded = []
    for (let index = 0; index < files.length; index += 1) {
      setOperation({ stage: 'uploading', completed, total: batch.length, current: index + 1, waiting: true, retry })
      try {
        const response = await uploadTicketAttachment(ticket.id, batch[index].file, 'REPORT', batch[index].uploadId)
        uploaded.push(response)
        completed += 1
        setOperation({ stage: 'uploading', completed, total: batch.length, current: index + 1, waiting: false, retry })
      } catch (error) {
        const message = error.isNetworkError
          ? 'Connection failed. Check the server, then retry.'
          : error.status === 403
            ? `${error.message} Confirm the session and ticket status before retrying.`
            : error.status === 409
              ? `${error.message} Refresh the ticket and check its remaining image slots.`
              : error.message || 'Check this image format and size, then retry.'
        failed.push({ entry: batch[index], message })
        setOperation({ stage: 'uploading', completed, total: batch.length, current: index + 1, waiting: false, retry })
      }
    }
    setFiles(failed.map(({ entry, message }) => ({ ...entry, uploadState: 'failed', error: message })))
    setUploadErrors(failed)
    if (uploaded.length) setItems((current) => [...current, ...uploaded])
    setBusy(false)
    if (failed.length === 0) {
      setOperation({ stage: 'completed', completed, total: batch.length, current: batch.length, waiting: false })
      setReload((value) => value + 1)
      notifyTicketsChanged()
    } else {
      setOperation(null)
      setActionError(`${failed.length} image(s) could not be uploaded. Retry sends only the remaining files.`)
      if (uploaded.length) {
        setReload((value) => value + 1)
        notifyTicketsChanged()
      }
    }
  }

  async function remove(item) {
    if (!window.confirm('Remove this image?')) return
    setActionError('')
    try { await deleteTicketAttachment(ticket.id, item.id); setItems((current) => current.filter((entry) => entry.id !== item.id)); notifyTicketsChanged() }
    catch (error) { setActionError(error.message || 'Unable to remove this image.') }
  }

  return <section className="section-card attachment-section" aria-labelledby="ticket-evidence-title">
    <div className="section-card__header"><h3 id="ticket-evidence-title" className="section-card__title">Evidence & photos</h3>{state.status === 'ready' && <span className="ticket-field-hint">{items.length}/5</span>}</div>
    {state.status === 'loading' && <LoadingState message="Loading images…" />}
    {state.status === 'error' && <><Alert variant="error">Could not load ticket images: {state.error}</Alert><Button variant="secondary" size="sm" onClick={retryLoad}><RefreshCw size={14} /><span>Retry</span></Button></>}
    {state.status === 'ready' && items.length === 0 && <p className="ticket-action-note">No images have been attached.</p>}
    {state.status === 'ready' && items.length > 0 && <div className="attachment-gallery">{items.map((item) => <article className="attachment-card" key={item.id}><button type="button" className="attachment-image-button" onClick={() => setLightbox(item)} aria-label={`View image uploaded by ${item.uploader.username}`}><img src={item.content_url} alt={`${item.kind.toLowerCase()} evidence for ticket ${ticket.id}`} loading="lazy" /></button><div className="attachment-card__meta"><span>{item.kind} · {item.uploader.username}</span><span>{new Date(item.created_at).toLocaleString()}</span>{canUpload && item.uploader.id === user?.id && <button type="button" className="attachment-remove" onClick={() => remove(item)} aria-label="Remove your image"><Trash2 size={14} /></button>}</div></article>)}</div>}
    {operation && <OperationProgress {...operation} completionText="All selected images uploaded." />}
    {canUpload && state.status === 'ready' && items.length < 5 && <div className="attachment-upload">
      <AttachmentDropzone files={files} setFiles={updateSelectedFiles} maxFiles={Math.max(0, 5 - items.length)} disabled={busy} />
      {actionError && <Alert variant="error">{actionError}<ul className="attachment-failure-list">{uploadErrors.map(({ entry, message }) => <li key={entry.uploadId}><strong>{entry.originalName}</strong><span>{message}</span></li>)}</ul></Alert>}
      <Button variant="primary" onClick={uploadFiles} loading={busy} disabled={files.length === 0}><ImagePlus size={15} /><span>{busy ? 'Uploading…' : uploadErrors.length ? 'Retry failed images' : files.length ? `Upload ${files.length} image${files.length === 1 ? '' : 's'}` : 'Select images'}</span></Button>
    </div>}
    {actionError && !canUpload && <Alert variant="error">{actionError}</Alert>}
    {lightbox && <div className="attachment-lightbox" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLightbox(null) }}><div className="attachment-lightbox__dialog" role="dialog" aria-modal="true" aria-label="Enlarged ticket image"><button type="button" autoFocus className="attachment-lightbox__close" onClick={() => setLightbox(null)} aria-label="Close image viewer"><X size={20} /></button><img src={lightbox.content_url} alt={`${lightbox.kind.toLowerCase()} evidence uploaded by ${lightbox.uploader.username}`} /><p>{lightbox.kind} · uploaded by {lightbox.uploader.username}</p></div></div>}
  </section>
}
