import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

export function FormField({
  id,
  name,
  label,
  type = 'text',
  value,
  onChange,
  error = '',
  placeholder = '',
  autoComplete,
  disabled = false,
  required = false,
  maxLength,
  showPasswordToggle = false,
}) {
  const [passwordVisible, setPasswordVisible] = useState(false)
  const isPasswordField = type === 'password' && showPasswordToggle
  const effectiveType = isPasswordField && passwordVisible ? 'text' : type
  const errorId = error ? `${id}-error` : undefined

  return (
    <div className="cf-field">
      <label className="cf-field__label" htmlFor={id}>
        {label}
      </label>
      <div className="cf-field__control">
        <input
          id={id}
          name={name || id}
          type={effectiveType}
          className={[
            'cf-field__input',
            isPasswordField ? 'cf-field__input--has-toggle' : '',
            error ? 'cf-field__input--invalid' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          required={required}
          maxLength={maxLength}
          aria-invalid={Boolean(error)}
          aria-describedby={errorId}
        />
        {isPasswordField && (
          <button
            type="button"
            className="cf-field__toggle"
            onClick={() => setPasswordVisible((prev) => !prev)}
            aria-label={passwordVisible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={passwordVisible}
            disabled={disabled}
          >
            {passwordVisible ? (
              <EyeOff size={16} aria-hidden="true" />
            ) : (
              <Eye size={16} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} className="cf-field__error">
          {error}
        </p>
      )}
    </div>
  )
}
