import io
import tempfile
import uuid
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse
from django.utils.crypto import get_random_string
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient, APITestCase

from accounts.permissions import STAFF_GROUP_NAME
from tickets.models import Attachment, Category, Ticket, TicketActivity

User = get_user_model()


def image_file(name='proof.png', image_format='PNG', size=(32, 24), **save_options):
    stream = io.BytesIO()
    Image.new('RGB', size, color=(35, 100, 180)).save(stream, format=image_format, **save_options)
    return SimpleUploadedFile(name, stream.getvalue(), content_type='image/png')


class TicketAttachmentApiTests(APITestCase):
    def setUp(self):
        self.temp_media = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_media.cleanup)
        self.settings_override = override_settings(PRIVATE_MEDIA_ROOT=Path(self.temp_media.name))
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)
        group, _ = Group.objects.get_or_create(name=STAFF_GROUP_NAME)
        password = f'Cf!{get_random_string(15)}8'
        self.reporter = User.objects.create_user('attach_owner', password=password)
        self.other = User.objects.create_user('attach_other', password=password)
        self.tech = User.objects.create_user('attach_tech', password=password)
        self.tech.groups.add(group)
        self.category = Category.objects.create(name='Attachment category')
        self.ticket = Ticket.objects.create(author=self.reporter, category=self.category, title='Broken light', description='Does not turn on', location='Room 4')
        self.list_url = reverse('ticket-attachments', args=[self.ticket.pk])

    def upload(self, *, user=None, url=None, file=None, **data):
        self.client.force_authenticate(user=user or self.reporter)
        return self.client.post(url or self.list_url, {'image': file or image_file(), **data}, format='multipart')

    def test_upload_reencodes_lists_and_protects_content(self):
        response = self.upload(kind='REPAIR')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.content)
        item = response.json()
        self.assertEqual(item['kind'], 'REPAIR')
        self.assertEqual(item['size'], Attachment.objects.get().image.size)
        self.assertEqual(
            self.ticket.activity.get(event_type=TicketActivity.Event.ATTACHMENT_ADDED).details,
            {'attachment_id': item['id'], 'kind': 'REPAIR'},
        )
        self.assertEqual(item['content_url'], reverse('ticket-attachment-content', args=[self.ticket.pk, item['id']]))
        stored_name = Attachment.objects.get().image.name
        self.assertNotIn('proof', stored_name)
        self.assertTrue((Path(self.temp_media.name) / stored_name).is_file())

        self.client.force_authenticate(user=self.other)
        self.assertEqual(self.client.get(self.list_url).status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(user=self.tech)
        technician_content = self.client.get(item['content_url'])
        self.assertEqual(technician_content.status_code, status.HTTP_200_OK)
        b''.join(technician_content.streaming_content)
        technician_content.close()
        self.client.force_authenticate(user=self.reporter)
        content = self.client.get(item['content_url'])
        self.assertEqual(content.status_code, status.HTTP_200_OK)
        self.assertEqual(content['Content-Type'], 'image/png')
        self.assertEqual(content['X-Content-Type-Options'], 'nosniff')
        self.assertIn('private, no-store', content['Cache-Control'])
        self.assertNotIn('/media/', item['content_url'])
        self.assertEqual(self.client.get(f'/media/{stored_name}').status_code, status.HTTP_404_NOT_FOUND)
        b''.join(content.streaming_content)
        content.close()

    def test_attachment_upload_replay_returns_existing_file_and_activity(self):
        self.client.force_authenticate(user=self.reporter)
        key = str(uuid.uuid4())
        first = self.client.post(
            self.list_url,
            {'image': image_file()},
            format='multipart',
            HTTP_IDEMPOTENCY_KEY=key,
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED)
        replay = self.client.post(
            self.list_url,
            {'image': image_file(name='different-retry.png')},
            format='multipart',
            HTTP_IDEMPOTENCY_KEY=key,
        )
        self.assertEqual(replay.status_code, status.HTTP_200_OK)
        self.assertEqual(replay.json()['id'], first.json()['id'])
        self.assertEqual(replay.json()['upload_id'], key)
        self.assertEqual(Attachment.objects.count(), 1)
        self.assertEqual(self.ticket.activity.filter(event_type=TicketActivity.Event.ATTACHMENT_ADDED).count(), 1)

    def test_rejects_fake_oversized_animated_and_oversized_dimensions(self):
        self.client.force_authenticate(user=self.reporter)
        extra_field = self.client.post(
            self.list_url,
            {'image': image_file(), 'uploader': self.tech.pk},
            format='multipart',
        )
        self.assertEqual(extra_field.status_code, status.HTTP_400_BAD_REQUEST)
        fake = SimpleUploadedFile('fake.png', b'<svg><script>alert(1)</script></svg>', content_type='image/png')
        self.assertEqual(self.client.post(self.list_url, {'image': fake}, format='multipart').status_code, status.HTTP_400_BAD_REQUEST)
        large = SimpleUploadedFile('large.png', b'x' * (5 * 1024 * 1024 + 1), content_type='image/png')
        self.assertEqual(self.client.post(self.list_url, {'image': large}, format='multipart').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.upload(file=image_file(size=(4097, 1))).status_code, status.HTTP_400_BAD_REQUEST)
        animated_io = io.BytesIO()
        # High-contrast, lossless frames ensure the WebP encoder cannot merge
        # nearly identical lossy frames into a single still image.
        frames = [
            Image.new('RGB', (16, 16), color=(255, 0, 0)),
            Image.new('RGB', (16, 16), color=(0, 0, 255)),
        ]
        frames[0].save(
            animated_io,
            format='WEBP',
            save_all=True,
            append_images=frames[1:],
            duration=[100, 100],
            loop=0,
            lossless=True,
        )
        animated_io.seek(0)
        with Image.open(animated_io) as probe:
            self.assertTrue(probe.is_animated)
            self.assertGreater(probe.n_frames, 1)
        animated_io.seek(0)
        animated = SimpleUploadedFile('moving.webp', animated_io.getvalue(), content_type='image/webp')
        self.assertEqual(self.client.post(self.list_url, {'image': animated}, format='multipart').status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Attachment.objects.count(), 0)

    def test_reencoding_removes_exif_metadata(self):
        exif = Image.Exif()
        exif[271] = 'CampusFix test camera'
        response = self.upload(file=image_file(name='camera.jpg', image_format='JPEG', exif=exif))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.content)
        stored = Attachment.objects.get()
        with Image.open(Path(self.temp_media.name) / stored.image.name) as sanitized:
            self.assertEqual(dict(sanitized.getexif()), {})

    def test_database_failure_removes_stored_file(self):
        self.client.force_authenticate(user=self.reporter)
        self.client.raise_request_exception = False
        with patch.object(Attachment, 'save', side_effect=RuntimeError('simulated database failure')):
            response = self.client.post(self.list_url, {'image': image_file()}, format='multipart')
        self.assertEqual(response.status_code, status.HTTP_500_INTERNAL_SERVER_ERROR)
        attachments_dir = Path(self.temp_media.name) / 'attachments'
        self.assertFalse(attachments_dir.exists() and any(attachments_dir.iterdir()))

    def test_five_image_limit_roles_resolved_and_authorized_delete(self):
        for _ in range(5):
            self.assertEqual(self.upload().status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.upload().status_code, status.HTTP_409_CONFLICT)
        own = Attachment.objects.first()
        delete_url = reverse('ticket-attachment-detail', args=[self.ticket.pk, own.pk])
        self.client.force_authenticate(user=self.other)
        self.assertEqual(self.client.delete(delete_url).status_code, status.HTTP_404_NOT_FOUND)
        self.client.force_authenticate(user=self.reporter)
        storage_path = Path(self.temp_media.name) / own.image.name
        self.assertTrue(storage_path.exists())
        with self.captureOnCommitCallbacks(execute=True):
            deleted = self.client.delete(delete_url)
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
        self.assertTrue(self.ticket.activity.filter(event_type=TicketActivity.Event.ATTACHMENT_REMOVED).exists())
        self.assertFalse(storage_path.exists())

        self.client.force_authenticate(user=self.tech)
        another_reporter_image = Attachment.objects.first()
        tech_delete = self.client.delete(
            reverse('ticket-attachment-detail', args=[self.ticket.pk, another_reporter_image.pk])
        )
        self.assertEqual(tech_delete.status_code, status.HTTP_403_FORBIDDEN)
        self.ticket.status = Ticket.Status.IN_PROGRESS
        self.ticket.save(update_fields=['status'])
        self.client.force_authenticate(user=self.reporter)
        owner_delete_after_work_started = self.client.delete(
            reverse('ticket-attachment-detail', args=[self.ticket.pk, another_reporter_image.pk])
        )
        self.assertEqual(owner_delete_after_work_started.status_code, status.HTTP_403_FORBIDDEN)

        progressed = Ticket.objects.create(author=self.reporter, category=self.category, title='Fan issue', description='Noise', location='Room 2', status=Ticket.Status.IN_PROGRESS)
        self.client.force_authenticate(user=self.tech)
        tech_url = reverse('ticket-attachments', args=[progressed.pk])
        tech_upload = self.upload(user=self.tech, url=tech_url)
        self.assertEqual(tech_upload.status_code, status.HTTP_201_CREATED)
        tech_attachment_id = tech_upload.json()['id']
        progressed.status = Ticket.Status.RESOLVED
        progressed.save(update_fields=['status'])
        self.assertEqual(self.upload(user=self.tech, url=tech_url).status_code, status.HTTP_403_FORBIDDEN)
        resolved_delete = self.client.delete(reverse('ticket-attachment-detail', args=[progressed.pk, tech_attachment_id]))
        self.assertEqual(resolved_delete.status_code, status.HTTP_403_FORBIDDEN)

    def test_csrf_enforced_for_multipart_session_upload(self):
        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_client.force_login(self.reporter)
        csrf_client.get(reverse('auth-csrf'))
        no_header = csrf_client.post(self.list_url, {'image': image_file()}, format='multipart')
        self.assertEqual(no_header.status_code, status.HTTP_403_FORBIDDEN)
        csrf = csrf_client.cookies['csrftoken'].value
        with_header = csrf_client.post(self.list_url, {'image': image_file()}, format='multipart', HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(with_header.status_code, status.HTTP_201_CREATED)
