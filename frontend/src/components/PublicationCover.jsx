import { useState } from 'react'
import { CalendarDays } from 'lucide-react'

/** Renders a cover or a deliberate fallback for missing and failed image requests. */
export function PublicationCover({ src, className = '', alt = '', loading }) {
  const [failedSource, setFailedSource] = useState(null)
  const failed = failedSource === src

  if (!src || failed) {
    const message = src ? 'Cover image could not be loaded' : 'No cover image'
    return (
      <div className={`publication-cover-fallback ${className}`} role="img" aria-label={message}>
        <CalendarDays size={24} aria-hidden="true" />
        <span>{message}</span>
      </div>
    )
  }

  return <img className={className} src={src} alt={alt} loading={loading} onError={() => setFailedSource(src)} />
}
