import { ChevronDown } from 'lucide-react'

export function Select({ className = '', children, ...props }) {
  return (
    <span className="cf-select-wrap">
      <select className={`cf-select ${className}`.trim()} {...props}>
        {children}
      </select>
      <ChevronDown className="cf-select__chevron" size={16} aria-hidden="true" />
    </span>
  )
}
