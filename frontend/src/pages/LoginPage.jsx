import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { FormField } from '../components/ui/FormField'
import { useAuth } from '../hooks/useAuth'
import { getSafeRedirectTarget } from '../utils/navigation'

export function LoginPage() {
  const { login, authError } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const registeredMessage = location.state?.registeredMessage || ''

  function validate() {
    const errors = {}
    if (!username.trim()) {
      errors.username = 'Username is required.'
    }
    if (!password) {
      errors.password = 'Password is required.'
    }
    return errors
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSubmitting) {
      return
    }

    setSubmitError('')
    const errors = validate()
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    setFieldErrors({})
    setIsSubmitting(true)
    try {
      await login({ username: username.trim(), password })
      const target = getSafeRedirectTarget(location.state?.from)
      navigate(target, { replace: true })
    } catch (error) {
      if (error.fieldErrors) {
        setFieldErrors(error.fieldErrors)
      }
      setSubmitError(error.message || 'Sign in failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section aria-labelledby="login-heading">
      <div className="auth-shell__header" style={{ marginBottom: '20px' }}>
        <h1 id="login-heading" className="auth-shell__title">
          Sign in to CampusFix
        </h1>
        <p className="auth-shell__subtitle">
          Enter your campus account credentials to continue.
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {registeredMessage && !submitError && (
          <Alert variant="success">{registeredMessage}</Alert>
        )}

        {authError && !submitError && (
          <Alert variant="error">{authError}</Alert>
        )}

        {submitError && <Alert variant="error">{submitError}</Alert>}

        <FormField
          id="login-username"
          name="username"
          label="Username"
          value={username}
          onChange={(event) => {
            setUsername(event.target.value)
            if (fieldErrors.username) {
              setFieldErrors((prev) => ({ ...prev, username: '' }))
            }
          }}
          error={fieldErrors.username}
          placeholder="e.g. alex.student"
          autoComplete="username"
          disabled={isSubmitting}
          required
        />

        <FormField
          id="login-password"
          name="password"
          type="password"
          label="Password"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value)
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: '' }))
            }
          }}
          error={fieldErrors.password}
          placeholder="Enter your password"
          autoComplete="current-password"
          disabled={isSubmitting}
          required
          showPasswordToggle
        />

        <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
          Sign in
        </Button>

        <p className="auth-form__footer">
          Don&apos;t have an account? <Link to="/register">Create account</Link>
        </p>
      </form>
    </section>
  )
}
