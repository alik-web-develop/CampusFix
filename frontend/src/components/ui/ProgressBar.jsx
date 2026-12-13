export function ProgressBar({ value, max = 100, label }) {
  const determinate = Number.isFinite(value) && Number.isFinite(max) && max > 0
  const progress = determinate ? Math.min(100, Math.max(0, (value / max) * 100)) : null

  return (
    <div
      className={`cf-progress ${determinate ? 'cf-progress--determinate' : 'cf-progress--indeterminate'}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={determinate ? 0 : undefined}
      aria-valuemax={determinate ? max : undefined}
      aria-valuenow={determinate ? value : undefined}
      aria-valuetext={determinate ? label : undefined}
    >
      {determinate && <span className="cf-progress__fill" style={{ width: `${progress}%` }} />}
    </div>
  )
}
