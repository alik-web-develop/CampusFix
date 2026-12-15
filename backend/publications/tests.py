import io
import random
import tempfile
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.urls import reverse
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import TechnicianProfile
from accounts.permissions import get_user_capabilities, get_user_role
from tickets.models import Category, Ticket
from publications.models import Publication

User = get_user_model()


def image_upload(image_format='PNG', *, name=None, content_type=None, size=(8, 8), noise=False):
    output = io.BytesIO()
    if noise:
        pixels = random.Random(42).randbytes(size[0] * size[1] * 3)
        image = Image.frombytes('RGB', size, pixels)
    else:
        image = Image.new('RGB', size, (255, 218, 185))
    image.save(output, format=image_format, quality=100, subsampling=0) if image_format == 'JPEG' else image.save(output, format=image_format)
    extension, mime = {'JPEG': ('jpg', 'image/jpeg'), 'PNG': ('png', 'image/png'), 'WEBP': ('webp', 'image/webp')}[image_format]
    return SimpleUploadedFile(name or f'campus.{extension}', output.getvalue(), content_type=content_type or mime)


class PublicationAccessTests(TestCase):
    def setUp(self):
        self.temp_media = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp_media.cleanup)
        self.settings_override = override_settings(PRIVATE_MEDIA_ROOT=Path(self.temp_media.name))
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)
        self.student = User.objects.create_user(username='student')
        self.teacher = User.objects.create_user(username='teacher')
        self.manager = User.objects.create_user(username='manager')
        self.tech = User.objects.create_user(username='tech')
        Group.objects.get_or_create(name='Student')
        Group.objects.get_or_create(name='Teacher')
        Group.objects.get_or_create(name='Manager')
        staff, _ = Group.objects.get_or_create(name='Staff')
        self.student.groups.add(Group.objects.get(name='Student'))
        self.teacher.groups.add(Group.objects.get(name='Teacher'))
        self.manager.groups.add(Group.objects.get(name='Manager'))
        self.tech.groups.add(staff)
        TechnicianProfile.objects.get_or_create(user=self.tech)
        self.category = Category.objects.create(name='Electrical')
        self.ticket = Ticket.objects.create(author=self.student, category=self.category, title='Light out', description='Hall light is out.', location='Hall')
        self.client = APIClient()

    def test_student_and_teacher_have_equal_capabilities_but_distinct_labels(self):
        self.assertEqual(get_user_capabilities(self.student), get_user_capabilities(self.teacher))
        self.client.force_authenticate(self.teacher)
        self.assertEqual(self.client.get('/api/auth/me/').json()['display_role'], 'Teacher')
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get('/api/auth/me/').json()['display_role'], 'Student')

    def test_conflicting_role_membership_fails_closed(self):
        self.student.groups.add(Group.objects.get(name='Manager'))
        self.assertEqual(get_user_role(self.student), 'student')
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get('/api/auth/management/technicians/').status_code, 403)

    def test_only_published_content_is_readable_and_cover_is_scoped(self):
        draft = Publication.objects.create(author=self.manager, title='Draft', summary='Internal', content='Draft details')
        draft.cover.save('cover.png', image_upload(), save=True)
        published = Publication.objects.create(author=self.manager, title='Published', summary='Campus news', content='Public paragraph', status=Publication.Status.PUBLISHED)
        published.cover.save('cover.png', image_upload(), save=True)
        self.client.force_authenticate(self.student)
        listing = self.client.get('/api/publications/').json()
        self.assertEqual([item['id'] for item in listing], [published.pk])
        self.assertEqual(self.client.get(f'/api/publications/{draft.pk}/').status_code, 404)
        self.assertEqual(self.client.get(f'/api/publications/{draft.pk}/cover/').status_code, 404)
        cover = self.client.get(f'/api/publications/{published.pk}/cover/')
        self.assertEqual(cover.status_code, 200)
        b''.join(cover.streaming_content)
        cover.close()

    def test_manager_can_draft_publish_unpublish_archive_and_pin(self):
        self.client.force_authenticate(self.manager)
        unsupported = self.client.post(
            '/api/publications/management/',
            data='not a supported request body',
            content_type='text/plain',
        )
        self.assertEqual(unsupported.status_code, 415)
        forbidden = {'title': 'Science fair', 'summary': 'School-wide event', 'content': 'Details', 'category': 'competitions', 'pinned': True, 'author': 900}
        self.assertEqual(self.client.post('/api/publications/management/', forbidden, format='json').status_code, 400)
        payload = {'title': 'Science fair', 'summary': 'School-wide event', 'content': 'Details', 'category': 'competitions'}
        created = self.client.post('/api/publications/management/', payload, format='json')
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data['status'], 'draft')
        self.assertEqual(created.data['author']['id'], self.manager.pk)
        pk = created.data['id']
        updated = self.client.patch(
            f'/api/publications/management/{pk}/',
            {'summary': 'Updated school-wide event'},
            format='json',
        )
        self.assertEqual(updated.status_code, 200, updated.content)
        self.assertEqual(updated.data['summary'], 'Updated school-wide event')
        self.assertEqual(self.client.post(f'/api/publications/management/{pk}/action/', {'action': 'publish'}, format='json').status_code, 200)
        self.assertEqual(self.client.post(f'/api/publications/management/{pk}/action/', {'action': 'pin'}, format='json').data['is_pinned'], True)
        self.assertEqual(self.client.post(f'/api/publications/management/{pk}/action/', {'action': 'unpublish'}, format='json').data['status'], 'draft')
        self.assertEqual(self.client.post(f'/api/publications/management/{pk}/action/', {'action': 'archive'}, format='json').data['status'], 'archived')
        self.assertEqual(self.client.get(f'/api/publications/{pk}/').status_code, 404)

    def test_students_cannot_manage_and_manager_cannot_grant_roles(self):
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get('/api/publications/management/').status_code, 403)
        self.client.force_authenticate(self.manager)
        self.assertEqual(self.client.patch(f'/api/auth/management/roles/{self.student.pk}/', {'role': 'technician'}, format='json').status_code, 403)

    def test_unavailable_technician_cannot_be_assigned(self):
        self.client.force_authenticate(self.manager)
        unavailable = self.client.patch(
            f'/api/auth/management/technicians/{self.tech.pk}/',
            {'is_available': False},
            format='json',
        )
        self.assertEqual(unavailable.status_code, 200)
        self.assertFalse(TechnicianProfile.objects.get(user_id=self.tech.pk).is_available)
        response = self.client.patch(f'/api/tickets/{self.ticket.pk}/assignment/', {'assignee_id': self.tech.pk}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_manager_directory_returns_workload_and_changes_availability(self):
        self.client.force_authenticate(self.manager)
        rows = self.client.get('/api/auth/management/technicians/').json()
        technician = next(row for row in rows if row['id'] == self.tech.pk)
        self.assertEqual(technician['open_count'], 0)
        self.assertEqual(technician['total_count'], 0)
        response = self.client.patch(f'/api/auth/management/technicians/{self.tech.pk}/', {'is_available': False}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.data['is_available'])
        self.assertFalse(TechnicianProfile.objects.get(user_id=self.tech.pk).is_available)

    def test_unavailable_manager_update_preserves_existing_assignments_and_denies_students(self):
        self.ticket.assignee = self.tech
        self.ticket.save(update_fields=['assignee'])

        self.client.force_authenticate(self.student)
        denied = self.client.patch(
            f'/api/auth/management/technicians/{self.tech.pk}/',
            {'is_available': False},
            format='json',
        )
        self.assertEqual(denied.status_code, 403)
        self.assertTrue(TechnicianProfile.objects.get(user_id=self.tech.pk).is_available)

        self.client.force_authenticate(self.manager)
        updated = self.client.patch(
            f'/api/auth/management/technicians/{self.tech.pk}/',
            {'is_available': False},
            format='json',
        )
        self.assertEqual(updated.status_code, 200)
        self.assertFalse(TechnicianProfile.objects.get(user_id=self.tech.pk).is_available)
        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.assignee_id, self.tech.pk)

    def create_publication(self, *, cover=None, **overrides):
        payload = {
            'title': 'Campus photo story',
            'summary': 'Updates from campus',
            'content': 'A short article.',
            'category': 'announcements',
            **overrides,
        }
        if cover is not None:
            payload['cover'] = cover
        return self.client.post('/api/publications/management/', payload, format='multipart')

    def test_jpeg_jpg_and_jpeg_extension_png_and_webp_are_stored_and_served(self):
        self.client.force_authenticate(self.manager)
        uploads = [
            ('JPEG', 'photo.jpg', 'image/jpeg', 'image/jpeg'),
            ('JPEG', 'photo.jpeg', 'image/jpeg', 'image/jpeg'),
            ('PNG', 'photo.png', 'image/png', 'image/png'),
            ('WEBP', 'photo.webp', 'image/webp', 'image/webp'),
        ]
        for image_format, filename, declared_type, expected_type in uploads:
            with self.subTest(filename=filename):
                response = self.create_publication(cover=image_upload(image_format, name=filename, content_type=declared_type))
                self.assertEqual(response.status_code, 201, response.content)
                item = Publication.objects.get(pk=response.data['id'])
                stored_path = Path(self.temp_media.name) / item.cover.name
                self.assertTrue(stored_path.is_file())
                cover = self.client.get(response.data['cover_url'])
                self.assertEqual(cover.status_code, 200)
                self.assertEqual(cover['Content-Type'], expected_type)
                self.assertEqual(cover['X-Content-Type-Options'], 'nosniff')
                self.assertIn('private, no-store', cover['Cache-Control'])
                body = b''.join(cover.streaming_content)
                cover.close()
                with Image.open(io.BytesIO(body)) as decoded:
                    self.assertEqual(decoded.format, image_format)

    def test_content_detection_ignores_spoofed_filename_and_declared_mime(self):
        self.client.force_authenticate(self.manager)
        response = self.create_publication(cover=image_upload('JPEG', name='photo.png', content_type='image/png'))
        self.assertEqual(response.status_code, 201, response.content)
        item = Publication.objects.get(pk=response.data['id'])
        self.assertTrue(item.cover.name.endswith('.jpg'))
        cover = self.client.get(response.data['cover_url'])
        self.assertEqual(cover['Content-Type'], 'image/jpeg')
        cover.close()

    def test_large_supported_original_is_reencoded_with_publication_limits(self):
        self.client.force_authenticate(self.manager)
        original = image_upload('JPEG', size=(2400, 1600), noise=True)
        self.assertGreater(original.size, 5 * 1024 * 1024)
        response = self.create_publication(cover=original)
        self.assertEqual(response.status_code, 201, response.content)
        item = Publication.objects.get(pk=response.data['id'])
        self.assertLessEqual(item.cover.size, 5 * 1024 * 1024)
        with Image.open(Path(self.temp_media.name) / item.cover.name) as decoded:
            self.assertLessEqual(max(decoded.size), 2560)
            self.assertLessEqual(decoded.width * decoded.height, 50_000_000)

    def test_sanitized_cover_output_still_obeys_five_mib_storage_cap(self):
        self.client.force_authenticate(self.manager)
        lossless_noise = image_upload('PNG', size=(2000, 2000), noise=True)
        self.assertLessEqual(lossless_noise.size, 25 * 1024 * 1024)
        response = self.create_publication(cover=lossless_noise)
        self.assertEqual(response.status_code, 400)
        self.assertIn('5 mib storage limit', str(response.data).lower())
        self.assertEqual(Publication.objects.count(), 0)

    def test_corrupt_and_over_dimension_covers_return_specific_errors(self):
        self.client.force_authenticate(self.manager)
        corrupt = SimpleUploadedFile('bad.jpg', b'not an image', content_type='image/jpeg')
        bad_response = self.create_publication(cover=corrupt)
        self.assertEqual(bad_response.status_code, 400)
        self.assertIn('valid supported image', str(bad_response.data).lower())
        large = image_upload('JPEG', size=(2561, 100))
        large_response = self.create_publication(cover=large)
        self.assertEqual(large_response.status_code, 400)
        self.assertIn('dimensions exceed', str(large_response.data).lower())
        self.assertEqual(Publication.objects.count(), 0)

    def test_creation_without_cover_and_unpublished_cover_permissions(self):
        self.client.force_authenticate(self.manager)
        created = self.create_publication()
        self.assertEqual(created.status_code, 201)
        self.assertIsNone(created.data['cover_url'])
        draft = Publication.objects.get(pk=created.data['id'])
        draft.cover.save('draft.png', image_upload(), save=True)
        archived = Publication.objects.create(author=self.manager, title='Archived', summary='Old', content='Old item', status=Publication.Status.ARCHIVED)
        archived.cover.save('archived.png', image_upload(), save=True)
        self.client.force_authenticate(self.student)
        self.assertEqual(self.client.get(f'/api/publications/{draft.pk}/cover/').status_code, 404)
        self.assertEqual(self.client.get(f'/api/publications/{archived.pk}/cover/').status_code, 404)
        self.client.force_authenticate(self.manager)
        for publication in (draft, archived):
            cover = self.client.get(f'/api/publications/{publication.pk}/cover/')
            self.assertEqual(cover.status_code, 200)
            b''.join(cover.streaming_content)
            cover.close()

    def test_database_failure_cleans_new_cover_file(self):
        self.client.force_authenticate(self.manager)
        self.client.raise_request_exception = False
        with patch.object(Publication, 'save', side_effect=RuntimeError('simulated database failure')):
            response = self.create_publication(cover=image_upload('PNG'))
        self.assertEqual(response.status_code, 500)
        cover_dir = Path(self.temp_media.name) / 'publication-covers'
        self.assertFalse(cover_dir.exists() and any(cover_dir.iterdir()))
        self.assertEqual(Publication.objects.count(), 0)

    def test_failed_replacement_preserves_old_cover_and_successful_replace_or_remove_cleans_files(self):
        self.client.force_authenticate(self.manager)
        created = self.create_publication(cover=image_upload('PNG'))
        self.assertEqual(created.status_code, 201, created.content)
        publication = Publication.objects.get(pk=created.data['id'])
        old_name = publication.cover.name
        old_path = Path(self.temp_media.name) / old_name
        bad = SimpleUploadedFile('corrupt.png', b'invalid', content_type='image/png')
        failed = self.client.patch(f"/api/publications/management/{publication.pk}/", {'cover': bad}, format='multipart')
        self.assertEqual(failed.status_code, 400)
        publication.refresh_from_db()
        self.assertEqual(publication.cover.name, old_name)
        self.assertTrue(old_path.is_file())

        self.client.raise_request_exception = False
        with patch.object(Publication, 'save', side_effect=RuntimeError('simulated database failure')):
            failed_during_save = self.client.patch(
                f'/api/publications/management/{publication.pk}/',
                {'cover': image_upload('WEBP')},
                format='multipart',
            )
        self.assertEqual(failed_during_save.status_code, 500)
        publication.refresh_from_db()
        self.assertEqual(publication.cover.name, old_name)
        self.assertTrue(old_path.is_file())
        cover_dir = Path(self.temp_media.name) / 'publication-covers'
        self.assertEqual(sorted(path.name for path in cover_dir.iterdir()), [Path(old_name).name])
        self.client.raise_request_exception = True

        with self.captureOnCommitCallbacks(execute=True):
            replaced = self.client.patch(
                f"/api/publications/management/{publication.pk}/",
                {'title': 'Updated story', 'cover': image_upload('WEBP')},
                format='multipart',
            )
        self.assertEqual(replaced.status_code, 200, replaced.content)
        self.assertNotEqual(replaced.data['cover_url'], created.data['cover_url'])
        publication.refresh_from_db()
        self.assertNotEqual(publication.cover.name, old_name)
        self.assertFalse(old_path.exists())
        new_name = publication.cover.name
        new_path = Path(self.temp_media.name) / new_name
        self.assertTrue(new_path.is_file())
        with self.captureOnCommitCallbacks(execute=True):
            removed = self.client.patch(
                f"/api/publications/management/{publication.pk}/",
                {'remove_cover': 'true'},
                format='multipart',
            )
        self.assertEqual(removed.status_code, 200, removed.content)
        publication.refresh_from_db()
        self.assertFalse(publication.cover)
        self.assertFalse(new_path.exists())

