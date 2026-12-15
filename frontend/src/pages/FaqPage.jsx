import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import { Link } from 'react-router-dom'

import { AmbientBackground } from '../components/AmbientBackground'
import { Button } from '../components/ui/Button'
import { FAQ_CATEGORIES, FAQ_ITEMS } from '../data/faqItems'

export function FaqPage() {
  const [query, setQuery] = useState('')
  const [selectedTopic, setSelectedTopic] = useState('All topics')
  const normalizedQuery = query.trim().toLowerCase()
  const visibleItems = useMemo(() => FAQ_ITEMS.filter((item) => {
    const inTopic = selectedTopic === 'All topics' || item.category === selectedTopic
    const searchableText = [item.question, item.answer, ...(item.keywords || [])].join(' ').toLowerCase()
    return inTopic && (!normalizedQuery || searchableText.includes(normalizedQuery))
  }), [normalizedQuery, selectedTopic])

  function clearFilters() {
    setQuery('')
    setSelectedTopic('All topics')
  }

  return (
    <>
      <section className="page-head faq-hero" aria-labelledby="faq-title">
        <AmbientBackground variant="header" />
        <div className="page-head__text faq-hero__content">
          <span className="page-eyebrow">CampusFix / Help Center</span>
          <h2 className="page-head__title" id="faq-title">How can we help you?</h2>
          <p className="page-head__subtitle">Find answers about reporting campus issues and following their progress.</p>
        </div>
      </section>

      <section className="faq-content" aria-label="Frequently asked questions">
        <div className="faq-search">
          <Search size={19} aria-hidden="true" />
          <label className="visually-hidden" htmlFor="faq-search-input">Search questions and answers</label>
          <input
            id="faq-search-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search help topics..."
            autoComplete="off"
          />
          {query && <button type="button" onClick={() => setQuery('')} aria-label="Clear search"><X size={17} aria-hidden="true" /></button>}
        </div>

        <div className="faq-topics" role="group" aria-label="Filter by topic">
          {['All topics', ...FAQ_CATEGORIES].map((topic) => (
            <button
              key={topic}
              type="button"
              className="faq-topic"
              aria-pressed={selectedTopic === topic}
              onClick={() => setSelectedTopic(topic)}
            >
              {topic}
            </button>
          ))}
        </div>

        <p className="faq-result-count" role="status" aria-live="polite">
          {visibleItems.length} {visibleItems.length === 1 ? 'question' : 'questions'}
          {selectedTopic !== 'All topics' ? ` in ${selectedTopic}` : ''}
          {normalizedQuery ? ' matching your search' : ''}
        </p>

        {visibleItems.length ? (
          <div className="faq-list">
            {visibleItems.map((item) => (
              <details className="faq-item" key={item.id}>
                <summary>{item.question}<span className="faq-item__indicator" aria-hidden="true" /></summary>
                <p>{item.answer}</p>
              </details>
            ))}
          </div>
        ) : (
          <div className="faq-empty" role="status">
            <h3>No matching questions</h3>
            <p>Try another search or choose a different topic.</p>
            <Button variant="secondary" size="sm" onClick={clearFilters}>Clear filters</Button>
          </div>
        )}
      </section>

      <section className="faq-support" aria-labelledby="faq-support-title">
        <div><h3 id="faq-support-title">Still having a technical issue?</h3><p>Create a ticket with the details, or check a request you already submitted.</p></div>
        <div className="faq-support__actions">
          <Link to="/tickets/new" className="cf-btn cf-btn--primary">Create ticket</Link>
          <Link to="/tickets" className="cf-btn cf-btn--secondary">My tickets</Link>
        </div>
      </section>
    </>
  )
}
