import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react'

const ICONS = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
  warning: TriangleAlert,
}

export function Alert({ variant = 'error', children }) {
  if (!children) {
    return null
  }

  const Icon = ICONS[variant] || AlertCircle
  const role = variant === 'error' ? 'alert' : 'status'

  return (
    <div className={`cf-alert cf-alert--${variant}`} role={role}>
      <Icon size={16} className="cf-alert__icon" aria-hidden="true" />
      <div className="cf-alert__body">{children}</div>
    </div>
  )
}
