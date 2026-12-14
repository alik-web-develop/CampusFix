import { useEffect, useRef, useState } from 'react'
import { ImagePlus, LoaderCircle, X } from 'lucide-react'

import { newIdempotencyKey } from '../../utils/ticketDrafts'
import { formatFileSize, IMAGE_LIMITS, prepareImageFile } from '../../utils/imageProcessing'

function Preview({ entry, onRemove, disabled }) {
  const [url, setUrl] = useState('')
  const file = entry.file

  useEffect(() => {
    let disposed = false
    const nextUrl = URL.createObjectURL(file)
    Promise.resolve().then(() => { if (!disposed) setUrl(nextUrl) })
    return () => { disposed = true; URL.revokeObjectURL(nextUrl) }
  }, [file])

  return (
    <div className="attachment-pick">
      <img src={url} alt={`Preview of ${entry.originalName}`} />
      <div className="attachment-pick__info">
        <span title={entry.originalName}>{entry.originalName}</span>
          <small>Original {formatFileSize(entry.originalSize)} · upload {formatFileSize(file.size)}</small>
      </div>
      <button type="button" onClick={onRemove} disabled={disabled} aria-label={`Remove ${entry.originalName}`}><X size={14} aria-hidden="true" /></button>
    </div>
  )
}

function asEntry(value) {
  if (value instanceof File) {
    return {
      file: value,
      originalName: value.name,
      originalSize: value.size,
      optimized: false,
      uploadId: newIdempotencyKey(),
      uploadState: 'pending',
      error: '',
    }
  }
  return value
}

export function AttachmentDropzone({ files, setFiles, disabled = false, maxFiles = 5, onFilesQueued, onProcessingChange }) {
  const input = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [errors, setErrors] = useState([])
  const entries = files.map(asEntry)

  async function addFiles(list) {
    if (processing || disabled) return
    setErrors([])
    setProcessing(true)
    onProcessingChange?.(true)
    const validationErrors = []
    const queued = []
    try {
      for (const file of Array.from(list || [])) {
        const duplicate = entries.some((entry) => entry.originalName === file.name && entry.originalSize === file.size && entry.file.lastModified === file.lastModified)
          || queued.some((entry) => entry.originalName === file.name && entry.originalSize === file.size && entry.file.lastModified === file.lastModified)
        if (duplicate) continue
        if (entries.length + queued.length >= maxFiles) {
          validationErrors.push({ name: file.name, message: `A ticket can contain at most ${maxFiles} images.` })
          break
        }
        queued.push({ file, originalName: file.name, originalSize: file.size, optimized: false, uploadId: newIdempotencyKey(), uploadState: 'optimizing', error: '' })
      }
      if (!queued.length) return
      let working = [...entries, ...queued]
      setFiles(working)
      try { await onFilesQueued?.(working) } catch { /* Parent reports storage failure; local validation can still finish. */ }
      for (const queuedEntry of queued) {
        try {
          const prepared = await prepareImageFile(queuedEntry.file)
          working = working.map((entry) => entry.uploadId === queuedEntry.uploadId
            ? { ...entry, ...prepared, uploadId: queuedEntry.uploadId, uploadState: 'pending', error: '' }
            : entry)
        } catch (error) {
          validationErrors.push({ name: queuedEntry.originalName, message: error.message || 'This image could not be validated.' })
          working = working.filter((entry) => entry.uploadId !== queuedEntry.uploadId)
        }
        setFiles(working)
      }
      setErrors(validationErrors)
    } finally {
      setProcessing(false)
      onProcessingChange?.(false)
      if (input.current) input.current.value = ''
    }
  }

  function removeEntry(index) {
    setFiles(entries.filter((_, entryIndex) => entryIndex !== index))
  }

  return (
    <div className="attachment-picker">
      <button
        type="button"
        className={`attachment-dropzone ${dragging ? 'attachment-dropzone--active' : ''}`}
        disabled={disabled || processing || entries.length >= maxFiles}
        onClick={() => input.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); void addFiles(event.dataTransfer.files) }}
        aria-describedby="attachment-hint"
      >
        <ImagePlus size={20} aria-hidden="true" />
        <span>Drop images here or browse</span>
        <small id="attachment-hint">Static JPEG, PNG, WebP · max 5 MiB · 4096 px per side · 16 megapixels · {Math.max(0, maxFiles - entries.length)} slots</small>
      </button>
      <input ref={input} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => void addFiles(event.target.files)} disabled={disabled || processing} />
      {processing && <p className="attachment-processing" role="status" aria-live="polite"><LoaderCircle size={16} className="cf-spin" aria-hidden="true" /> Optimizing images…</p>}
      {errors.length > 0 && <ul className="attachment-validation-errors" role="alert">{errors.map((error, index) => <li key={`${error.name}-${index}`}><strong>{error.name}</strong><span>{error.message}</span></li>)}</ul>}
      {entries.length > 0 && <div className="attachment-picks">{entries.map((entry, index) => <Preview key={entry.uploadId || `${entry.originalName}-${entry.file.lastModified}-${index}`} entry={entry} disabled={disabled || processing} onRemove={() => removeEntry(index)} />)}</div>}
      <p className="attachment-validation-note">Oversized static images are resized and compressed while preserving orientation and transparency. Animated or unsupported files are rejected.</p>
    </div>
  )
}
