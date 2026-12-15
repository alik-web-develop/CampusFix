import json

from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser, Group
from django.test import Client, TestCase
from django.urls import reverse
from django.utils.crypto import get_random_string
from rest_framework.test import APIClient

from accounts.permissions import (
    ROLE_REPORTER,
    ROLE_ADMIN,
    ROLE_TECHNICIAN,
    STAFF_GROUP_NAME,
    can_edit_or_delete_ticket,
    can_update_ticket_status,
    can_view_ticket,
    get_user_role,
    get_visible_tickets_queryset,
    is_technician,
)
from tickets.models import Category, Ticket

User = get_user_model()


def _make_strong_password():
    return f'Cf!{get_random_string(12)}9z'


class CsrfAndAuthFlowTests(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.csrf_url = reverse('auth-csrf')
        self.register_url = reverse('auth-register')
        self.login_url = reverse('auth-login')
        self.logout_url = reverse('auth-logout')
        self.me_url = reverse('auth-me')

    def _fetch_csrf_token(self):
        response = self.client.get(self.csrf_url)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {'detail': 'CSRF cookie set'})
        self.assertIn('csrftoken', response.cookies)
        self.assertIn('no-store', response.headers.get('Cache-Control', ''))
        return response.cookies['csrftoken'].value

    def _post_json(self, url, payload, csrf_token=None):
        headers = {}
        if csrf_token is not None:
            headers['HTTP_X_CSRFTOKEN'] = csrf_token
        return self.client.post(
            url,
            data=json.dumps(payload),
            content_type='application/json',
            **headers,
        )

    def test_csrf_endpoint_sets_cookie(self):
        token = self._fetch_csrf_token()
        self.assertTrue(token)

    def test_anonymous_register_and_login_require_csrf(self):
        password = _make_strong_password()
        User.objects.create_user(
            username='csrf_user',
            email='csrf@campus.example',
            password=password,
        )

        reg_response = self._post_json(
            self.register_url,
            {
                'username': 'new_user',
                'email': 'new@campus.example',
                'password': _make_strong_password(),
            },
        )
        self.assertEqual(reg_response.status_code, 403)
        self.assertFalse(User.objects.filter(username='new_user').exists())

        login_response = self._post_json(
            self.login_url,
            {'username': 'csrf_user', 'password': password},
        )
        self.assertEqual(login_response.status_code, 403)

    def test_registration_success_validation_and_no_auto_login(self):
        csrf_token = self._fetch_csrf_token()
        password = _make_strong_password()

        response = self._post_json(
            self.register_url,
            {
                'username': '  alice_rep  ',
                'email': '  alice@campus.example  ',
                'password': password,
            },
            csrf_token=csrf_token,
        )
        self.assertEqual(response.status_code, 201)
        data = response.json()
        created_user = User.objects.get(username='alice_rep')
        self.assertEqual(
            data,
            {
                'id': created_user.pk,
                'username': 'alice_rep',
                'email': 'alice@campus.example',
                'role': ROLE_REPORTER,
                'application_role': 'student',
                'display_role': 'Student',
                'capabilities': ['news:read', 'tickets:create', 'tickets:own', 'faq:read'],
            },
        )
        self.assertEqual(data['username'], 'alice_rep')
        self.assertEqual(data['email'], 'alice@campus.example')
        self.assertEqual(data['role'], ROLE_REPORTER)
        self.assertNotIn('password', data)

        self.assertNotEqual(created_user.password, password)
        self.assertTrue(created_user.check_password(password))
        self.assertFalse(created_user.is_staff)
        self.assertFalse(created_user.is_superuser)
        self.assertEqual(set(created_user.groups.values_list('name', flat=True)), {'Student'})

        # Registration must not automatically log the user in.
        self.assertNotIn('sessionid', response.cookies)
        me_response = self.client.get(self.me_url)
        self.assertEqual(me_response.status_code, 403)

    def test_registration_rejects_duplicate_invalid_weak_and_escalation_fields(self):
        csrf_token = self._fetch_csrf_token()
        User.objects.create_user(
            username='existing_user',
            email='existing@campus.example',
            password=_make_strong_password(),
        )

        dup = self._post_json(
            self.register_url,
            {
                'username': 'existing_user',
                'email': 'other@campus.example',
                'password': _make_strong_password(),
            },
            csrf_token=csrf_token,
        )
        self.assertEqual(dup.status_code, 400)
        self.assertIn('username', dup.json())

        bad_email = self._post_json(
            self.register_url,
            {
                'username': 'valid_user_1',
                'email': 'not-an-email',
                'password': _make_strong_password(),
            },
            csrf_token=csrf_token,
        )
        self.assertEqual(bad_email.status_code, 400)
        self.assertIn('email', bad_email.json())

        missing = self._post_json(
            self.register_url,
            {'username': 'only_name'},
            csrf_token=csrf_token,
        )
        self.assertEqual(missing.status_code, 400)
        self.assertIn('email', missing.json())
        self.assertIn('password', missing.json())

        weak_pw = self._post_json(
            self.register_url,
            {
                'username': 'weakuser',
                'email': 'weak@campus.example',
                'password': '123',
            },
            csrf_token=csrf_token,
        )
        self.assertEqual(weak_pw.status_code, 400)
        self.assertIn('password', weak_pw.json())

        for protected_field, value in [
            ('role', 'technician'),
            ('groups', ['Staff']),
            ('is_staff', True),
            ('is_superuser', True),
            ('permissions', ['all']),
        ]:
            escalation = self._post_json(
                self.register_url,
                {
                    'username': f'escalate_{protected_field}',
                    'email': 'esc@campus.example',
                    'password': _make_strong_password(),
                    protected_field: value,
                },
                csrf_token=csrf_token,
            )
            self.assertEqual(escalation.status_code, 400)
            self.assertIn(protected_field, escalation.json())
            self.assertFalse(
                User.objects.filter(username=f'escalate_{protected_field}').exists()
            )

    def test_login_session_persistence_csrf_rotation_and_logout(self):
        password = _make_strong_password()
        user = User.objects.create_user(
            username='bob_rep',
            email='bob@campus.example',
            password=password,
        )

        pre_login_csrf = self._fetch_csrf_token()
        login_res = self._post_json(
            self.login_url,
            {'username': 'bob_rep', 'password': password},
            csrf_token=pre_login_csrf,
        )
        self.assertEqual(login_res.status_code, 200)
        self.assertEqual(
            login_res.json(),
            {
                'id': user.pk,
                'username': 'bob_rep',
                'email': 'bob@campus.example',
                'role': ROLE_REPORTER,
                'application_role': 'student',
                'display_role': 'Student',
                'capabilities': ['news:read', 'tickets:create', 'tickets:own', 'faq:read'],
            },
        )
        self.assertIn('sessionid', login_res.cookies)
        self.assertTrue(login_res.cookies['sessionid']['httponly'])
        self.assertIn('no-store', login_res.headers.get('Cache-Control', ''))

        # CSRF token rotates on login.
        self.assertIn('csrftoken', login_res.cookies)
        rotated_csrf = login_res.cookies['csrftoken'].value
        self.assertNotEqual(rotated_csrf, pre_login_csrf)

        # Session persists on /api/auth/me/.
        me_res = self.client.get(self.me_url)
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()['username'], 'bob_rep')
        self.assertEqual(me_res.json()['role'], ROLE_REPORTER)
        self.assertEqual(me_res.json()['application_role'], 'student')
        self.assertEqual(me_res.json()['display_role'], 'Student')
        self.assertEqual(me_res.json()['capabilities'], ['news:read', 'tickets:create', 'tickets:own', 'faq:read'])

        # Logout without CSRF fails.
        logout_no_csrf = self._post_json(self.logout_url, {})
        self.assertEqual(logout_no_csrf.status_code, 403)

        # Old pre-login CSRF token must also be rejected after login rotation.
        logout_old_csrf = self._post_json(
            self.logout_url,
            {},
            csrf_token=pre_login_csrf,
        )
        self.assertEqual(logout_old_csrf.status_code, 403)

        # Logout with rotated CSRF succeeds and invalidates session.
        logout_ok = self._post_json(
            self.logout_url,
            {},
            csrf_token=rotated_csrf,
        )
        self.assertEqual(logout_ok.status_code, 204)
        self.assertEqual(logout_ok.content, b'')

        me_after_logout = self.client.get(self.me_url)
        self.assertEqual(me_after_logout.status_code, 403)

    def test_login_invalid_credentials_and_inactive_account(self):
        password = _make_strong_password()
        User.objects.create_user(
            username='active_user',
            email='active@campus.example',
            password=password,
            is_active=True,
        )
        User.objects.create_user(
            username='inactive_user',
            email='inactive@campus.example',
            password=password,
            is_active=False,
        )

        csrf_token = self._fetch_csrf_token()

        wrong_user = self._post_json(
            self.login_url,
            {'username': 'does_not_exist', 'password': password},
            csrf_token=csrf_token,
        )
        wrong_pw = self._post_json(
            self.login_url,
            {'username': 'active_user', 'password': 'wrong-password-123'},
            csrf_token=csrf_token,
        )
        inactive_res = self._post_json(
            self.login_url,
            {'username': 'inactive_user', 'password': password},
            csrf_token=csrf_token,
        )

        for res in (wrong_user, wrong_pw, inactive_res):
            self.assertEqual(res.status_code, 400)
            self.assertEqual(
                res.json(),
                {'detail': 'Invalid username or password.'},
            )

    def test_unauthenticated_me_and_logout_do_not_redirect(self):
        me_res = self.client.get(self.me_url)
        self.assertEqual(me_res.status_code, 403)

        csrf_token = self._fetch_csrf_token()
        logout_res = self._post_json(self.logout_url, {}, csrf_token=csrf_token)
        self.assertEqual(logout_res.status_code, 401)
        self.assertEqual(
            logout_res.json(),
            {'detail': 'Authentication credentials were not provided.'},
        )

    def test_drf_api_client_enforces_csrf_for_authenticated_session(self):
        password = _make_strong_password()
        User.objects.create_user(
            username='api_user',
            email='api@campus.example',
            password=password,
        )
        api_client = APIClient(enforce_csrf_checks=True)
        csrf_res = api_client.get(self.csrf_url)
        csrf_token = csrf_res.cookies['csrftoken'].value

        login_res = api_client.post(
            self.login_url,
            {'username': 'api_user', 'password': password},
            format='json',
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(login_res.status_code, 200)

        me_res = api_client.get(self.me_url)
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()['username'], 'api_user')


class AuthorizationAndVisibilityTests(TestCase):
    def setUp(self):
        self.staff_group, _ = Group.objects.get_or_create(name=STAFF_GROUP_NAME)
        self.reporter1 = User.objects.create_user(
            username='rep1',
            email='rep1@campus.example',
            password=_make_strong_password(),
        )
        self.reporter2 = User.objects.create_user(
            username='rep2',
            email='rep2@campus.example',
            password=_make_strong_password(),
        )
        self.technician = User.objects.create_user(
            username='tech',
            email='tech@campus.example',
            password=_make_strong_password(),
        )
        self.technician.groups.add(self.staff_group)

        self.admin_only = User.objects.create_user(
            username='admin_only',
            email='admin_only@campus.example',
            password=_make_strong_password(),
            is_staff=True,
        )
        self.superuser_only = User.objects.create_superuser(
            username='super_only',
            email='super_only@campus.example',
            password=_make_strong_password(),
        )
        self.superuser_tech = User.objects.create_superuser(
            username='super_tech',
            email='super_tech@campus.example',
            password=_make_strong_password(),
        )
        self.superuser_tech.groups.add(self.staff_group)

        self.inactive_tech = User.objects.create_user(
            username='inactive_tech',
            email='inactive_tech@campus.example',
            password=_make_strong_password(),
            is_active=False,
        )
        self.inactive_tech.groups.add(self.staff_group)

        self.category = Category.objects.create(name='Network & Wi-Fi')
        self.t1 = Ticket.objects.create(
            author=self.reporter1,
            category=self.category,
            title='Rep1 ticket',
            description='Wi-Fi slow',
            location='Room 101',
            status=Ticket.Status.OPEN,
        )
        self.t2 = Ticket.objects.create(
            author=self.reporter2,
            category=self.category,
            title='Rep2 ticket',
            description='Ethernet dead',
            location='Room 202',
            status=Ticket.Status.IN_PROGRESS,
        )

    def test_role_resolution_rules(self):
        self.assertEqual(get_user_role(self.reporter1), 'student')
        self.assertFalse(is_technician(self.reporter1))

        self.assertEqual(get_user_role(self.technician), ROLE_TECHNICIAN)
        self.assertTrue(is_technician(self.technician))

        self.assertEqual(get_user_role(self.admin_only), 'student')
        self.assertFalse(is_technician(self.admin_only))

        self.assertEqual(get_user_role(self.superuser_only), ROLE_ADMIN)
        self.assertFalse(is_technician(self.superuser_only))

        self.assertEqual(get_user_role(self.superuser_tech), ROLE_ADMIN)
        self.assertTrue(is_technician(self.superuser_tech))

        self.assertEqual(get_user_role(self.inactive_tech), 'student')
        self.assertFalse(is_technician(self.inactive_tech))

        self.assertFalse(is_technician(AnonymousUser()))

    def test_ticket_visibility_policy(self):
        self.assertEqual(
            list(get_visible_tickets_queryset(self.reporter1)),
            [self.t1],
        )
        self.assertEqual(
            list(get_visible_tickets_queryset(self.reporter2)),
            [self.t2],
        )
        self.assertEqual(
            list(get_visible_tickets_queryset(self.technician)),
            [self.t2, self.t1],
        )
        self.assertEqual(
            list(get_visible_tickets_queryset(AnonymousUser())),
            [],
        )
        self.assertEqual(
            list(get_visible_tickets_queryset(self.inactive_tech)),
            [],
        )

    def test_ticket_action_helpers(self):
        self.assertTrue(can_view_ticket(self.reporter1, self.t1))
        self.assertFalse(can_view_ticket(self.reporter1, self.t2))
        self.assertTrue(can_view_ticket(self.technician, self.t1))
        self.assertFalse(can_view_ticket(AnonymousUser(), self.t1))

        self.assertTrue(can_edit_or_delete_ticket(self.reporter1, self.t1))
        self.assertFalse(can_edit_or_delete_ticket(self.technician, self.t1))
        self.assertFalse(can_edit_or_delete_ticket(self.reporter2, self.t2))

        self.assertTrue(can_update_ticket_status(self.technician))
        self.assertFalse(can_update_ticket_status(self.reporter1))
        self.assertFalse(can_update_ticket_status(self.admin_only))
        self.assertFalse(can_update_ticket_status(self.inactive_tech))


class RoleAdministrationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.manager = User.objects.create_user(username='manager_role')
        manager_group, _ = Group.objects.get_or_create(name='Manager')
        self.manager.groups.add(manager_group)
        self.target = User.objects.create_user(username='role_target', is_staff=True)
        self.admin = User.objects.create_superuser(username='role_admin', email='role-admin@campus.example', password=_make_strong_password())

    def test_manager_and_is_staff_cannot_grant_roles(self):
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.patch(f'/api/auth/management/roles/{self.target.pk}/', {'role': 'technician'}, format='json').status_code, 403)
        self.client.force_authenticate(self.target)
        self.assertEqual(self.client.get('/api/auth/management/roles/').status_code, 403)

    def test_admin_can_assign_role_without_changing_django_flags(self):
        self.client.force_authenticate(self.admin)
        response = self.client.patch(f'/api/auth/management/roles/{self.target.pk}/', {'role': 'teacher'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['application_role'], 'teacher')
        self.target.refresh_from_db()
        self.assertTrue(self.target.is_staff)
        self.assertFalse(self.target.is_superuser)

    def test_public_registration_rejects_role_escalation(self):
        response = self.client.post('/api/auth/register/', {'username': 'attempted_manager', 'email': 'attempt@example.test', 'password': _make_strong_password(), 'role': 'manager'}, format='json')
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.filter(username='attempted_manager').exists())
