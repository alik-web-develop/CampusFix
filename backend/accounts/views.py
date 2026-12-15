import json
from django.utils.decorators import method_decorator
from collections.abc import Mapping

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.models import Group
from django.db import IntegrityError, transaction
from django.http import HttpResponse, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from accounts.serializers import (
    serialize_user,
    validate_login_payload,
    validate_registration_payload,
)
from accounts.permissions import ROLE_GROUPS, is_app_admin, is_manager, is_technician
from accounts.models import TechnicianProfile
from tickets.models import Ticket

User = get_user_model()


def _parse_json_body(request):
    """Safely parse a UTF-8 JSON request body."""
    if not request.body:
        return {}
    try:
        return json.loads(request.body.decode('utf-8'))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None


@never_cache
@require_GET
@ensure_csrf_cookie
def csrf_view(request):
    """Issue a CSRF cookie for subsequent unsafe browser requests."""
    return JsonResponse({'detail': 'CSRF cookie set'})


@never_cache
@require_POST
def register_view(request):
    """Register an ordinary reporter account without creating a login session."""
    payload = _parse_json_body(request)
    if payload is None:
        return JsonResponse({'detail': 'Invalid JSON payload.'}, status=400)

    cleaned, errors = validate_registration_payload(payload)
    if errors:
        return JsonResponse(errors, status=400)

    try:
        user = User.objects.create_user(username=cleaned['username'], email=cleaned['email'], password=cleaned['password'])
        student_group, _ = Group.objects.get_or_create(name='Student')
        user.groups.add(student_group)
    except IntegrityError:
        return JsonResponse(
            {'username': ['A user with that username already exists.']},
            status=400,
        )

    return JsonResponse(serialize_user(user), status=201)


@never_cache
@require_POST
def login_view(request):
    """Authenticate credentials and create a CSRF-protected session."""
    payload = _parse_json_body(request)
    if payload is None:
        return JsonResponse({'detail': 'Invalid JSON payload.'}, status=400)

    cleaned, errors = validate_login_payload(payload)
    if errors:
        return JsonResponse(errors, status=400)

    user = authenticate(
        request,
        username=cleaned['username'],
        password=cleaned['password'],
    )
    if user is None or not user.is_active:
        return JsonResponse(
            {'detail': 'Invalid username or password.'},
            status=400,
        )

    login(request, user)
    return JsonResponse(serialize_user(user), status=200)


@never_cache
@require_POST
def logout_view(request):
    """Invalidate the current session for an authenticated user."""
    if not request.user.is_authenticated:
        return JsonResponse(
            {'detail': 'Authentication credentials were not provided.'},
            status=401,
        )

    logout(request)
    return HttpResponse(status=204)


@never_cache
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def me_view(request):
    """Return the authenticated user's public profile and resolved role."""
    if not request.user.is_active:
        return Response(
            {'detail': 'Authentication credentials were not provided.'},
            status=403,
        )
    return Response(serialize_user(request.user))


@method_decorator(never_cache, name='dispatch')
class ManagementTechnicianListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not is_manager(request.user):
            raise PermissionDenied('Manager authorization is required.')
        technicians = User.objects.filter(is_active=True, groups__name='Staff').distinct().order_by('username', 'id')
        rows = []
        for technician in technicians:
            if not is_technician(technician):
                continue
            counts = {status: Ticket.objects.filter(assignee=technician, status=status).count() for status in Ticket.Status.values}
            rows.append({'id': technician.pk, 'username': technician.get_username(), 'is_available': getattr(getattr(technician, 'technician_profile', None), 'is_available', False), 'open_count': counts[Ticket.Status.OPEN], 'in_progress_count': counts[Ticket.Status.IN_PROGRESS], 'resolved_count': counts[Ticket.Status.RESOLVED], 'total_count': sum(counts.values())})
        return Response(rows)


@method_decorator(never_cache, name='dispatch')
class ManagementTechnicianDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, user_id):
        if not is_manager(request.user):
            raise PermissionDenied('Manager authorization is required.')
        if not isinstance(request.data, Mapping) or set(request.data) != {'is_available'} or not isinstance(request.data.get('is_available'), bool):
            raise ValidationError({'is_available': ['Provide only a boolean is_available value.']})
        technician = User.objects.filter(pk=user_id, is_active=True, groups__name='Staff').first()
        if not technician or not is_technician(technician):
            from django.http import Http404
            raise Http404
        profile, _ = TechnicianProfile.objects.get_or_create(user=technician)
        profile.is_available = request.data['is_available']
        profile.save(update_fields=['is_available', 'updated_at'])
        return Response({'id': technician.pk, 'username': technician.get_username(), 'is_available': profile.is_available})


@method_decorator(never_cache, name='dispatch')
class ManagementRoleListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not is_app_admin(request.user):
            raise PermissionDenied('Administrator authorization is required.')
        search = request.query_params.get('search', '').strip()
        users = User.objects.order_by('username', 'id')
        if search:
            users = users.filter(username__icontains=search)
        return Response([{**serialize_user(user), 'role_locked': user.is_superuser or user.pk == request.user.pk} for user in users[:200]])


@method_decorator(never_cache, name='dispatch')
class ManagementRoleDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, user_id):
        if not is_app_admin(request.user):
            raise PermissionDenied('Administrator authorization is required.')
        if not isinstance(request.data, Mapping) or set(request.data) != {'role'} or request.data.get('role') not in (*ROLE_GROUPS, 'admin'):
            raise ValidationError({'role': ['Select one supported application role.']})
        role = request.data['role']
        if role == 'admin' and not request.user.is_superuser:
            raise PermissionDenied('Only a Django superuser may grant administrator access.')
        target = User.objects.filter(pk=user_id).first()
        if not target:
            from django.http import Http404
            raise Http404
        if target.is_superuser and not request.user.is_superuser:
            raise PermissionDenied('Only a Django superuser may modify another administrator.')
        if target.pk == request.user.pk:
            raise PermissionDenied('An administrator cannot change their own application role.')
        if target.is_superuser and role != 'admin':
            raise ValidationError({'role': ['Django superuser access cannot be changed here.']})
        role_group_names = [*ROLE_GROUPS.values(), 'Admin']
        if role == 'admin':
            group, _ = Group.objects.get_or_create(name='Admin')
        else:
            group, _ = Group.objects.get_or_create(name=ROLE_GROUPS[role])
        with transaction.atomic():
            target.groups.remove(*Group.objects.filter(name__in=role_group_names))
            target.groups.add(group)
            if role == 'technician':
                TechnicianProfile.objects.get_or_create(user=target)
        target.refresh_from_db()
        return Response(serialize_user(target))
