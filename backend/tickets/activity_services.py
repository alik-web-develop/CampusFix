from django.db import connection
from django.db.models import F

from tickets.models import Ticket, TicketActivity


def record_ticket_activity(ticket, actor, event_type, details=None):
    return TicketActivity.objects.create(
        ticket=ticket,
        actor=actor,
        event_type=event_type,
        details=details or {},
    )


def lock_ticket_for_write(ticket_id):
    """Lock a ticket for a nested mutation, including SQLite's write lock."""
    ticket = Ticket.objects.select_for_update().get(pk=ticket_id)
    if connection.vendor == 'sqlite':
        updated = Ticket.objects.filter(pk=ticket_id).update(updated_at=F('updated_at'))
        if not updated:
            raise Ticket.DoesNotExist
        ticket.refresh_from_db()
    return ticket
