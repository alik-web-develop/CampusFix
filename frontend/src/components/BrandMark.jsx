export function BrandMark({ size = 24, showWordmark = true }) {
  return (
    <span className="cf-brand">
      <svg
        className="cf-brand__icon"
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill="var(--bg-elevated)" />
        <rect
          x="0.75"
          y="0.75"
          width="30.5"
          height="30.5"
          rx="7.25"
          stroke="var(--border-subtle)"
          strokeWidth="1.5"
        />
        <path
          d="M9 11.5C9 10.1193 10.1193 9 11.5 9H20.5C21.8807 9 23 10.1193 23 11.5V13.5H19.5V12.25H12.5V19.75H19.5V18.5H23V20.5C23 21.8807 21.8807 23 20.5 23H11.5C10.1193 23 9 21.8807 9 20.5V11.5Z"
          fill="var(--accent-primary-hover)"
        />
        <rect x="16" y="14.75" width="7" height="2.5" rx="1.25" fill="var(--text-primary)" />
      </svg>
      {showWordmark && <span className="cf-brand__name">CampusFix</span>}
    </span>
  )
}
