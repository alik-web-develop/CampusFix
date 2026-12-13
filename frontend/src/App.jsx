import { useEffect, useState } from 'react'

function App() {
  const [state, setState] = useState({
    status: 'loading',
    detail: 'Checking backend connection...',
  })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function fetchHealth() {
      try {
        const response = await fetch('/api/health/', {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        })

        const contentType = response.headers.get('content-type') || ''
        if (!contentType.includes('application/json')) {
          throw new Error(`Unexpected response format (HTTP ${response.status})`)
        }

        const data = await response.json()

        if (!response.ok) {
          throw new Error(data?.detail || `Backend returned HTTP ${response.status}`)
        }

        if (data?.status !== 'ok') {
          throw new Error('Unexpected health payload from backend')
        }

        setState({
          status: 'connected',
          detail: `API responded with status "${data.status}".`,
        })
      } catch (error) {
        if (error.name === 'AbortError') {
          return
        }
        setState({
          status: 'error',
          detail: error.message || 'Unable to reach backend API.',
        })
      }
    }

    fetchHealth()
    return () => controller.abort()
  }, [attempt])

  function handleRecheck() {
    setState({
      status: 'loading',
      detail: 'Checking backend connection...',
    })
    setAttempt((prev) => prev + 1)
  }

  const statusLabel = {
    loading: 'Checking...',
    connected: 'Connected',
    error: 'Connection error',
  }[state.status]

  return (
    <main className="health-page">
      <section className="health-card" aria-labelledby="campusfix-title">
        <p className="health-eyebrow">CampusFix · Phase 0</p>
        <h1 id="campusfix-title" className="health-title">
          System Health Check
        </h1>
        <p className="health-subtitle">
          Verifying live frontend-to-backend connectivity via <code>/api/health/</code>.
        </p>

        <div className="status-panel" role="status" aria-live="polite">
          <div className="status-row">
            <span className={`status-dot ${state.status}`} aria-hidden="true" />
            <span>{statusLabel}</span>
          </div>
          <p className="status-detail">{state.detail}</p>
        </div>

        <button
          type="button"
          className="retry-button"
          onClick={handleRecheck}
          disabled={state.status === 'loading'}
        >
          Recheck connection
        </button>
      </section>
    </main>
  )
}

export default App
