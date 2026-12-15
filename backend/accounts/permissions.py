from rest_framework.permissions import BasePermission

from tickets.models import Ticket

STAFF_GROUP_NAME = 'Staff'
ADMIN_GROUP_NAME = 'Admin'
MANAGER_GROUP_NAME = 'Manager'
TEACHER_GROUP_NAME = 'Teacher'
STUDENT_GROUP_NAME = 'Student'

ROLE_ADMIN = 'admin'
ROLE_MANAGER = 'manager'
ROLE_TECHNICIAN = 'technician'
ROLE_TEACHER = 'teacher'
ROLE_STUDENT = 'student'
ROLE_REPORTER = 'reporter'  # Legacy response value retained for old clients.

ROLE_GROUPS = {
    ROLE_MANAGER: MANAGER_GROUP_NAME,
    ROLE_TECHNICIAN: STAFF_GROUP_NAME,
    ROLE_TEACHER: TEACHER_GROUP_NAME,
    ROLE_STUDENT: STUDENT_GROUP_NAME,
}

ROLE_CAPABILITIES = {
    ROLE_ADMIN: ('admin:manage_roles', 'management:publications', 'management:technicians', 'tickets:campus', 'tickets:process', 'news:read', 'tickets:create', 'tickets:own', 'faq:read'),
    ROLE_MANAGER: ('management:publications', 'management:technicians', 'tickets:campus', 'tickets:process', 'news:read', 'tickets:create', 'tickets:own', 'faq:read'),
    ROLE_TECHNICIAN: ('tickets:campus', 'tickets:process', 'tickets:assignments', 'news:read', 'tickets:create', 'tickets:own', 'faq:read'),
    ROLE_TEACHER: ('news:read', 'tickets:create', 'tickets:own', 'faq:read'),
    ROLE_STUDENT: ('news:read', 'tickets:create', 'tickets:own', 'faq:read'),
}


def is_active_user(user):
    return bool(user and user.is_authenticated and user.is_active)


def get_user_role(user):
    """Resolve one role; contradictory group assignments fail closed."""
    if not is_active_user(user):
        return ROLE_STUDENT
    if user.is_superuser or user.groups.filter(name=ADMIN_GROUP_NAME).exists():
        return ROLE_ADMIN
    selected = [role for role, group in ROLE_GROUPS.items() if user.groups.filter(name=group).exists()]
    return selected[0] if len(selected) == 1 else ROLE_STUDENT


def get_user_capabilities(user):
    return list(ROLE_CAPABILITIES[get_user_role(user)])


def has_capability(user, capability):
    return is_active_user(user) and capability in ROLE_CAPABILITIES[get_user_role(user)]


def is_app_admin(user):
    return is_active_user(user) and (user.is_superuser or user.groups.filter(name=ADMIN_GROUP_NAME).exists())


def is_manager(user):
    return has_capability(user, 'management:technicians')


def is_technician(user):
    """Preserve Staff as the concrete technician/assignee authorization."""
    role = get_user_role(user) if is_active_user(user) else None
    return role in {ROLE_TECHNICIAN, ROLE_ADMIN} and user.groups.filter(name=STAFF_GROUP_NAME).exists()


def has_technician_role(user):
    return is_active_user(user) and get_user_role(user) == ROLE_TECHNICIAN


def can_process_tickets(user):
    return has_capability(user, 'tickets:process')


def get_visible_tickets_queryset(user, queryset=None):
    if queryset is None:
        queryset = Ticket.objects.all()
    if not is_active_user(user):
        return queryset.none()
    return queryset if has_capability(user, 'tickets:campus') else queryset.filter(author=user)


def can_view_ticket(user, ticket):
    return is_active_user(user) and (has_capability(user, 'tickets:campus') or ticket.author_id == user.pk)


def can_edit_or_delete_ticket(user, ticket):
    return is_active_user(user) and ticket.author_id == user.pk and ticket.status == Ticket.Status.OPEN


def can_update_ticket_status(user):
    return can_process_tickets(user)


class IsActiveAuthenticated(BasePermission):
    message = 'Authentication credentials were not provided.'

    def has_permission(self, request, view):
        return is_active_user(request.user)


class IsTechnician(BasePermission):
    message = 'Technician role is required for this action.'

    def has_permission(self, request, view):
        return is_technician(request.user)


class IsTicketOperator(BasePermission):
    message = 'Technician or manager capability is required for this action.'

    def has_permission(self, request, view):
        return can_process_tickets(request.user)


class IsManager(BasePermission):
    message = 'Manager or admin capability is required for this action.'

    def has_permission(self, request, view):
        return is_manager(request.user)


class IsAppAdmin(BasePermission):
    message = 'Administrator authorization is required for this action.'

    def has_permission(self, request, view):
        return is_app_admin(request.user)


class IsTechnicianObjectPermission(BasePermission):
    message = 'Technician or manager capability is required for this action.'

    def has_permission(self, request, view):
        return is_active_user(request.user)

    def has_object_permission(self, request, view, obj):
        return can_process_tickets(request.user)


class IsOwnerOfOpenTicket(BasePermission):
    message = 'Only the owner of an OPEN ticket may modify or delete it.'

    def has_permission(self, request, view):
        return is_active_user(request.user)

    def has_object_permission(self, request, view, obj):
        return can_edit_or_delete_ticket(request.user, obj)
