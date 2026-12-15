from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email

from accounts.permissions import get_user_capabilities, get_user_role

User = get_user_model()
username_validator = UnicodeUsernameValidator()

REGISTER_ALLOWED_FIELDS = {'username', 'email', 'password'}
LOGIN_ALLOWED_FIELDS = {'username', 'password'}


def serialize_user(user):
    """Return the public user representation matching the API contract."""
    application_role = get_user_role(user)
    return {
        'id': user.pk,
        'username': user.username,
        'email': user.email,
        'role': 'technician' if application_role == 'technician' else 'reporter',
        'application_role': application_role,
        'display_role': application_role.replace('_', ' ').title(),
        'capabilities': get_user_capabilities(user),
    }


def validate_registration_payload(payload):
    """
    Validate registration JSON payload.

    Returns (cleaned_data, None) on success or (None, errors_dict) on failure.
    """
    if not isinstance(payload, dict):
        return None, {'detail': 'Invalid request body. Expected a JSON object.'}

    errors = {}

    for field_name in sorted(set(payload.keys()) - REGISTER_ALLOWED_FIELDS):
        errors[field_name] = ['This field is not allowed.']

    raw_username = payload.get('username')
    raw_email = payload.get('email')
    raw_password = payload.get('password')

    username = ''
    if raw_username is None:
        errors['username'] = ['This field is required.']
    elif not isinstance(raw_username, str):
        errors['username'] = ['Must be a string.']
    else:
        username = raw_username.strip()
        if not username:
            errors['username'] = ['This field may not be blank.']
        elif len(username) > 150:
            errors['username'] = ['Ensure this value has at most 150 characters.']
        else:
            try:
                username_validator(username)
            except DjangoValidationError as exc:
                errors['username'] = list(exc.messages)
            else:
                if User.objects.filter(username=username).exists():
                    errors['username'] = ['A user with that username already exists.']

    email = ''
    if raw_email is None:
        errors['email'] = ['This field is required.']
    elif not isinstance(raw_email, str):
        errors['email'] = ['Must be a string.']
    else:
        email = raw_email.strip()
        if not email:
            errors['email'] = ['This field may not be blank.']
        elif len(email) > 254:
            errors['email'] = ['Ensure this value has at most 254 characters.']
        else:
            try:
                validate_email(email)
            except DjangoValidationError as exc:
                errors['email'] = list(exc.messages)

    if raw_password is None:
        errors['password'] = ['This field is required.']
    elif not isinstance(raw_password, str):
        errors['password'] = ['Must be a string.']
    elif not raw_password.strip():
        errors['password'] = ['This field may not be blank.']
    else:
        candidate = User(username=username, email=email)
        try:
            validate_password(raw_password, user=candidate)
        except DjangoValidationError as exc:
            errors['password'] = list(exc.messages)

    if errors:
        return None, errors

    return {
        'username': username,
        'email': email,
        'password': raw_password,
    }, None


def validate_login_payload(payload):
    """
    Validate login JSON payload.

    Returns (cleaned_data, None) on success or (None, errors_dict) on failure.
    """
    if not isinstance(payload, dict):
        return None, {'detail': 'Invalid request body. Expected a JSON object.'}

    errors = {}

    for field_name in sorted(set(payload.keys()) - LOGIN_ALLOWED_FIELDS):
        errors[field_name] = ['This field is not allowed.']

    raw_username = payload.get('username')
    raw_password = payload.get('password')

    username = ''
    if raw_username is None:
        errors['username'] = ['This field is required.']
    elif not isinstance(raw_username, str):
        errors['username'] = ['Must be a string.']
    else:
        username = raw_username.strip()
        if not username:
            errors['username'] = ['This field may not be blank.']

    if raw_password is None:
        errors['password'] = ['This field is required.']
    elif not isinstance(raw_password, str):
        errors['password'] = ['Must be a string.']
    elif not raw_password:
        errors['password'] = ['This field may not be blank.']

    if errors:
        return None, errors

    return {
        'username': username,
        'password': raw_password,
    }, None
