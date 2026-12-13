import { Loader2 } from 'lucide-react'

export function LoadingState({ message = 'Loading...', fullScreen = false }) {
  return (
    <div
      className={`cf-loading ${fullScreen ? 'cf-loading--fullscreen' : ''}`}
      role="status"
      aria-live="polite"
    >
      <Loader2 size={18} className="cf-spin" aria-hidden="true" />
      <span>{message}</span>
    </div>
  )
}
