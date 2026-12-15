import tempfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management import call_command, CommandError
from django.test import TestCase

from publications.models import Publication


class SeedPublicationsCommandTests(TestCase):
    def setUp(self):
        self.manager = get_user_model().objects.create_user(username='demo_manager')
        group, _ = Group.objects.get_or_create(name='Manager')
        self.manager.groups.add(group)
        self.image_dir = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__('shutil').rmtree(self.image_dir, ignore_errors=True))

    def test_missing_covers_fail_without_writing_unless_explicitly_allowed(self):
        with self.assertRaises(CommandError):
            call_command('seed_publications', image_dir=self.image_dir)
        self.assertEqual(Publication.objects.count(), 0)

        call_command('seed_publications', image_dir=self.image_dir, without_covers=True)
        self.assertEqual(Publication.objects.count(), 8)
        featured = Publication.objects.get(title='Campus Innovation Week 2026')
        self.assertTrue(featured.is_pinned)
        self.assertEqual(featured.status, Publication.Status.PUBLISHED)
        self.assertFalse(featured.cover)

    def test_dry_run_and_rerun_preserve_existing_publications(self):
        Publication.objects.create(
            title='Campus Innovation Week 2026', summary='User-owned item',
            content='Keep this record unchanged.', author=self.manager,
        )
        call_command('seed_publications', image_dir=self.image_dir, dry_run=True, without_covers=True)
        self.assertEqual(Publication.objects.count(), 1)

        call_command('seed_publications', image_dir=self.image_dir, without_covers=True)
        call_command('seed_publications', image_dir=self.image_dir, without_covers=True)
        self.assertEqual(Publication.objects.count(), 8)
        existing = Publication.objects.get(title='Campus Innovation Week 2026')
        self.assertEqual(existing.summary, 'User-owned item')

    def test_command_requires_an_existing_publication_manager(self):
        self.manager.groups.clear()
        with self.assertRaises(CommandError):
            call_command('seed_publications', image_dir=self.image_dir, without_covers=True)
        self.assertEqual(Publication.objects.count(), 0)
