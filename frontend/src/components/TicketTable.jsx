import { Link, useLocation } from 'react-router-dom'
import { Inbox } from 'lucide-react'

import { formatTicketDate, priorityVariant, statusLabel, statusVariant } from '../utils/ticketPresentation'
import { StatusDot } from './ui/StatusDot'

export function TicketTable({ tickets, isTechnician = false, emptyMessage = 'No tickets match these filters.' }) {
  const location = useLocation()
  const returnState = { returnTo: { pathname: location.pathname, search: location.search } }
  if (tickets.length === 0) return <div className="ticket-empty" role="status"><span className="ticket-empty__icon"><Inbox size={19} aria-hidden="true" /></span><p>{emptyMessage}</p></div>

  return (
    <div className="table-scroll" role="region" aria-label="Tickets" tabIndex="0">
      <table className="ticket-table">
        <thead><tr><th scope="col">Ticket</th>{isTechnician && <><th scope="col">Reporter</th><th scope="col">Assignee</th></>}<th scope="col">Category</th><th scope="col">Status</th><th scope="col">Priority</th><th scope="col">Created</th><th scope="col"><span className="visually-hidden">Action</span></th></tr></thead>
        <tbody>{tickets.map((ticket) => <tr key={ticket.id}>
          <td className="ticket-table__main"><Link className="ticket-table__row-link" to={`/tickets/${ticket.id}`} state={returnState} aria-label={`Open ${ticket.title}, ticket ${ticket.id}`}><strong>{ticket.title}</strong><span className="ticket-table__location">#{ticket.id} · {ticket.location}</span></Link></td>
          {isTechnician && <td>{ticket.author.username}</td>}
          {isTechnician && <td>{ticket.assignee?.username || <span className="ticket-table__unassigned">Unassigned</span>}</td>}
          <td>{ticket.category.name}</td>
          <td><StatusDot variant={statusVariant(ticket.status)}>{statusLabel(ticket.status)}</StatusDot></td>
          <td><StatusDot variant={priorityVariant(ticket.priority)}>{ticket.priority}</StatusDot></td>
          <td>{formatTicketDate(ticket.created_at)}</td>
          <td><Link className="ticket-table__action" to={`/tickets/${ticket.id}`} state={returnState}>View</Link></td>
        </tr>)}</tbody>
      </table>
    </div>
  )
}
