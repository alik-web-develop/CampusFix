import { Link } from 'react-router-dom'

import { BrandMark } from '../components/BrandMark'
import { useAuth } from '../hooks/useAuth'

export function NotFoundPage() {
  const { isAuthenticated } = useAuth()

  return (
    <main className="recovery-screen">
      <section className="cf-card recovery-screen__card" aria-labelledby="not-found-title">
        <BrandMark />
        <h1 id="not-found-title" className="recovery-screen__title">
          Page not found
        </h1>
        <p className="auth-shell__subtitle">
          The page you requested does not exist or has moved.
        </p>
        <div>
          <Link
            to={isAuthenticated ? '/dashboard' : '/login'}
            className="cf-btn cf-btn--primary"
          >
            {isAuthenticated ? 'Return to Dashboard' : 'Go to Sign in'}
          </Link>
        </div>
      </section>
    </main>
  )
}
