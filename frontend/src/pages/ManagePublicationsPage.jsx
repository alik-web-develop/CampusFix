import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, Pin, Plus, Send, SquarePen, Trash2 } from 'lucide-react'

import { createPublication, fetchManagedPublications, PUBLICATION_CATEGORIES, publicationAction, updatePublication } from '../api/publications'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { FormField } from '../components/ui/FormField'
import { LoadingState } from '../components/ui/LoadingState'
import { Select } from '../components/ui/Select'
import { PublicationCover } from '../components/PublicationCover'
import { formatFileSize, prepareImageFile, PUBLICATION_IMAGE_LIMITS } from '../utils/imageProcessing'

const EMPTY_FORM = { title: '', summary: '', content: '', category: 'announcements', event_date: '' }

export function ManagePublicationsPage() {
  const [items, setItems] = useState([])
  const [form, setForm] = useState(EMPTY_FORM)
  const [cover, setCover] = useState(null)
  const [coverPreview, setCoverPreview] = useState('')
  const [coverError, setCoverError] = useState('')
  const [coverNotice, setCoverNotice] = useState('')
  const [isPreparingCover, setIsPreparingCover] = useState(false)
  const [removeCover, setRemoveCover] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [editing, setEditing] = useState(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [state, setState] = useState({ status: 'loading', error: '', notice: '' })
  const coverSelection = useRef(0)
  const isSavingRef = useRef(false)

  const load = useCallback(async (signal) => {
    setState((current) => ({ ...current, status: 'loading', error: '' }))
    try {
      const data = await fetchManagedPublications({ search, category, status: statusFilter }, signal)
      setItems(data)
      setState((current) => ({ ...current, status: 'ready' }))
    } catch (error) {
      if (error.name !== 'AbortError') setState((current) => ({ ...current, status: 'error', error: error.message }))
    }
  }, [search, category, statusFilter])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  useEffect(() => {
    if (!cover?.file) { setCoverPreview(''); return undefined }
    const objectUrl = URL.createObjectURL(cover.file)
    setCoverPreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [cover])

  function updateField(event) { setForm((current) => ({ ...current, [event.target.name]: event.target.value })) }
  function edit(item) { setEditing(item.id); setForm({ title: item.title, summary: item.summary, content: item.content, category: item.category, event_date: item.event_date || '' }); setCover(null); setCoverError(''); setCoverNotice(''); setRemoveCover(false) }
  function reset() { coverSelection.current += 1; setEditing(null); setForm(EMPTY_FORM); setCover(null); setCoverError(''); setCoverNotice(''); setRemoveCover(false); setIsPreparingCover(false) }

  async function selectCover(file) {
    if (!file || isSavingRef.current) return
    const selection = ++coverSelection.current
    setCoverError('')
    setCoverNotice('')
    setState((current) => ({ ...current, error: '' }))
    setIsPreparingCover(true)
    try {
      const prepared = await prepareImageFile(file, PUBLICATION_IMAGE_LIMITS)
      if (selection !== coverSelection.current) return
      setCover(prepared)
      setRemoveCover(false)
      setCoverNotice(prepared.optimized
        ? `Optimized from ${formatFileSize(prepared.originalSize)} to ${formatFileSize(prepared.file.size)} (${prepared.width} × ${prepared.height}).`
        : `Ready to upload at ${formatFileSize(prepared.file.size)} (${prepared.width} × ${prepared.height}); no optimization was needed.`)
    } catch (error) {
      if (selection === coverSelection.current) setCoverError(error.message)
    } finally {
      if (selection === coverSelection.current) setIsPreparingCover(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (isSavingRef.current || isPreparingCover) return
    isSavingRef.current = true
    setIsSaving(true)
    setState((current) => ({ ...current, error: '', notice: '' }))
    const body = new FormData()
    Object.entries(form).forEach(([key, value]) => body.append(key, value))
    if (cover?.file) body.append('cover', cover.file)
    if (removeCover && editing) body.append('remove_cover', 'true')
    try {
      const result = editing ? await updatePublication(editing, body) : await createPublication(body)
      setState((current) => ({ ...current, notice: editing ? 'Draft updated.' : 'Draft created.' }))
      reset()
      setItems((current) => editing ? current.map((item) => item.id === result.id ? result : item) : [result, ...current])
    } catch (error) { setState((current) => ({ ...current, error: error.message })) }
    finally { isSavingRef.current = false; setIsSaving(false) }
  }

  async function runAction(item, action) {
    const label = action === 'archive' ? 'Archive' : action === 'publish' ? 'Publish' : action === 'unpublish' ? 'Unpublish' : action === 'pin' ? 'Pin' : 'Unpin'
    if (!window.confirm(`${label} “${item.title}”?`)) return
    try {
      const updated = await publicationAction(item.id, action)
      setItems((current) => current.map((entry) => entry.id === updated.id ? updated : entry))
      const messages = { publish: 'Publication published.', unpublish: 'Publication returned to drafts.', archive: 'Publication archived.', pin: 'Publication pinned.', unpin: 'Publication unpinned.' }
      setState((current) => ({ ...current, notice: messages[action] }))
    } catch (error) { setState((current) => ({ ...current, error: error.message })) }
  }

  const currentCoverUrl = items.find((item) => item.id === editing)?.cover_url || null

  return <>
    <div className="page-head"><div className="page-head__text"><span className="page-eyebrow">Management</span><h2 className="page-head__title">Manage publications</h2><p className="page-head__subtitle">Prepare campus updates, review drafts, and publish announcements.</p></div></div>
    {state.error && <Alert variant="error">{state.error}</Alert>}{state.notice && <Alert variant="success">{state.notice}</Alert>}
    <form className="section-card management-publication-form" onSubmit={submit}>
      <div className="section-card__header"><div><h3 className="section-card__title">{editing ? 'Edit publication' : 'Create publication'}</h3><p className="section-card__description">New items are saved as drafts until published.</p></div>{editing && <Button type="button" variant="ghost" size="sm" onClick={reset}>Cancel editing</Button>}</div>
      <div className="form-grid"><FormField id="publication-title" label="Title" name="title" required maxLength={160} value={form.title} onChange={updateField} /><FormField id="publication-summary" label="Summary" name="summary" required maxLength={400} value={form.summary} onChange={updateField} /><label className="cf-field"><span className="cf-field__label">Category</span><Select className="publication-category-select" name="category" value={form.category} onChange={updateField} required>{PUBLICATION_CATEGORIES.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</Select></label><FormField id="publication-event-date" label="Event date (optional)" name="event_date" type="date" value={form.event_date} onChange={updateField} /></div>
      <label className="cf-field" htmlFor="publication-content"><span className="cf-field__label">Full article</span><textarea id="publication-content" name="content" required maxLength={20000} rows={8} value={form.content} onChange={updateField} /></label>
      <div className="publication-cover-editor" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void selectCover(event.dataTransfer.files?.[0]) }}>
        <label className="cf-field" htmlFor="publication-cover"><span className="cf-field__label">{currentCoverUrl ? 'Select or replace cover image (optional)' : 'Cover image (optional)'}</span><span className="publication-cover-editor__hint">JPEG/JPG, PNG or WebP · original up to 25 MiB and 50 megapixels · optimized to at most 2560 px and about 2 MiB</span><input id="publication-cover" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" onChange={(event) => { void selectCover(event.target.files?.[0]); event.target.value = '' }} /></label>
        {cover && <p className="publication-cover-editor__sizes">Original: {formatFileSize(cover.originalSize)} · Upload: {formatFileSize(cover.file.size)}{cover.optimized ? ' · Optimized' : ' · Original retained'}</p>}
        {isPreparingCover && <p role="status" className="publication-cover-editor__status">Preparing image…</p>}
        {isSaving && cover && <p role="status" className="publication-cover-editor__status">Uploading cover…</p>}
        {coverNotice && !coverError && <p className="publication-cover-editor__status">{coverNotice}</p>}
        {coverError && <Alert variant="error">{coverError}</Alert>}
        {coverPreview && <PublicationCover className="management-cover-preview" src={coverPreview} alt="Prepared cover preview" />}
        {!cover && editing && currentCoverUrl && <div className="management-cover-current"><PublicationCover className="management-cover-preview" src={currentCoverUrl} alt="Current publication cover" /><div className="management-cover-actions"><Button type="button" variant="secondary" size="sm" onClick={() => { setRemoveCover(false); setCoverError('') }} disabled={!removeCover}>Keep current cover</Button><Button type="button" variant={removeCover ? 'secondary' : 'ghost'} size="sm" onClick={() => setRemoveCover((value) => !value)}><Trash2 size={14} />{removeCover ? 'Undo remove' : 'Remove cover'}</Button>{removeCover && <span>Cover will be removed when changes are saved.</span>}</div></div>}
        {!cover && editing && !currentCoverUrl && <PublicationCover className="management-cover-preview" src={null} alt="Current publication cover" />}
        {cover && <Button type="button" variant="ghost" size="sm" onClick={() => { setCover(null); setCoverNotice(''); setCoverError('') }} disabled={isSaving}><Trash2 size={14} />Remove selected image</Button>}
      </div>
      <Button type="submit" variant="primary" loading={isSaving} disabled={isSaving || isPreparingCover || Boolean(coverError)}><Plus size={15} aria-hidden="true" />{editing ? 'Save changes' : 'Save as draft'}</Button>
    </form>
    <section className="section-card"><div className="section-card__header"><div><h3 className="section-card__title">Publications</h3><p className="section-card__description">Search and filter all publication states.</p></div></div>
      <div className="management-filters"><input aria-label="Search publications" placeholder="Search title or summary" value={search} onChange={(event) => setSearch(event.target.value)} /><select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{PUBLICATION_CATEGORIES.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="">All statuses</option><option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option></select></div>
      {state.status === 'loading' ? <LoadingState message="Loading publications…" /> : state.status === 'error' ? <p role="status">Could not load publications.</p> : items.length ? <div className="management-publication-list">{items.map((item) => <article key={item.id} className="management-publication-row"><PublicationCover className="management-publication-row__cover" src={item.cover_url} alt="" /><div className="management-publication-row__copy"><span className="publication-category">{item.category} · {item.status}{item.is_pinned ? ' · pinned' : ''}</span><h4>{item.title}</h4><p>{item.summary}</p></div><div className="management-row-actions"><Button variant="secondary" size="sm" onClick={() => edit(item)} disabled={item.status === 'archived'}><SquarePen size={14} />Edit</Button>{item.status === 'draft' ? <Button variant="primary" size="sm" onClick={() => runAction(item, 'publish')}><Send size={14} />Publish</Button> : item.status === 'published' ? <Button variant="secondary" size="sm" onClick={() => runAction(item, 'unpublish')}>Unpublish</Button> : null}{item.status === 'published' && <Button variant="secondary" size="sm" onClick={() => runAction(item, item.is_pinned ? 'unpin' : 'pin')}><Pin size={14} />{item.is_pinned ? 'Unpin' : 'Pin'}</Button>}{item.status !== 'archived' && <Button variant="ghost" size="sm" onClick={() => runAction(item, 'archive')}><Archive size={14} />Archive</Button>}</div></article>)}</div> : <p className="dashboard-empty">No publications match these filters.</p>}
    </section>
  </>
}
