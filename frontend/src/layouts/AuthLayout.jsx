import { CheckCircle2, ClipboardList, Wrench } from 'lucide-react'
import { Outlet } from 'react-router-dom'

import { BrandMark } from '../components/BrandMark'
import { StatusDot } from '../components/ui/StatusDot'

export function AuthLayout() {
  return (
    <div className="auth-shell">
      <main className="auth-shell__form-pane">
        <div className="auth-shell__form-inner">
          <BrandMark size={26} />
          <Outlet />
        </div>
      </main>

      <aside className="auth-shell__visual-pane" aria-label="CampusFix workflow overview">
        <div className="auth-preview">
          <p className="auth-preview__eyebrow">Campus Maintenance Workflow</p>
          <h2 className="auth-preview__heading">
            Track facility issues from report to resolution.
          </h2>
          <p className="auth-preview__copy">
            Students and faculty submit room and equipment issues. Technicians triage
            priorities and drive each request through a clear server-enforced lifecycle.
          </p>

          <div className="auth-preview__steps">
            <div className="auth-preview__step">
              <ClipboardList size={18} color="var(--semantic-warning)" aria-hidden="true" />
              <div className="auth-preview__step-body">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="auth-preview__step-title">1. Report submitted</span>
                  <StatusDot variant="warning">OPEN</StatusDot>
                </div>
                <span className="auth-preview__step-desc">
                  Reporter logs room, category, and issue details.
                </span>
              </div>
            </div>

            <div className="auth-preview__step">
              <Wrench size={18} color="var(--semantic-info)" aria-hidden="true" />
              <div className="auth-preview__step-body">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="auth-preview__step-title">2. Technician triage</span>
                  <StatusDot variant="primary">IN_PROGRESS</StatusDot>
                </div>
                <span className="auth-preview__step-desc">
                  Staff assigns priority and begins repair work.
                </span>
              </div>
            </div>

            <div className="auth-preview__step">
              <CheckCircle2 size={18} color="var(--semantic-success)" aria-hidden="true" />
              <div className="auth-preview__step-body">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span className="auth-preview__step-title">3. Verified fix</span>
                  <StatusDot variant="success">RESOLVED</StatusDot>
                </div>
                <span className="auth-preview__step-desc">
                  Status updates persist and reflect in live stats.
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  )
}
