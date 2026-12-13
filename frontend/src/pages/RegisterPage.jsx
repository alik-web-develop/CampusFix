import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { FormField } from '../components/ui/FormField'
import { useAuth } from '../hooks/useAuth'

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  function validate() {
    const errors = {}
    const trimmedUsername = username.trim()
    const trimmedEmail = email.trim()

    if (!trimmedUsername) {
      errors.username = 'Username is required.'
    }
    if (!trimmedEmail) {
      errors.email = 'Email is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.'
    }
    if (!password) {
      errors.password = 'Password is required.'
    }
    if (!confirmPassword) {
      errors.confirmPassword = 'Please confirm your password.'
    } else if (password && password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.'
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
      await register({
        username: username.trim(),
        email: email.trim(),
        password,
      })
      navigate('/login', {
        replace: true,
        state: {
          registeredMessage: 'Account created successfully. Please sign in.',
        },
      })
    } catch (error) {
      if (error.fieldErrors) {
        setFieldErrors(error.fieldErrors)
        setSubmitError('Please review the highlighted fields below.')
      } else {
        setSubmitError(error.message || 'Registration failed. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section aria-labelledby="register-heading">
      <div className="auth-shell__header" style={{ marginBottom: '20px' }}>
        <h1 id="register-heading" className="auth-shell__title">
          Create your account
        </h1>
        <p className="auth-shell__subtitle">
          Register as a campus reporter to submit and track facility issues.
        </p>
      </div>

      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {submitError && <Alert variant="error">{submitError}</Alert>}

        <FormField
          id="register-username"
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
          placeholder="Choose a username"
          autoComplete="username"
          disabled={isSubmitting}
          required
        />

        <FormField
          id="register-email"
          name="email"
          type="email"
          label="Email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: '' }))
            }
          }}
          error={fieldErrors.email}
          placeholder="name@campus.edu"
          autoComplete="email"
          disabled={isSubmitting}
          required
        />

        <FormField
          id="register-password"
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
          placeholder="At least 8 characters"
          autoComplete="new-password"
          disabled={isSubmitting}
          required
          showPasswordToggle
        />

        <FormField
          id="register-confirm-password"
          name="confirmPassword"
          type="password"
          label="Confirm password"
          value={confirmPassword}
          onChange={(event) => {
            setConfirmPassword(event.target.value)
            if (fieldErrors.confirmPassword) {
              setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }))
            }
          }}
          error={fieldErrors.confirmPassword}
          placeholder="Repeat your password"
          autoComplete="new-password"
          disabled={isSubmitting}
          required
          showPasswordToggle
        />

        <Button type="submit" variant="primary" fullWidth loading={isSubmitting}>
          Create account
        </Button>

        <p className="auth-form__footer">
          Already have an account? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </section>
  )
}
