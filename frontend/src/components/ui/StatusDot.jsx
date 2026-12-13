export function StatusDot({ variant = 'neutral', children }) {
  return (
    <span className={`cf-badge cf-badge--${variant}`}>
      <span className="cf-badge__dot" aria-hidden="true" />
      <span>{children}</span>
    </span>
  )
}
