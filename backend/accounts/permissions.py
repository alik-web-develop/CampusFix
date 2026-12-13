from rest_framework.permissions import BasePermission

from tickets.models import Ticket

STAFF_GROUP_NAME = 'Staff'
ROLE_REPORTER = 'reporter'
ROLE_TECHNICIAN = 'technician'


def is_technician(user):
    """
    Return True only for active, authenticated users in the 'Staff' group.

    Django's built-in is_staff and is_superuser flags control admin access
    and do not implicitly grant the CampusFix technician role.
    """
    if not user or not user.is_authenticated or not user.is_active:
        return False
    return user.groups.filter(name=STAFF_GROUP_NAME).exists()


def get_user_role(user):
    """Resolve the application role string ('technician' or 'reporter')."""
    if is_technician(user):
        return ROLE_TECHNICIAN
    return ROLE_REPORTER


def get_visible_tickets_queryset(user, queryset=None):
    """
    Return tickets visible to the given user:
    - Anonymous or inactive users: none.
    - Technicians (Staff group): all tickets.
    - Ordinary reporters: only their own tickets.
    """
    if queryset is None:
        queryset = Ticket.objects.all()

    if not user or not user.is_authenticated or not user.is_active:
        return queryset.none()

    if is_technician(user):
        return queryset

    return queryset.filter(author=user)


def can_view_ticket(user, ticket):
    """Return True if the user may view the given ticket."""
    if not user or not user.is_authenticated or not user.is_active:
        return False
    return is_technician(user) or ticket.author_id == user.pk


def can_edit_or_delete_ticket(user, ticket):
    """Return True only if an active owner accesses their own OPEN ticket."""
    if not user or not user.is_authenticated or not user.is_active:
        return False
    return ticket.author_id == user.pk and ticket.status == Ticket.Status.OPEN


def can_update_ticket_status(user):
    """Return True only for active technicians."""
    return is_technician(user)


class IsActiveAuthenticated(BasePermission):
    """Allow access only to authenticated, active users."""

    message = 'Authentication credentials were not provided.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active)


class IsTechnician(BasePermission):
    """DRF permission allowing access only to active Staff-group technicians."""

    message = 'Technician role is required for this action.'

    def has_permission(self, request, view):
        return is_technician(request.user)


class IsTechnicianObjectPermission(BasePermission):
    """
    Object-level technician check so get_object() runs on the scoped queryset
    first and returns 404 for tickets hidden from the caller.
    """

    message = 'Technician role is required for this action.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active)

    def has_object_permission(self, request, view, obj):
        return is_technician(request.user)


class IsOwnerOfOpenTicket(BasePermission):
    """Allow content modification/deletion only by the owner of an OPEN ticket."""

    message = 'Only the owner of an OPEN ticket may modify or delete it.'

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active)

    def has_object_permission(self, request, view, obj):
        return can_edit_or_delete_ticket(request.user, obj)
