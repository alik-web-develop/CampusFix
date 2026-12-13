import { Link } from 'react-router-dom'

import { formatTicketDate, priorityVariant, statusLabel, statusVariant } from '../utils/ticketPresentation'
import { StatusDot } from './ui/StatusDot'

export function TicketTable({ tickets, isTechnician = false, emptyMessage = 'No tickets match these filters.' }) {
  if (tickets.length === 0) return <p className="ticket-empty">{emptyMessage}</p>

  return (
    <div className="table-scroll" role="region" aria-label="Tickets" tabIndex="0">
      <table className="ticket-table">
        <thead><tr><th scope="col">Ticket</th>{isTechnician && <th scope="col">Reporter</th>}<th scope="col">Category</th><th scope="col">Status</th><th scope="col">Priority</th><th scope="col">Created</th><th scope="col"><span className="visually-hidden">Action</span></th></tr></thead>
        <tbody>{tickets.map((ticket) => <tr key={ticket.id}>
          <td><Link className="ticket-table__title" to={`/tickets/${ticket.id}`}>{ticket.title}</Link><span className="ticket-table__location">{ticket.location}</span></td>
          {isTechnician && <td>{ticket.author.username}</td>}
          <td>{ticket.category.name}</td>
          <td><StatusDot variant={statusVariant(ticket.status)}>{statusLabel(ticket.status)}</StatusDot></td>
          <td><StatusDot variant={priorityVariant(ticket.priority)}>{ticket.priority}</StatusDot></td>
          <td>{formatTicketDate(ticket.created_at)}</td>
          <td><Link className="ticket-table__action" to={`/tickets/${ticket.id}`}>View</Link></td>
        </tr>)}</tbody>
      </table>
    </div>
  )
}
