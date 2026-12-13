import { ArrowLeft } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'

export function TicketPlaceholderPage({ title, description }) {
  const { id } = useParams()

  return (
    <>
      <div className="page-head">
        <div className="page-head__text">
          <h2 className="page-head__title">
            {id ? `${title} #${id}` : title}
          </h2>
          <p className="page-head__subtitle">Phase 4 route shell placeholder</p>
        </div>
      </div>

      <section className="section-card">
        <div className="placeholder-box">
          <p className="placeholder-box__title">Scheduled for Phase 5</p>
          <p className="placeholder-box__desc">{description}</p>
          <Link to="/dashboard" className="cf-btn cf-btn--secondary cf-btn--sm">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Overview</span>
          </Link>
        </div>
      </section>
    </>
  )
}
