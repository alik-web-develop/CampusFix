import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, Plus } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'

import { fetchPublications, PUBLICATION_CATEGORIES } from '../api/publications'
import { Alert } from '../components/ui/Alert'
import { LoadingState } from '../components/ui/LoadingState'
import { PublicationCover } from '../components/PublicationCover'

function formatDate(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
}

function categoryLabel(category) {
  return PUBLICATION_CATEGORIES.find((option) => option.value === category)?.label || 'Campus update'
}

function publicationDate(item) {
  return item.published_at || item.created_at
}

export function HomePage() {
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const category = searchParams.get('category') || ''
  const [state, setState] = useState({ status: 'loading', items: [], error: '' })

  useEffect(() => {
    const controller = new AbortController()
    fetchPublications({}, controller.signal)
      .then((items) => setState({ status: 'ready', items, error: '' }))
      .catch((error) => { if (error.name !== 'AbortError') setState({ status: 'error', items: [], error: error.message }) })
    return () => controller.abort()
  }, [])

  const items = useMemo(() => category ? state.items.filter((item) => item.category === category) : state.items, [category, state.items])
  const featured = items.find((item) => item.is_pinned) || items[0]
  const recent = items.filter((item) => item.id !== featured?.id)
  const latest = recent.slice(0, 4)
  const feed = recent.slice(4)
  const returnState = { returnTo: { pathname: location.pathname, search: location.search } }

  function selectCategory(value) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current)
      if (value) next.set('category', value)
      else next.delete('category')
      return next
    }, { replace: true })
  }

  return (
    <div className="home-editorial">
      <header className="home-news-header">
        <div className="home-news-header__copy">
          <span className="page-eyebrow">CampusFix · Campus life</span>
          <h1>Campus news</h1>
          <p>Events, improvements and announcements from across campus.</p>
        </div>
        <div className="home-news-header__actions">
          <Link to="/tickets/new" className="cf-btn cf-btn--primary"><Plus size={16} aria-hidden="true" />Report an issue</Link>
          <Link to="/tickets" className="home-news-header__tickets">My tickets <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
      </header>

      <section className="home-news" aria-labelledby="campus-news-title">
        <div className="home-news__heading">
          <h2 id="campus-news-title">Latest from campus</h2>
          <span>{category ? categoryLabel(category) : 'Stories and notices'}</span>
        </div>
        <div className="home-categories" role="group" aria-label="Filter news by category">
          <button type="button" aria-pressed={!category} onClick={() => selectCategory('')}>All</button>
          {PUBLICATION_CATEGORIES.map((option) => <button type="button" key={option.value} aria-pressed={category === option.value} onClick={() => selectCategory(option.value)}>{option.label}</button>)}
        </div>

        {state.status === 'loading' && <LoadingState message="Loading campus news…" />}
        {state.status === 'error' && <Alert variant="error">Could not load campus news: {state.error}</Alert>}
        {state.status === 'ready' && !items.length && <div className="home-news-empty"><CalendarDays size={22} aria-hidden="true" /><h3>No stories in this category yet</h3><p>Choose another category or return to all campus updates.</p></div>}

        {state.status === 'ready' && featured && (
          <div className={`home-editorial-layout${latest.length ? '' : ' home-editorial-layout--solo'}`}>
            <Link className="news-featured" to={`/news/${featured.id}`} state={returnState} aria-label={`Read ${featured.title}`}>
              <PublicationCover className="news-featured__cover" src={featured.cover_url} alt="" />
              <div className="news-featured__body">
                <span className="publication-category">{categoryLabel(featured.category)}{featured.is_pinned ? ' · Featured' : ''}</span>
                <h3>{featured.title}</h3>
                <p>{featured.summary}</p>
                <time dateTime={publicationDate(featured)}>{formatDate(publicationDate(featured))}</time>
              </div>
            </Link>

            {latest.length > 0 && <section className="news-latest" aria-labelledby="news-latest-title">
              <div className="news-latest__heading"><h3 id="news-latest-title">Latest news</h3><span>{latest.length} {latest.length === 1 ? 'story' : 'stories'}</span></div>
              <div className="news-preview-list">
                {latest.map((item) => <Link className="news-preview" key={item.id} to={`/news/${item.id}`} state={returnState} aria-label={`Read ${item.title}`}>
                  <PublicationCover className="news-preview__cover" src={item.cover_url} alt="" loading="lazy" />
                  <span className="news-preview__copy"><span className="publication-category">{categoryLabel(item.category)}</span><strong>{item.title}</strong><time dateTime={publicationDate(item)}>{formatDate(publicationDate(item))}</time></span>
                </Link>)}
              </div>
            </section>}
          </div>
        )}

        {state.status === 'ready' && feed.length > 0 && <section className="news-feed" aria-labelledby="news-feed-title">
          <div className="news-feed__heading"><h3 id="news-feed-title">More campus stories</h3><span>{feed.length} {feed.length === 1 ? 'story' : 'stories'}</span></div>
          <div className="news-feed__list">
            {feed.map((item) => <Link className="news-feed-item" key={item.id} to={`/news/${item.id}`} state={returnState} aria-label={`Read ${item.title}`}>
              <PublicationCover className="news-feed-item__cover" src={item.cover_url} alt="" loading="lazy" />
              <span className="news-feed-item__copy"><span className="publication-category">{categoryLabel(item.category)}</span><strong>{item.title}</strong><span className="news-feed-item__summary">{item.summary}</span><time dateTime={publicationDate(item)}>{formatDate(publicationDate(item))}</time></span>
              <ArrowRight className="news-feed-item__arrow" size={18} aria-hidden="true" />
            </Link>)}
          </div>
        </section>}
      </section>
    </div>
  )
}
