from unittest.mock import patch
import uuid

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.urls import reverse
from django.utils import timezone
from django.utils.crypto import get_random_string
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from accounts.permissions import ROLE_ADMIN, STAFF_GROUP_NAME, get_user_role
from tickets.models import Category, Ticket
from tickets.views import TicketViewSet

User = get_user_model()


def _strong_pw():
    return f'Cf!{get_random_string(12)}9z'


class TicketApiTestBase(APITestCase):
    def setUp(self):
        self.staff_group, _ = Group.objects.get_or_create(name=STAFF_GROUP_NAME)
        self.reporter1 = User.objects.create_user(
            username='api_rep1',
            email='rep1@campus.example',
            password=_strong_pw(),
        )
        self.reporter2 = User.objects.create_user(
            username='api_rep2',
            email='rep2@campus.example',
            password=_strong_pw(),
        )
        self.technician = User.objects.create_user(
            username='api_tech1',
            email='tech1@campus.example',
            password=_strong_pw(),
        )
        self.technician.groups.add(self.staff_group)

        self.admin_only = User.objects.create_user(
            username='api_admin_only',
            email='admin_only@campus.example',
            password=_strong_pw(),
            is_staff=True,
        )
        self.superuser_only = User.objects.create_superuser(
            username='api_super_only',
            email='super_only@campus.example',
            password=_strong_pw(),
        )

        self.cat_av = Category.objects.create(
            name='Projectors & AV',
            description='Projectors and speakers',
        )
        self.cat_net = Category.objects.create(
            name='Network & Wi-Fi',
            description='Wi-Fi and Ethernet ports',
        )

        self.categories_url = reverse('category-list')
        self.tickets_url = reverse('ticket-list')
        self.stats_url = reverse('ticket-stats')

    def ticket_detail_url(self, ticket_id):
        return reverse('ticket-detail', args=[ticket_id])

    def ticket_status_url(self, ticket_id):
        return reverse('ticket-status', args=[ticket_id])


class TicketCreationIdempotencyTests(TicketApiTestBase):
    def test_same_author_and_key_returns_existing_ticket_without_duplicate_activity(self):
        self.client.force_authenticate(self.reporter1)
        payload = {
            'title': 'Stable request',
            'description': 'Submitted once even if the response is lost.',
            'location': 'Room 8',
            'category_id': self.cat_av.pk,
        }
        key = str(uuid.uuid4())
        first = self.client.post(self.tickets_url, payload, format='json', HTTP_IDEMPOTENCY_KEY=key)
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        ticket_id = first.json()['id']

        replay = self.client.post(self.tickets_url, payload, format='json', HTTP_IDEMPOTENCY_KEY=key)
        self.assertEqual(replay.status_code, status.HTTP_200_OK)
        self.assertEqual(replay.json()['id'], ticket_id)
        self.assertEqual(Ticket.objects.filter(author=self.reporter1).count(), 1)
        self.assertEqual(Ticket.objects.get(pk=ticket_id).activity.count(), 1)

        changed_payload = {**payload, 'title': 'Different request body'}
        conflict = self.client.post(
            self.tickets_url,
            changed_payload,
            format='json',
            HTTP_IDEMPOTENCY_KEY=key,
        )
        self.assertEqual(conflict.status_code, status.HTTP_409_CONFLICT)

    def test_create_rejects_invalid_idempotency_key_without_changing_old_contract(self):
        self.client.force_authenticate(self.reporter1)
        response = self.client.post(
            self.tickets_url,
            {'title': 'Key test', 'description': 'Details', 'location': 'Room 1', 'category_id': self.cat_av.pk},
            format='json',
            HTTP_IDEMPOTENCY_KEY='not-a-uuid',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        legacy = self.client.post(
            self.tickets_url,
            {'title': 'Legacy test', 'description': 'Details', 'location': 'Room 1', 'category_id': self.cat_av.pk},
            format='json',
        )
        self.assertEqual(legacy.status_code, status.HTTP_201_CREATED)


class CategoryApiTests(TicketApiTestBase):
    def test_categories_require_auth_and_are_read_only(self):
        anon_res = self.client.get(self.categories_url)
        self.assertEqual(anon_res.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.reporter1)
        res = self.client.get(self.categories_url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('no-store', res.headers.get('Cache-Control', ''))
        self.assertEqual(
            res.json(),
            [
                {
                    'id': self.cat_net.pk,
                    'name': 'Network & Wi-Fi',
                    'description': 'Wi-Fi and Ethernet ports',
                },
                {
                    'id': self.cat_av.pk,
                    'name': 'Projectors & AV',
                    'description': 'Projectors and speakers',
                },
            ],
        )

        for method in ('post', 'put', 'patch', 'delete'):
            mut_res = getattr(self.client, method)(
                self.categories_url,
                data={'name': 'Injected'},
                format='json',
            )
            self.assertEqual(mut_res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class TicketCrudAndVisibilityTests(TicketApiTestBase):
    def test_create_ticket_success_and_validation(self):
        anon_res = self.client.post(
            self.tickets_url,
            data={
                'title': 'Broken projector',
                'description': 'No power',
                'location': 'Room 204',
                'category_id': self.cat_av.pk,
            },
            format='json',
        )
        self.assertEqual(anon_res.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.reporter1)
        create_res = self.client.post(
            self.tickets_url,
            data={
                'title': '  Projector not working  ',
                'description': '  The projector does not turn on.  ',
                'location': '  Room 204  ',
                'category_id': self.cat_av.pk,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        data = create_res.json()
        self.assertEqual(
            set(data.keys()),
            {
                'id',
                'author',
                'assignee',
                'category',
                'title',
                'description',
                'location',
                'status',
                'priority',
                'created_at',
                'updated_at',
                'resolved_at',
            },
        )
        self.assertIsNone(data['assignee'])
        self.assertIsNone(data['resolved_at'])
        self.assertEqual(
            data['author'],
            {'id': self.reporter1.pk, 'username': self.reporter1.username},
        )
        self.assertNotIn('email', data['author'])
        self.assertNotIn('password', data['author'])
        self.assertEqual(
            data['category'],
            {'id': self.cat_av.pk, 'name': self.cat_av.name},
        )
        self.assertEqual(data['title'], 'Projector not working')
        self.assertEqual(data['description'], 'The projector does not turn on.')
        self.assertEqual(data['location'], 'Room 204')
        self.assertEqual(data['status'], Ticket.Status.OPEN)
        self.assertEqual(data['priority'], Ticket.Priority.MEDIUM)

        # Missing required fields & whitespace-only values.
        missing_res = self.client.post(self.tickets_url, data={}, format='json')
        self.assertEqual(missing_res.status_code, status.HTTP_400_BAD_REQUEST)
        for field in ('title', 'description', 'location', 'category_id'):
            self.assertIn(field, missing_res.json())

        blank_res = self.client.post(
            self.tickets_url,
            data={
                'title': '   ',
                'description': '\t\n',
                'location': ' ',
                'category_id': self.cat_av.pk,
            },
            format='json',
        )
        self.assertEqual(blank_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Max lengths.
        long_res = self.client.post(
            self.tickets_url,
            data={
                'title': 'T' * 121,
                'description': 'D' * 2001,
                'location': 'L' * 121,
                'category_id': self.cat_av.pk,
            },
            format='json',
        )
        self.assertEqual(long_res.status_code, status.HTTP_400_BAD_REQUEST)
        for field in ('title', 'description', 'location'):
            self.assertIn(field, long_res.json())

        # Invalid category reference and invalid input types.
        bad_cat = self.client.post(
            self.tickets_url,
            data={
                'title': 'Valid',
                'description': 'Valid',
                'location': 'Room 1',
                'category_id': 99999,
            },
            format='json',
        )
        self.assertEqual(bad_cat.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('category_id', bad_cat.json())

        for invalid_payload in [
            {
                'title': 123,
                'description': 'Valid',
                'location': 'Room 1',
                'category_id': self.cat_av.pk,
            },
            {
                'title': 'Valid',
                'description': True,
                'location': 'Room 1',
                'category_id': self.cat_av.pk,
            },
            {
                'title': 'Valid',
                'description': 'Valid',
                'location': ['Room 1'],
                'category_id': self.cat_av.pk,
            },
            {
                'title': 'Valid',
                'description': 'Valid',
                'location': 'Room 1',
                'category_id': True,
            },
            {
                'title': 'Valid',
                'description': 'Valid',
                'location': 'Room 1',
                'category_id': str(self.cat_av.pk),
            },
        ]:
            bad_type = self.client.post(
                self.tickets_url,
                data=invalid_payload,
                format='json',
            )
            self.assertEqual(bad_type.status_code, status.HTTP_400_BAD_REQUEST)

        # Protected and unexpected fields must return 400 (never silently ignored).
        for protected_field, value in [
            ('author', self.reporter2.pk),
            ('author_id', self.reporter2.pk),
            ('status', Ticket.Status.RESOLVED),
            ('priority', Ticket.Priority.HIGH),
            ('created_at', '2025-01-01T00:00:00Z'),
            ('updated_at', '2025-01-01T00:00:00Z'),
            ('unexpected', 'nope'),
        ]:
            prot_res = self.client.post(
                self.tickets_url,
                data={
                    'title': 'Valid',
                    'description': 'Valid',
                    'location': 'Room 1',
                    'category_id': self.cat_av.pk,
                    protected_field: value,
                },
                format='json',
            )
            self.assertEqual(prot_res.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn(protected_field, prot_res.json())

        self.assertEqual(Ticket.objects.count(), 1)

    def test_visibility_isolation_and_role_boundaries(self):
        t1 = Ticket.objects.create(
            author=self.reporter1,
            category=self.cat_av,
            title='Rep1 ticket',
            description='Desc 1',
            location='Room 101',
        )
        t2 = Ticket.objects.create(
            author=self.reporter2,
            category=self.cat_net,
            title='Rep2 ticket',
            description='Desc 2',
            location='Room 202',
        )

        # Anonymous access denied.
        self.assertEqual(
            self.client.get(self.tickets_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get(self.ticket_detail_url(t1.pk)).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Reporter 1 sees only own ticket and gets 404 for Reporter 2's ticket.
        self.client.force_authenticate(user=self.reporter1)
        list_res = self.client.get(self.tickets_url)
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual([item['id'] for item in list_res.json()], [t1.pk])
        self.assertIn('no-store', list_res.headers.get('Cache-Control', ''))

        self.assertEqual(
            self.client.get(self.ticket_detail_url(t2.pk)).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.patch(
                self.ticket_detail_url(t2.pk),
                data={'title': 'Hijack'},
                format='json',
            ).status_code,
            status.HTTP_404_NOT_FOUND,
        )
        self.assertEqual(
            self.client.delete(self.ticket_detail_url(t2.pk)).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # Django is_staff alone grants no application role or campus visibility.
        self.client.force_authenticate(user=self.admin_only)
        staff_only_list = self.client.get(self.tickets_url)
        self.assertEqual(staff_only_list.status_code, status.HTTP_200_OK)
        self.assertEqual(staff_only_list.json(), [])
        self.assertEqual(
            self.client.get(self.ticket_detail_url(t1.pk)).status_code,
            status.HTTP_404_NOT_FOUND,
        )

        # This project's explicit contract resolves Django superusers as Admin;
        # Admin has tickets:campus, which is distinct from technician status access.
        self.assertEqual(get_user_role(self.superuser_only), ROLE_ADMIN)
        self.client.force_authenticate(user=self.superuser_only)
        admin_list = self.client.get(self.tickets_url)
        self.assertEqual(admin_list.status_code, status.HTTP_200_OK)
        self.assertEqual([item['id'] for item in admin_list.json()], [t2.pk, t1.pk])
        self.assertEqual(
            self.client.get(self.ticket_detail_url(t1.pk)).status_code,
            status.HTTP_200_OK,
        )

        # Inactive user denied even if in Staff group.
        inactive_tech = User.objects.create_user(
            username='inactive_staff',
            email='inact@campus.example',
            password=_strong_pw(),
            is_active=False,
        )
        inactive_tech.groups.add(self.staff_group)
        self.client.force_authenticate(user=inactive_tech)
        self.assertEqual(
            self.client.get(self.tickets_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Technician sees all tickets.
        self.client.force_authenticate(user=self.technician)
        tech_list = self.client.get(self.tickets_url)
        self.assertEqual(tech_list.status_code, status.HTTP_200_OK)
        self.assertEqual([item['id'] for item in tech_list.json()], [t2.pk, t1.pk])

    def test_edit_and_delete_rules_for_owner_and_technician(self):
        rep1_open = Ticket.objects.create(
            author=self.reporter1,
            category=self.cat_av,
            title='Open ticket',
            description='Original desc',
            location='Room 101',
            status=Ticket.Status.OPEN,
        )
        rep1_prog = Ticket.objects.create(
            author=self.reporter1,
            category=self.cat_av,
            title='In progress ticket',
            description='Locked desc',
            location='Room 102',
            status=Ticket.Status.IN_PROGRESS,
        )
        rep1_res = Ticket.objects.create(
            author=self.reporter1,
            category=self.cat_av,
            title='Resolved ticket',
            description='Done desc',
            location='Room 103',
            status=Ticket.Status.RESOLVED,
        )
        tech_open = Ticket.objects.create(
            author=self.technician,
            category=self.cat_net,
            title='Tech own open ticket',
            description='Switch loose',
            location='Closet 1',
            status=Ticket.Status.OPEN,
        )

        self.client.force_authenticate(user=self.reporter1)

        # PUT is not allowed.
        put_res = self.client.put(
            self.ticket_detail_url(rep1_open.pk),
            data={
                'title': 'Updated',
                'description': 'Updated',
                'location': 'Room 101',
                'category_id': self.cat_av.pk,
            },
            format='json',
        )
        self.assertEqual(put_res.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

        # Owner cannot patch protected fields.
        prot_patch = self.client.patch(
            self.ticket_detail_url(rep1_open.pk),
            data={'status': Ticket.Status.RESOLVED},
            format='json',
        )
        self.assertEqual(prot_patch.status_code, status.HTTP_400_BAD_REQUEST)

        # Owner can patch OPEN ticket.
        patch_ok = self.client.patch(
            self.ticket_detail_url(rep1_open.pk),
            data={'title': '  Updated open title  ', 'category_id': self.cat_net.pk},
            format='json',
        )
        self.assertEqual(patch_ok.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_ok.json()['title'], 'Updated open title')
        self.assertEqual(patch_ok.json()['category']['id'], self.cat_net.pk)

        # Owner cannot patch or delete IN_PROGRESS or RESOLVED tickets (403).
        for locked in (rep1_prog, rep1_res):
            self.assertEqual(
                self.client.patch(
                    self.ticket_detail_url(locked.pk),
                    data={'title': 'Attempt'},
                    format='json',
                ).status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                self.client.delete(self.ticket_detail_url(locked.pk)).status_code,
                status.HTTP_403_FORBIDDEN,
            )

        # Owner can delete own OPEN ticket (204 empty body).
        del_ok = self.client.delete(self.ticket_detail_url(rep1_open.pk))
        self.assertEqual(del_ok.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(del_ok.content, b'')
        self.assertFalse(Ticket.objects.filter(pk=rep1_open.pk).exists())

        # Technician cannot edit or delete another user's ticket content (403),
        # but can edit and delete their own OPEN ticket.
        self.client.force_authenticate(user=self.technician)
        self.assertEqual(
            self.client.patch(
                self.ticket_detail_url(rep1_prog.pk),
                data={'title': 'Tech rewrite'},
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(self.ticket_detail_url(rep1_prog.pk)).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        tech_patch = self.client.patch(
            self.ticket_detail_url(tech_open.pk),
            data={'location': '  Server Closet 2  '},
            format='json',
        )
        self.assertEqual(tech_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(tech_patch.json()['location'], 'Server Closet 2')

        tech_del = self.client.delete(self.ticket_detail_url(tech_open.pk))
        self.assertEqual(tech_del.status_code, status.HTTP_204_NO_CONTENT)


class TicketStatusTransitionTests(TicketApiTestBase):
    def setUp(self):
        super().setUp()
        self.ticket = Ticket.objects.create(
            author=self.reporter1,
            category=self.cat_av,
            title='Projector flickering',
            description='Flickers over HDMI',
            location='Room 204',
        )

    def test_reporter_and_non_staff_admin_cannot_update_status(self):
        # Hidden from reporter2 -> 404.
        self.client.force_authenticate(user=self.reporter2)
        hidden_res = self.client.patch(
            self.ticket_status_url(self.ticket.pk),
            data={'status': Ticket.Status.IN_PROGRESS},
            format='json',
        )
        self.assertEqual(hidden_res.status_code, status.HTTP_404_NOT_FOUND)

        # Visible to reporter1 -> 403.
        self.client.force_authenticate(user=self.reporter1)
        own_res = self.client.patch(
            self.ticket_status_url(self.ticket.pk),
            data={'status': Ticket.Status.IN_PROGRESS},
            format='json',
        )
        self.assertEqual(own_res.status_code, status.HTTP_403_FORBIDDEN)

        # Own ticket by is_staff (not in Staff group) -> 403.
        admin_ticket = Ticket.objects.create(
            author=self.admin_only,
            category=self.cat_av,
            title='Admin own ticket',
            description='Desc',
            location='Room 1',
        )
        self.client.force_authenticate(user=self.admin_only)
        admin_res = self.client.patch(
            self.ticket_status_url(admin_ticket.pk),
            data={'status': Ticket.Status.IN_PROGRESS},
            format='json',
        )
        self.assertEqual(admin_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_valid_and_invalid_transitions_and_priority_updates(self):
        self.client.force_authenticate(user=self.technician)
        url = self.ticket_status_url(self.ticket.pk)

        # Empty payload and unexpected fields rejected.
        self.assertEqual(
            self.client.patch(url, data={}, format='json').status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch(
                url,
                data={'status': Ticket.Status.IN_PROGRESS, 'title': 'Hack'},
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Invalid enum values rejected.
        self.assertEqual(
            self.client.patch(
                url,
                data={'status': 'CLOSED'},
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )
        self.assertEqual(
            self.client.patch(
                url,
                data={'priority': 'URGENT'},
                format='json',
            ).status_code,
            status.HTTP_400_BAD_REQUEST,
        )

        # Skipping OPEN -> RESOLVED rejected and leaves DB unchanged.
        skip_res = self.client.patch(
            url,
            data={'status': Ticket.Status.RESOLVED, 'priority': Ticket.Priority.HIGH},
            format='json',
        )
        self.assertEqual(skip_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.OPEN)
        self.assertEqual(self.ticket.priority, Ticket.Priority.MEDIUM)

        # Priority-only update while OPEN succeeds.
        prio_only = self.client.patch(
            url,
            data={'priority': Ticket.Priority.HIGH},
            format='json',
        )
        self.assertEqual(prio_only.status_code, status.HTTP_200_OK)
        self.assertEqual(prio_only.json()['status'], Ticket.Status.OPEN)
        self.assertEqual(prio_only.json()['priority'], Ticket.Priority.HIGH)

        # OPEN -> IN_PROGRESS + priority update succeeds.
        to_prog = self.client.patch(
            url,
            data={'status': Ticket.Status.IN_PROGRESS, 'priority': Ticket.Priority.MEDIUM},
            format='json',
        )
        self.assertEqual(to_prog.status_code, status.HTTP_200_OK)
        self.assertEqual(to_prog.json()['status'], Ticket.Status.IN_PROGRESS)
        self.assertEqual(to_prog.json()['priority'], Ticket.Priority.MEDIUM)

        # Backward IN_PROGRESS -> OPEN rejected.
        back_res = self.client.patch(
            url,
            data={'status': Ticket.Status.OPEN},
            format='json',
        )
        self.assertEqual(back_res.status_code, status.HTTP_400_BAD_REQUEST)

        # IN_PROGRESS -> RESOLVED + priority update succeeds.
        to_resolved = self.client.patch(
            url,
            data={'status': Ticket.Status.RESOLVED, 'priority': Ticket.Priority.LOW},
            format='json',
        )
        self.assertEqual(to_resolved.status_code, status.HTTP_200_OK)
        self.assertEqual(to_resolved.json()['status'], Ticket.Status.RESOLVED)
        self.assertEqual(to_resolved.json()['priority'], Ticket.Priority.LOW)

        # Resolved ticket is completely read-only (status or priority rejected).
        for bad_after_resolve in [
            {'status': Ticket.Status.OPEN},
            {'status': Ticket.Status.IN_PROGRESS},
            {'priority': Ticket.Priority.HIGH},
            {'status': Ticket.Status.RESOLVED, 'priority': Ticket.Priority.HIGH},
        ]:
            res = self.client.patch(url, data=bad_after_resolve, format='json')
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.RESOLVED)


class TicketConcurrentMutationTests(TicketApiTestBase):
    def setUp(self):
        super().setUp()
        self.ticket = Ticket.objects.create(
            author=self.reporter1,
            category=self.cat_av,
            title='Concurrent issue',
            description='Issue details',
            location='Room 204',
        )

    def _advance_after_object_lookup(self, original_get_object, view):
        ticket = original_get_object(view)
        Ticket.objects.filter(pk=ticket.pk).update(
            status=Ticket.Status.IN_PROGRESS,
            updated_at=timezone.now(),
        )
        return ticket

    def test_content_patch_cannot_overwrite_a_concurrent_status_transition(self):
        self.client.force_authenticate(user=self.reporter1)
        original = TicketViewSet.get_object

        with patch(
            'tickets.views.TicketViewSet.get_object',
            autospec=True,
            side_effect=lambda view: self._advance_after_object_lookup(original, view),
        ):
            response = self.client.patch(
                self.ticket_detail_url(self.ticket.pk),
                data={'title': 'Stale title'},
                format='json',
            )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.IN_PROGRESS)
        self.assertEqual(self.ticket.title, 'Concurrent issue')

    def test_delete_cannot_remove_a_ticket_after_concurrent_status_transition(self):
        self.client.force_authenticate(user=self.reporter1)
        original = TicketViewSet.get_object
        with patch(
            'tickets.views.TicketViewSet.get_object',
            autospec=True,
            side_effect=lambda view: self._advance_after_object_lookup(original, view),
        ):
            response = self.client.delete(self.ticket_detail_url(self.ticket.pk))

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.IN_PROGRESS)
        self.assertEqual(self.ticket.priority, Ticket.Priority.MEDIUM)


class TicketFilterAndStatsTests(TicketApiTestBase):
    def setUp(self):
        super().setUp()
        self.t1 = Ticket.objects.create(
            author=self.reporter1,
            category=self.cat_av,
            title='Projector lamp dim',
            description='Image faded in morning',
            location='Room 204',
            status=Ticket.Status.OPEN,
            priority=Ticket.Priority.HIGH,
        )
        self.t2 = Ticket.objects.create(
            author=self.reporter1,
            category=self.cat_net,
            title='Wi-Fi drops frequently',
            description='Laptop loses DHCP lease',
            location='Library Wing',
            status=Ticket.Status.IN_PROGRESS,
            priority=Ticket.Priority.MEDIUM,
        )
        self.t3 = Ticket.objects.create(
            author=self.reporter2,
            category=self.cat_av,
            title='Speaker buzzes',
            description='Audio hum on podium projector line',
            location='Auditorium',
            status=Ticket.Status.RESOLVED,
            priority=Ticket.Priority.LOW,
        )

    def test_search_filters_ordering_and_isolation(self):
        self.client.force_authenticate(user=self.technician)

        # Default ordering: newest first (-created_at, -id).
        all_res = self.client.get(self.tickets_url)
        self.assertEqual(
            [item['id'] for item in all_res.json()],
            [self.t3.pk, self.t2.pk, self.t1.pk],
        )

        # Search across title, description, location (case-insensitive).
        title_match = self.client.get(self.tickets_url, {'search': 'LAMP'})
        self.assertEqual([i['id'] for i in title_match.json()], [self.t1.pk])

        desc_match = self.client.get(self.tickets_url, {'search': 'dhcp'})
        self.assertEqual([i['id'] for i in desc_match.json()], [self.t2.pk])

        loc_match = self.client.get(self.tickets_url, {'search': 'auditorium'})
        self.assertEqual([i['id'] for i in loc_match.json()], [self.t3.pk])

        # Empty / whitespace search safely returns all visible tickets.
        empty_search = self.client.get(self.tickets_url, {'search': '   '})
        self.assertEqual(len(empty_search.json()), 3)

        # Combined filters (search + status + priority + category).
        combined = self.client.get(
            self.tickets_url,
            {
                'search': 'projector',
                'status': Ticket.Status.OPEN,
                'priority': Ticket.Priority.HIGH,
                'category': str(self.cat_av.pk),
            },
        )
        self.assertEqual([i['id'] for i in combined.json()], [self.t1.pk])

        # Valid nonexistent category ID returns empty list.
        nonexistent_cat = self.client.get(self.tickets_url, {'category': '99999'})
        self.assertEqual(nonexistent_cat.status_code, status.HTTP_200_OK)
        self.assertEqual(nonexistent_cat.json(), [])

        # Invalid filter values return 400.
        for bad_params in [
            {'status': 'UNKNOWN'},
            {'priority': 'CRITICAL'},
            {'category': 'abc'},
            {'category': '0'},
            {'category': '-3'},
        ]:
            bad_res = self.client.get(self.tickets_url, bad_params)
            self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Filtering never exposes hidden tickets to reporter1.
        self.client.force_authenticate(user=self.reporter1)
        rep1_search = self.client.get(self.tickets_url, {'search': 'projector'})
        self.assertEqual([i['id'] for i in rep1_search.json()], [self.t1.pk])

    def test_statistics_scoping_empty_state_and_mutations(self):
        # Anonymous rejected.
        self.assertEqual(
            self.client.get(self.stats_url).status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # User with zero tickets gets zeros.
        self.client.force_authenticate(user=self.admin_only)
        empty_stats = self.client.get(self.stats_url)
        self.assertEqual(empty_stats.status_code, status.HTTP_200_OK)
        self.assertIn('no-store', empty_stats.headers.get('Cache-Control', ''))
        self.assertEqual(
            empty_stats.json(),
            {'total': 0, 'open': 0, 'in_progress': 0, 'resolved': 0},
        )

        # Reporter 1 sees only own stats, even if query params are supplied.
        self.client.force_authenticate(user=self.reporter1)
        rep1_stats = self.client.get(self.stats_url, {'author': self.reporter2.pk})
        self.assertEqual(
            rep1_stats.json(),
            {'total': 2, 'open': 1, 'in_progress': 1, 'resolved': 0},
        )

        # Technician sees global stats.
        self.client.force_authenticate(user=self.technician)
        tech_stats = self.client.get(self.stats_url)
        self.assertEqual(
            tech_stats.json(),
            {'total': 3, 'open': 1, 'in_progress': 1, 'resolved': 1},
        )

        # Stats reflect creation, status change, and deletion.
        self.client.force_authenticate(user=self.reporter1)
        created = self.client.post(
            self.tickets_url,
            data={
                'title': 'New outlet issue',
                'description': 'Spark near desk',
                'location': 'Room 105',
                'category_id': self.cat_net.pk,
            },
            format='json',
        ).json()
        self.assertEqual(
            self.client.get(self.stats_url).json(),
            {'total': 3, 'open': 2, 'in_progress': 1, 'resolved': 0},
        )

        self.client.force_authenticate(user=self.technician)
        self.client.patch(
            self.ticket_status_url(self.t1.pk),
            data={'status': Ticket.Status.IN_PROGRESS},
            format='json',
        )
        self.assertEqual(
            self.client.get(self.stats_url).json(),
            {'total': 4, 'open': 1, 'in_progress': 2, 'resolved': 1},
        )

        self.client.force_authenticate(user=self.reporter1)
        self.client.delete(self.ticket_detail_url(created['id']))
        self.assertEqual(
            self.client.get(self.stats_url).json(),
            {'total': 2, 'open': 0, 'in_progress': 2, 'resolved': 0},
        )


class TicketCsrfSecurityTests(TicketApiTestBase):
    def test_unsafe_ticket_operations_enforce_csrf_with_real_session(self):
        password = _strong_pw()
        tech = User.objects.create_user(
            username='csrf_tech',
            email='csrf_tech@campus.example',
            password=password,
        )
        tech.groups.add(self.staff_group)

        csrf_client = APIClient(enforce_csrf_checks=True)

        # Obtain CSRF cookie and log in.
        csrf_res = csrf_client.get(reverse('auth-csrf'))
        pre_csrf = csrf_res.cookies['csrftoken'].value
        login_res = csrf_client.post(
            reverse('auth-login'),
            data={'username': 'csrf_tech', 'password': password},
            format='json',
            HTTP_X_CSRFTOKEN=pre_csrf,
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        rotated_csrf = login_res.cookies['csrftoken'].value

        # POST /api/tickets/ without CSRF -> 403.
        no_csrf_create = csrf_client.post(
            self.tickets_url,
            data={
                'title': 'CSRF check',
                'description': 'Body',
                'location': 'Room 1',
                'category_id': self.cat_av.pk,
            },
            format='json',
        )
        self.assertEqual(no_csrf_create.status_code, status.HTTP_403_FORBIDDEN)

        # POST /api/tickets/ with rotated CSRF -> 201.
        ok_create = csrf_client.post(
            self.tickets_url,
            data={
                'title': 'CSRF check',
                'description': 'Body',
                'location': 'Room 1',
                'category_id': self.cat_av.pk,
            },
            format='json',
            HTTP_X_CSRFTOKEN=rotated_csrf,
        )
        self.assertEqual(ok_create.status_code, status.HTTP_201_CREATED)
        ticket_id = ok_create.json()['id']

        # PATCH content without CSRF -> 403; with CSRF -> 200.
        self.assertEqual(
            csrf_client.patch(
                self.ticket_detail_url(ticket_id),
                data={'title': 'Updated'},
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            csrf_client.patch(
                self.ticket_detail_url(ticket_id),
                data={'title': 'Updated'},
                format='json',
                HTTP_X_CSRFTOKEN=rotated_csrf,
            ).status_code,
            status.HTTP_200_OK,
        )

        # PATCH status without CSRF -> 403; with CSRF -> 200.
        self.assertEqual(
            csrf_client.patch(
                self.ticket_status_url(ticket_id),
                data={'status': Ticket.Status.IN_PROGRESS},
                format='json',
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            csrf_client.patch(
                self.ticket_status_url(ticket_id),
                data={'status': Ticket.Status.IN_PROGRESS},
                format='json',
                HTTP_X_CSRFTOKEN=rotated_csrf,
            ).status_code,
            status.HTTP_200_OK,
        )

        # DELETE without CSRF -> 403 (using another OPEN ticket).
        open_ticket = Ticket.objects.create(
            author=tech,
            category=self.cat_av,
            title='Delete CSRF check',
            description='Body',
            location='Room 2',
        )
        self.assertEqual(
            csrf_client.delete(self.ticket_detail_url(open_ticket.pk)).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            csrf_client.delete(
                self.ticket_detail_url(open_ticket.pk),
                HTTP_X_CSRFTOKEN=rotated_csrf,
            ).status_code,
            status.HTTP_204_NO_CONTENT,
        )
