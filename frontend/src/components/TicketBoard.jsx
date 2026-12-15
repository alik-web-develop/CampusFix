import { Link, useLocation } from 'react-router-dom'

import { priorityVariant, statusLabel, statusVariant } from '../utils/ticketPresentation'
import { StatusDot } from './ui/StatusDot'

const COLUMNS = [
  { status: 'OPEN', title: 'Open' },
  { status: 'IN_PROGRESS', title: 'In progress' },
  { status: 'RESOLVED', title: 'Resolved' },
]

export function TicketBoard({ tickets }) {
  const location = useLocation()
  const returnState = { returnTo: { pathname: location.pathname, search: location.search } }
  return (
    <div className="ticket-board" aria-label="Tickets grouped by status">
      {COLUMNS.map((column) => {
        const columnTickets = tickets.filter((ticket) => ticket.status === column.status)
        return (
          <section className="ticket-board__column" key={column.status} aria-labelledby={`board-${column.status}`}>
            <header className="ticket-board__column-head">
              <h4 id={`board-${column.status}`}>{column.title}</h4>
              <span>{columnTickets.length}</span>
            </header>
            {columnTickets.length ? (
              <ul className="ticket-board__cards">
                {columnTickets.map((ticket) => (
                  <li key={ticket.id}>
                    <Link className="ticket-board__card" to={`/tickets/${ticket.id}`} state={returnState}>
                      <span className="ticket-board__id">#{ticket.id}</span>
                      <strong>{ticket.title}</strong>
                      <span className="ticket-board__location">{ticket.location}</span>
                      <span className="ticket-board__badges">
                        <StatusDot variant={priorityVariant(ticket.priority)}>{ticket.priority}</StatusDot>
                        <StatusDot variant={statusVariant(ticket.status)}>{statusLabel(ticket.status)}</StatusDot>
                      </span>
                      <span className="ticket-board__meta">{ticket.category.name}{ticket.assignee?.username ? ` · ${ticket.assignee.username}` : ''}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="ticket-board__empty">No tickets</p>}
          </section>
        )
      })}
    </div>
  )
}
