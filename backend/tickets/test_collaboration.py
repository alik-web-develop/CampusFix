from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.permissions import STAFF_GROUP_NAME
from tickets.models import Category, Ticket, TicketActivity

User = get_user_model()


class TicketCollaborationApiTests(APITestCase):
    def setUp(self):
        self.staff, _ = Group.objects.get_or_create(name=STAFF_GROUP_NAME)
        self.reporter = User.objects.create_user(username='collab_reporter', password='valid-pass-123!')
        self.other_reporter = User.objects.create_user(username='collab_other', password='valid-pass-123!')
        self.technician = User.objects.create_user(username='collab_tech', password='valid-pass-123!')
        self.technician.groups.add(self.staff)
        self.technician2 = User.objects.create_user(username='collab_tech2', password='valid-pass-123!')
        self.technician2.groups.add(self.staff)
        self.inactive_technician = User.objects.create_user(
            username='collab_inactive', password='valid-pass-123!', is_active=False,
        )
        self.inactive_technician.groups.add(self.staff)
        self.admin_only = User.objects.create_user(
            username='collab_admin', password='valid-pass-123!', is_staff=True,
        )
        self.category = Category.objects.create(name='Collaboration')
        self.ticket = Ticket.objects.create(
            author=self.reporter,
            category=self.category,
            title='Broken door',
            description='The door will not close.',
            location='Building A',
        )

    def ticket_url(self, ticket=None):
        return reverse('ticket-detail', args=[(ticket or self.ticket).pk])

    def comments_url(self, ticket=None):
        return reverse('ticket-comments', args=[(ticket or self.ticket).pk])

    def activity_url(self, ticket=None):
        return reverse('ticket-activity', args=[(ticket or self.ticket).pk])

    def assignment_url(self, ticket=None):
        return reverse('ticket-assignment', args=[(ticket or self.ticket).pk])

    def test_creation_edit_assignment_comments_and_status_are_recorded_safely(self):
        self.client.force_authenticate(self.reporter)
        created = self.client.post(reverse('ticket-list'), {
            'title': '  Leaking sink ', 'description': 'Private report text',
            'location': 'Room 5', 'category_id': self.category.pk,
        }, format='json')
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        ticket_id = created.json()['id']
        new_ticket = Ticket.objects.get(pk=ticket_id)
        self.assertIsNone(new_ticket.assignee_id)
        self.assertIsNone(new_ticket.resolved_at)
        self.assertEqual(new_ticket.activity.get().event_type, TicketActivity.Event.TICKET_CREATED)

        edit = self.client.patch(reverse('ticket-detail', args=[ticket_id]), {
            'title': 'Sink leak updated', 'description': 'Do not put this text in audit details',
        }, format='json')
        self.assertEqual(edit.status_code, status.HTTP_200_OK)
        content_event = new_ticket.activity.get(event_type=TicketActivity.Event.CONTENT_UPDATED)
        self.assertIn('title', content_event.details['changed_fields'])
        self.assertNotIn('Do not put this text in audit details', str(content_event.details))

        self.client.force_authenticate(self.technician)
        assignment = self.client.patch(reverse('ticket-assignment', args=[ticket_id]), {
            'assignee_id': self.technician.pk,
        }, format='json')
        self.assertEqual(assignment.status_code, status.HTTP_200_OK)
        self.assertEqual(assignment.json()['assignee']['id'], self.technician.pk)
        self.assertTrue(new_ticket.activity.filter(event_type=TicketActivity.Event.ASSIGNED).exists())

        comment = self.client.post(reverse('ticket-comments', args=[ticket_id]), {
            'body': '  Technician update  ',
        }, format='json')
        self.assertEqual(comment.status_code, status.HTTP_201_CREATED)
        self.assertEqual(comment.json()['body'], 'Technician update')
        self.assertTrue(new_ticket.activity.filter(event_type=TicketActivity.Event.COMMENT_ADDED).exists())
        comment_event = new_ticket.activity.get(event_type=TicketActivity.Event.COMMENT_ADDED)
        self.assertNotIn('Technician update', str(comment_event.details))

        moved = self.client.patch(reverse('ticket-status', args=[ticket_id]), {
            'status': Ticket.Status.IN_PROGRESS, 'priority': Ticket.Priority.HIGH,
        }, format='json')
        self.assertEqual(moved.status_code, status.HTTP_200_OK)
        resolved = self.client.patch(reverse('ticket-status', args=[ticket_id]), {
            'status': Ticket.Status.RESOLVED,
        }, format='json')
        self.assertEqual(resolved.status_code, status.HTTP_200_OK)
        new_ticket.refresh_from_db()
        self.assertIsNotNone(new_ticket.resolved_at)
        event_types = set(new_ticket.activity.values_list('event_type', flat=True))
        self.assertTrue({TicketActivity.Event.STATUS_CHANGED, TicketActivity.Event.PRIORITY_CHANGED}.issubset(event_types))
        history = self.client.get(reverse('ticket-activity', args=[ticket_id]))
        self.assertEqual(history.status_code, status.HTTP_200_OK)
        self.assertNotIn('Technician update', str(history.json()))
        self.assertEqual(self.client.patch(reverse('ticket-activity', args=[ticket_id]), {}, format='json').status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(self.client.delete(reverse('ticket-activity', args=[ticket_id])).status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(self.client.post(reverse('ticket-comments', args=[ticket_id]), {'body': 'late'}, format='json').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.patch(reverse('ticket-assignment', args=[ticket_id]), {'assignee_id': None}, format='json').status_code, status.HTTP_403_FORBIDDEN)

    def test_technician_list_assignment_validation_and_visibility(self):
        self.client.force_authenticate(self.reporter)
        self.assertEqual(self.client.get(reverse('technician-list')).status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.patch(self.assignment_url(), {'assignee_id': self.technician.pk}, format='json').status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(self.technician)
        response = self.client.get(reverse('technician-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            response.json(),
            [
                {'id': self.technician.pk, 'username': self.technician.username},
                {'id': self.technician2.pk, 'username': self.technician2.username},
            ],
        )
        for payload in ({}, {'assignee_id': str(self.technician.pk)}, {'assignee_id': True}, {'assignee_id': self.reporter.pk}, {'assignee_id': self.inactive_technician.pk}, {'assignee_id': None, 'author_id': self.technician.pk}):
            result = self.client.patch(self.assignment_url(), payload, format='json')
            self.assertEqual(result.status_code, status.HTTP_400_BAD_REQUEST, payload)

        self.assertEqual(self.client.get(reverse('ticket-list'), {'assigned': 'me'}).json(), [])
        self.client.patch(self.assignment_url(), {'assignee_id': self.technician.pk}, format='json')
        self.assertEqual(len(self.client.get(reverse('ticket-list'), {'assigned': 'me'}).json()), 1)
        reassigned = self.client.patch(self.assignment_url(), {'assignee_id': self.technician2.pk}, format='json')
        self.assertEqual(reassigned.status_code, status.HTTP_200_OK)
        self.assertEqual(reassigned.json()['assignee']['id'], self.technician2.pk)
        unassigned = self.client.patch(self.assignment_url(), {'assignee_id': None}, format='json')
        self.assertEqual(unassigned.status_code, status.HTTP_200_OK)
        self.assertIsNone(unassigned.json()['assignee'])
        self.assertTrue(self.ticket.activity.filter(event_type=TicketActivity.Event.UNASSIGNED).exists())
        self.client.force_authenticate(self.reporter)
        self.assertEqual(self.client.patch(self.ticket_url(), {'assignee_id': None}, format='json').status_code, status.HTTP_400_BAD_REQUEST)

        self.client.force_authenticate(self.other_reporter)
        self.assertEqual(self.client.get(self.comments_url()).status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(self.client.get(self.activity_url()).status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(self.admin_only)
        self.assertEqual(self.client.get(reverse('technician-list')).status_code, status.HTTP_403_FORBIDDEN)

    def test_comments_are_trimmed_plain_text_strict_and_read_only(self):
        self.client.force_authenticate(self.reporter)
        for payload in ({'body': '  '}, {'body': '<script>alert(1)</script>', 'author_id': self.technician.pk}, {'body': 'x' * 2001}):
            result = self.client.post(self.comments_url(), payload, format='json')
            self.assertEqual(result.status_code, status.HTTP_400_BAD_REQUEST)
        comment = self.client.post(self.comments_url(), {'body': '  <b>plain text</b>  '}, format='json')
        self.assertEqual(comment.status_code, status.HTTP_201_CREATED)
        self.assertEqual(comment.json()['body'], '<b>plain text</b>')
        self.assertEqual(self.client.get(self.comments_url()).json()[0]['body'], '<b>plain text</b>')
        comment_url = reverse('ticket-comments', args=[self.ticket.pk])
        self.assertEqual(self.client.patch(comment_url, {'body': 'changed'}, format='json').status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(self.client.delete(comment_url).status_code, status.HTTP_405_METHOD_NOT_ALLOWED)

    def test_historical_resolved_ticket_has_no_invented_resolution_time_and_has_no_history_backfill(self):
        self.ticket.status = Ticket.Status.RESOLVED
        self.ticket.save(update_fields=['status'])
        self.ticket.refresh_from_db()
        self.assertIsNone(self.ticket.resolved_at)
        self.assertFalse(self.ticket.activity.exists())
        self.client.force_authenticate(self.reporter)
        self.assertIsNone(self.client.get(self.ticket_url()).json()['resolved_at'])
        self.assertEqual(self.client.get(self.activity_url()).json(), [])

    def test_assignment_filter_is_technician_only_and_comment_hidden_objects_are_404(self):
        self.client.force_authenticate(self.reporter)
        response = self.client.get(reverse('ticket-list'), {'assigned': 'me'})
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        foreign = Ticket.objects.create(author=self.other_reporter, category=self.category, title='Other', description='Other', location='B')
        self.client.force_authenticate(self.reporter)
        self.assertEqual(self.client.post(self.comments_url(foreign), {'body': 'hello'}, format='json').status_code, status.HTTP_404_NOT_FOUND)

    def test_comment_submission_keeps_session_csrf_protection(self):
        from rest_framework.test import APIClient

        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_client.force_login(self.reporter)
        csrf_client.get(reverse('auth-csrf'))
        denied = csrf_client.post(self.comments_url(), {'body': 'Needs CSRF'}, format='json')
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
        token = csrf_client.cookies['csrftoken'].value
        accepted = csrf_client.post(
            self.comments_url(), {'body': 'Protected comment'}, format='json', HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(accepted.status_code, status.HTTP_201_CREATED)

        csrf_client.logout()
        csrf_client.force_login(self.technician)
        csrf_client.get(reverse('auth-csrf'))
        denied_assignment = csrf_client.patch(self.assignment_url(), {'assignee_id': self.technician.pk}, format='json')
        self.assertEqual(denied_assignment.status_code, status.HTTP_403_FORBIDDEN)
        assignment_token = csrf_client.cookies['csrftoken'].value
        allowed_assignment = csrf_client.patch(
            self.assignment_url(), {'assignee_id': self.technician.pk}, format='json',
            HTTP_X_CSRFTOKEN=assignment_token,
        )
        self.assertEqual(allowed_assignment.status_code, status.HTTP_200_OK)

