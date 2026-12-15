import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, CalendarDays } from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { fetchPublication, fetchPublications, PUBLICATION_CATEGORIES } from '../api/publications'
import { Alert } from '../components/ui/Alert'
import { LoadingState } from '../components/ui/LoadingState'
import { PublicationCover } from '../components/PublicationCover'

function categoryLabel(category) {
  return PUBLICATION_CATEGORIES.find((option) => option.value === category)?.label || 'Campus update'
}

function formatDate(value, style = 'long') {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: style }).format(new Date(value))
}

function publishedDate(item) {
  return item.published_at || item.created_at
}

export function PublicationPage() {
  const { id } = useParams()
  const location = useLocation()
  const [state, setState] = useState({ status: 'loading', item: null, error: '', requestedId: null })
  const [relatedState, setRelatedState] = useState({ status: 'idle', itemId: null, items: [], error: '' })

  useEffect(() => {
    const controller = new AbortController()
    fetchPublication(id, controller.signal)
      .then((item) => setState({ status: 'ready', item, error: '', requestedId: id }))
      .catch((error) => { if (error.name !== 'AbortError') setState({ status: 'error', item: null, error: error.message, requestedId: id }) })
    return () => controller.abort()
  }, [id])

  useEffect(() => {
    const item = state.item
    if (state.status !== 'ready' || !item || String(item.id) !== String(id)) return undefined
    const controller = new AbortController()
    fetchPublications({}, controller.signal)
      .then((items) => {
        const candidates = items.filter((candidate) => String(candidate.id) !== String(item.id))
        const sameCategory = candidates.filter((candidate) => candidate.category === item.category)
        const otherCategories = candidates.filter((candidate) => candidate.category !== item.category)
        setRelatedState({ status: 'ready', itemId: String(item.id), items: [...sameCategory, ...otherCategories].slice(0, 4), error: '' })
      })
      .catch((error) => { if (error.name !== 'AbortError') setRelatedState({ status: 'error', itemId: String(item.id), items: [], error: error.message }) })
    return () => controller.abort()
  }, [id, state.status, state.item])

  if (state.requestedId !== id || state.status === 'loading' || state.item && String(state.item.id) !== String(id)) return <LoadingState message="Loading article…" />
  if (state.status === 'error') return <section className="section-card"><Alert variant="error">Could not load this article: {state.error}</Alert><Link to="/home" className="text-link"><ArrowLeft size={15} />Back to Home</Link></section>

  const item = state.item
  const relatedIsCurrent = relatedState.itemId === String(item.id)
  const hasRelated = relatedIsCurrent && relatedState.items.length > 0
  const requestedHome = location.state?.returnTo
  const homeTarget = requestedHome?.pathname === '/home' && typeof requestedHome.search === 'string'
    ? requestedHome
    : { pathname: '/home', search: '' }
  return <article className="publication-detail">
    <header className="publication-detail__header">
      <span className="publication-category">{categoryLabel(item.category)}</span>
      <h1>{item.title}</h1>
      <p className="publication-detail__summary">{item.summary}</p>
      <div className="publication-detail__meta">
        <span>By {item.author.username}</span>
        <time dateTime={publishedDate(item)}>{formatDate(publishedDate(item))}</time>
        {item.event_date && <span><CalendarDays size={15} aria-hidden="true" />Event date: {formatDate(`${item.event_date}T00:00:00`)}</span>}
      </div>
    </header>

    <div className={`publication-detail__workspace${hasRelated ? '' : ' publication-detail__workspace--solo'}`}>
      <div className="publication-detail__main">
        <PublicationCover className="publication-detail__cover" src={item.cover_url} alt={item.cover_url ? `Cover image for ${item.title}` : ''} />
        <div className="publication-detail__content">{item.content.split(/\r?\n/).map((paragraph, index) => paragraph.trim() ? <p key={index}>{paragraph}</p> : <br key={index} />)}</div>
        {!relatedIsCurrent && <p className="publication-related__status" role="status">Loading related campus news…</p>}
        {relatedIsCurrent && relatedState.status === 'error' && <p className="publication-related__status" role="status">Related news is temporarily unavailable.</p>}
      </div>

      {hasRelated && <aside className="publication-related" aria-labelledby="publication-related-title">
        <h2 id="publication-related-title">Related campus news</h2>
        <div className="publication-related__list">
          {relatedState.items.map((related) => <Link className="publication-related__item" key={related.id} to={`/news/${related.id}`} state={{ returnTo: homeTarget }} aria-label={`Read ${related.title}`}>
            <PublicationCover className="publication-related__cover" src={related.cover_url} alt="" loading="lazy" />
            <span className="publication-related__copy"><span className="publication-category">{categoryLabel(related.category)}</span><strong>{related.title}</strong><time dateTime={publishedDate(related)}>{formatDate(publishedDate(related), 'medium')}</time></span>
          </Link>)}
        </div>
        <Link className="publication-related__all" to={homeTarget}>View all news <ArrowRight size={15} aria-hidden="true" /></Link>
      </aside>}
    </div>
  </article>
}
