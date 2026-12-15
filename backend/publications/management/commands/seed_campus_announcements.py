from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from accounts.permissions import is_manager
from publications.models import Publication


class Command(BaseCommand):
    help = 'Explicitly add a few fictional CampusFix announcements for a disposable demo.'

    def add_arguments(self, parser):
        parser.add_argument('--author-id', type=int, required=True, help='Existing manager/admin user ID to own the sample posts.')

    def handle(self, *args, **options):
        author = get_user_model().objects.filter(pk=options['author_id'], is_active=True).first()
        if not author or not is_manager(author):
            raise CommandError('Author must be an existing active manager or administrator.')
        examples = [
            ('Library network maintenance', 'Wireless access in the north wing will be briefly unavailable on Saturday morning.', 'The campus network team will perform a scheduled upgrade between 08:00 and 09:00. Wired connections remain available. Please save work before maintenance begins.', Publication.Category.MAINTENANCE),
            ('Student robotics showcase', 'Student teams will present small robotics projects in the engineering hall.', 'The showcase welcomes students and staff. Bring your campus ID and follow posted room capacity instructions.', Publication.Category.COMPETITIONS),
            ('CampusFix is ready for campus reports', 'Use CampusFix to submit a maintenance issue and track its progress.', 'Include the building and room in your report. Add a clear still image when it helps explain the issue.', Publication.Category.ANNOUNCEMENTS),
        ]
        created = 0
        for title, summary, content, category in examples:
            _item, was_created = Publication.objects.get_or_create(
                title=title,
                defaults={'summary': summary, 'content': content, 'category': category, 'author': author},
            )
            created += int(was_created)
        self.stdout.write(self.style.SUCCESS(f'Added {created} fictional campus announcements. Existing posts were left unchanged.'))
