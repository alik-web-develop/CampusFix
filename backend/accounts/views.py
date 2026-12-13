import json

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.db import IntegrityError
from django.http import HttpResponse, JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.serializers import (
    serialize_user,
    validate_login_payload,
    validate_registration_payload,
)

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
        user = User.objects.create_user(
            username=cleaned['username'],
            email=cleaned['email'],
            password=cleaned['password'],
        )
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
