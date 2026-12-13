import { useEffect, useRef, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_BYTES = 5 * 1024 * 1024

function Preview({ file, onRemove, disabled }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let disposed = false
    const nextUrl = URL.createObjectURL(file)
    Promise.resolve().then(() => { if (!disposed) setUrl(nextUrl) })
    return () => { disposed = true; URL.revokeObjectURL(nextUrl) }
  }, [file])
  return <div className="attachment-pick"><img src={url} alt={`Preview of ${file.name}`} /><span title={file.name}>{file.name}</span><button type="button" onClick={onRemove} disabled={disabled} aria-label={`Remove ${file.name}`}><X size={14} /></button></div>
}

export function AttachmentDropzone({ files, setFiles, disabled = false, maxFiles = 5 }) {
  const input = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  function addFiles(list) {
    setError('')
    const accepted = []
    for (const file of Array.from(list || [])) {
      if (!ALLOWED_TYPES.has(file.type)) { setError('Choose JPEG, PNG, or WebP images.'); continue }
      if (file.size > MAX_BYTES || file.size === 0) { setError('Each image must be smaller than 5 MiB.'); continue }
      if (files.length + accepted.length >= maxFiles) { setError(`A ticket can contain at most ${maxFiles} images.`); break }
      if (!files.some((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified) && !accepted.some((item) => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified)) accepted.push(file)
    }
    if (accepted.length) setFiles((current) => [...current, ...accepted])
    if (input.current) input.current.value = ''
  }

  return <div className="attachment-picker">
    <button type="button" className={`attachment-dropzone ${dragging ? 'attachment-dropzone--active' : ''}`} disabled={disabled || files.length >= maxFiles} onClick={() => input.current?.click()} onDragOver={(event) => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) }} aria-describedby="attachment-hint">
      <ImagePlus size={20} aria-hidden="true" /><span>Drop images here or browse</span><small id="attachment-hint">JPEG, PNG, WebP · up to 5 MiB each · {maxFiles - files.length} remaining</small>
    </button>
    <input ref={input} className="visually-hidden" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => addFiles(event.target.files)} disabled={disabled} />
    {error && <p className="cf-field__error" role="alert">{error}</p>}
    {files.length > 0 && <div className="attachment-picks">{files.map((file, index) => <Preview key={`${file.name}-${file.lastModified}-${index}`} file={file} disabled={disabled} onRemove={() => setFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))} />)}</div>}
  </div>
}
