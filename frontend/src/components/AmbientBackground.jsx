const VARIANT_CIRCLES = {
  sidebar: [380, 300, 220, 140],
  header: [255, 200, 145, 92],
  compact: [170, 132, 94, 58],
}

export function AmbientBackground({ variant = 'compact', className = '' }) {
  const circles = VARIANT_CIRCLES[variant] || VARIANT_CIRCLES.compact

  return (
    <span
      className={`ambient-background ambient-background--${variant} ${className}`.trim()}
      aria-hidden="true"
    >
      <svg viewBox="0 0 250 410" preserveAspectRatio="xMinYMax slice" focusable="false">
        {circles.map((radius, index) => (
          <circle
            key={radius}
            cx="-40"
            cy="440"
            r={radius}
            className={`ambient-background__layer ambient-background__layer--${index + 1}`}
          />
        ))}
      </svg>
    </span>
  )
}
