import { Loader2 } from 'lucide-react'

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  const classes = [
    'cf-btn',
    `cf-btn--${variant}`,
    size === 'sm' ? 'cf-btn--sm' : '',
    fullWidth ? 'cf-btn--full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 size={15} className="cf-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}
