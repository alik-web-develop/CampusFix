import { Moon, Sun } from 'lucide-react'

export function AppearanceControl({ mode, onChange }) {
  const nextMode = mode === 'dark' ? 'light' : 'dark'
  const Icon = mode === 'dark' ? Moon : Sun

  return (
    <button
      type="button"
      className="appearance-control__trigger"
      aria-label={`Switch to ${nextMode} mode`}
      title={`Switch to ${nextMode} mode`}
      onClick={() => onChange(nextMode)}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}
