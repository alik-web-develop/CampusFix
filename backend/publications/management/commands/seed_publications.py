"""Explicitly seed fictional CampusFix demo publications from local cover files."""

from datetime import date, datetime, time
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.files import File
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.permissions import has_capability
from publications.models import Publication
from tickets.attachment_services import sanitize_image


DEMO_IMAGE_DIR = Path(__file__).resolve().parents[2] / 'demo_publication_images'
MAX_COVER_INPUT_BYTES = 25 * 1024 * 1024
MAX_COVER_OUTPUT_BYTES = 5 * 1024 * 1024
MAX_COVER_DIMENSION = 2560
MAX_COVER_PIXELS = 50_000_000

PUBLICATIONS = (
    {
        'title': 'Campus Innovation Week 2026', 'image': 'campus-innovation-week-2026.jpg',
        'summary': 'A fictional week-long showcase brings together student prototypes, accessible technology ideas, and hands-on demonstrations. Explore the exhibits, meet project teams, and see how small experiments can address everyday campus needs.',
        'content': "Campus Innovation Week is a fictional demonstration programme created to show how CampusFix can share campus news. The imagined week brings student-led prototypes and practical technology ideas into a shared exhibition space. Visitors can explore small robotics builds, low-cost sensor projects, assistive design concepts, and early software demonstrations. Each display is presented as work in progress, with a short explanation of the problem it addresses and the next question its team hopes to investigate.\n\nThe sample schedule includes an open exhibition, a guided tour of the prototype area, and a discussion about responsible design. The programme is deliberately illustrative: it is not an announcement from a real institution, and no registration or attendance is being offered. In a real event, organizers would publish confirmed room access, accessibility arrangements, safety guidance, and contact details before inviting visitors.\n\nThis featured demo article illustrates how a publication can combine a concise overview with fuller context and a protected cover image. Readers can use it to explore the fictional campus feed; no displayed dates or activities should be treated as verified school information.",
        'category': Publication.Category.TECHNOLOGY, 'published': date(2026, 12, 15), 'event': date(2026, 12, 18), 'pinned': True,
    },
    {
        'title': 'Introduction to Artificial Intelligence Workshop', 'image': 'introduction-to-ai-workshop.jpg',
        'summary': 'This fictional beginner session introduces machine learning through simple examples, careful discussion of limitations, and a guided look at how training data shapes a model’s results.',
        'content': "This fictional workshop is designed as an accessible first look at artificial intelligence for students with different levels of technical experience. A short introduction explains the difference between a rule-based program and a model that learns patterns from examples. Demonstrations use small, non-sensitive sample datasets so participants can see how changing the examples can change a model’s output.\n\nThe session also makes room for questions about accuracy, bias, privacy, and the limits of automated predictions. Participants are encouraged to treat generated results as suggestions that need review, rather than as facts. A guided activity asks small groups to identify what information a simple classifier would need and where its mistakes might cause harm. No personal or student records are used in this fictional exercise.\n\nThe sample event is illustrative content for the CampusFix demo and is not a confirmed institutional workshop. A real organizer would add the verified facilitator, room, accessibility information, equipment requirements, and registration details before publication. The article demonstrates how an event page can explain both the learning goal and the practical boundaries of a technology topic.",
        'category': Publication.Category.TECHNOLOGY, 'published': date(2026, 12, 12), 'event': date(2027, 1, 12), 'pinned': False,
    },
    {
        'title': 'Annual Mathematics Olympiad', 'image': 'annual-mathematics-olympiad.jpg',
        'summary': 'A fictional mathematics challenge invites participants to solve problems in number theory, geometry, and logic. The sample article explains the format and preparation guidance without implying a real registration.',
        'content': "The Annual Mathematics Olympiad is a fictional campus announcement prepared for this demonstration feed. Its sample format combines individual problem-solving with an optional team discussion after the timed round. Problems are imagined across number theory, geometry, combinatorics, and mathematical reasoning, with clear instructions intended to reward explanation as well as a final answer.\n\nA real competition would publish eligibility, duration, allowed materials, scoring rules, room assignments, and accommodations in advance. This demo does not set those details or accept entries. Instead, it illustrates the kind of practical information a reliable event notice should make easy to find. Participants preparing for a similar challenge might review core concepts, practice showing each step, and bring questions about any unclear instruction to the organizer before the event.\n\nThe fictional date in the feed is part of the sample publication timeline only. No school, department, or competition organizer has verified or announced this event. The page is included to demonstrate category filtering, article reading, and the display of an optional event date in CampusFix.",
        'category': Publication.Category.COMPETITIONS, 'published': date(2026, 12, 9), 'event': date(2027, 1, 20), 'pinned': False,
    },
    {
        'title': 'Campus Programming Challenge', 'image': 'campus-programming-challenge.jpg',
        'summary': 'A fictional collaborative coding challenge focuses on clear problem-solving, readable code, and teamwork. The article outlines a sample format and responsible participation expectations.',
        'content': "This fictional programming challenge gives small teams a sequence of practical coding puzzles to solve within a shared time window. The sample tasks are imagined to emphasize careful reading, useful test cases, and explaining trade-offs rather than relying on obscure tricks. Teams can divide work, compare approaches, and use a final review period to check that their solutions handle ordinary edge cases.\n\nA real challenge would state supported languages, permitted references, collaboration rules, judging criteria, and accessibility arrangements before participants sign up. This demo does not provide a live contest environment, collect submissions, or identify an organizer. It demonstrates how an informative campus post can set expectations and make the format understandable before an event begins.\n\nFor a healthy team experience, participants should communicate their reasoning, share credit, and avoid putting private credentials or personal data into code samples. The fictional schedule shown with this article is included only to make the demonstration news feed feel coherent. It is not a verified announcement or an invitation to attend an actual campus event.",
        'category': Publication.Category.COMPETITIONS, 'published': date(2026, 12, 6), 'event': date(2027, 1, 24), 'pinned': False,
    },
    {
        'title': 'Winter Campus Festival', 'image': 'winter-campus-festival.jpg',
        'summary': 'A fictional seasonal gathering brings warm lights, student-made decorations, and low-key indoor activities to the winter calendar. The sample notice highlights planning and access details.',
        'content': "The Winter Campus Festival is a fictional seasonal event for the CampusFix demonstration. Its imagined programme pairs a modest display of winter lights with student-made decorations, a warm indoor meeting area, and a series of short creative activities. The emphasis is on a welcoming atmosphere and a schedule that leaves room for visitors to arrive, browse, and take a break without needing to follow a tightly packed programme.\n\nA real event notice should confirm the venue, opening hours, accessibility, capacity, weather plan, and any food or transport arrangements. Organizers should also explain how decorations are installed safely and how visitors can ask for assistance. Those details are not supplied here because this is not a real school announcement; the article instead demonstrates how a future organizer could present useful event context.\n\nThe publication date and event date belong to a fictional example timeline. No actual festival is being announced, and no attendance should be planned from this sample. The cover uses a seasonal scene without people so the demo remains privacy-conscious while showing how a publication image appears in the feed.",
        'category': Publication.Category.SCHOOL_EVENTS, 'published': date(2026, 12, 3), 'event': date(2026, 12, 20), 'pinned': False,
    },
    {
        'title': 'New Student Collaboration Space', 'image': 'new-student-collaboration-space.jpg',
        'summary': 'A fictional campus update introduces a flexible study area with shared tables, quiet corners, and practical booking guidance. It shows the kind of details that help students use a new space.',
        'content': "This fictional update describes a proposed collaboration space intended to support group study and quiet individual work. The imagined room includes movable tables, accessible seating, power outlets, a small whiteboard area, and a quieter corner for focused reading. The layout is described as flexible so small project groups can work together without making the whole room feel like a meeting space.\n\nA useful real opening notice would confirm the building and floor, operating hours, capacity, accessibility features, noise expectations, and whether reservations are needed. It should also explain how to report a maintenance issue, such as a damaged chair or an outlet that is not working. Those operational details are intentionally not invented here because this content is a fictional product demonstration rather than a verified campus update.\n\nThe article illustrates how a facilities platform can present a change in the learning environment alongside the practical information readers need. The date in the feed is part of a sample chronology only. The empty study-room cover contains no identifiable people and helps show how a protected campus photograph is rendered after publication.",
        'category': Publication.Category.SCHOOL_EVENTS, 'published': date(2026, 11, 29), 'event': None, 'pinned': False,
    },
    {
        'title': 'Computer Lab Equipment Upgrade', 'image': 'computer-lab-equipment-upgrade.jpg',
        'summary': 'A fictional maintenance notice describes a phased refresh of lab workstations, with inventory checks, staged setup, and clear guidance for reporting equipment problems.',
        'content': "This fictional maintenance update outlines a sample plan for refreshing equipment in a campus computer laboratory. The imagined work begins with an inventory of workstations and peripherals, followed by staged setup and basic checks of displays, keyboards, network access, and accessible input options. A phased approach helps keep some capacity available while equipment is inspected and configured.\n\nA real notice should identify the affected room, exact service window, expected interruption, and a contact for urgent questions. It should also explain how existing work is protected, whether users need to sign out, and where classes can meet if a lab is temporarily unavailable. No real laboratory, inventory, or service window is represented by this article; these details are examples of responsible communication around campus maintenance.\n\nAfter work is complete, a genuine update could summarize what changed and how to report a fault. The fictional publication is categorized as maintenance to demonstrate the news filter and article layout. Its cover image depicts equipment only and is intended to avoid showing students, staff, screens with personal data, or other identifiable information.",
        'category': Publication.Category.MAINTENANCE, 'published': date(2026, 11, 25), 'event': None, 'pinned': False,
    },
    {
        'title': 'Winter Holiday Schedule', 'image': 'winter-holiday-schedule.jpg',
        'summary': 'A fictional seasonal reminder demonstrates how a campus can summarize holiday service changes, distinguish confirmed hours from closures, and direct readers to official updates.',
        'content': "This fictional holiday schedule demonstrates a clear way to communicate seasonal service changes. A real campus announcement would list confirmed dates for building access, library hours, dining services, transport, and facilities support, while identifying which services remain available for urgent needs. It would also provide a date for the next update so readers know when to check back if arrangements change.\n\nThe sample article intentionally avoids inventing opening hours or claiming that any particular service will close. In a real publication, each detail should be checked with the responsible office and written with the relevant time zone and contact information. Readers should rely on verified institutional channels for current arrangements, especially when planning travel or accessing essential support.\n\nThis entry is fictional demonstration content, not an official school calendar or holiday notice. Its place in the feed simply shows how general announcements can carry a seasonal topic and a landscape cover. The sample publication date provides chronological variety alongside the earlier maintenance and event posts, while the article explains what trustworthy schedule communication should include.",
        'category': Publication.Category.ANNOUNCEMENTS, 'published': date(2026, 11, 21), 'event': None, 'pinned': False,
    },
)


class Command(BaseCommand):
    help = 'Seed eight fictional campus publications using validated local cover images.'

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help='Validate the plan without writing database rows or files.')
        parser.add_argument('--without-covers', action='store_true', help='Explicitly allow creating new demo posts without cover files.')
        parser.add_argument('--image-dir', type=Path, default=DEMO_IMAGE_DIR, help='Directory containing the manifest filenames.')

    def handle(self, *args, **options):
        User = get_user_model()
        author = next((user for user in User.objects.filter(is_active=True).order_by('pk') if has_capability(user, 'management:publications')), None)
        if author is None:
            raise CommandError('No active user with management:publications capability exists; no demo content was written.')

        image_dir = options['image_dir']
        created = skipped = failed = would_create = 0
        for item in PUBLICATIONS:
            title = item['title']
            if Publication.objects.filter(title=title).exists():
                skipped += 1
                self.stdout.write(f'SKIPPED (title already exists): {title}')
                continue
            image_path = image_dir / item['image']
            if not image_path.is_file() and not options['without_covers']:
                failed += 1
                self.stderr.write(f'FAILED (cover missing: {image_path}): {title}')
                continue
            sanitized = None
            try:
                if image_path.is_file():
                    with image_path.open('rb') as stream:
                        sanitized, _size = sanitize_image(
                            File(stream),
                            max_input_bytes=MAX_COVER_INPUT_BYTES,
                            max_output_bytes=MAX_COVER_OUTPUT_BYTES,
                            max_dimension=MAX_COVER_DIMENSION,
                            max_pixels=MAX_COVER_PIXELS,
                        )
                if options['dry_run']:
                    self.stdout.write(f'WOULD CREATE: {title}')
                    would_create += 1
                    continue
                publication = Publication(
                    title=title, summary=item['summary'], content=item['content'],
                    category=item['category'], author=author,
                    status=Publication.Status.PUBLISHED,
                    is_pinned=item['pinned'], event_date=item['event'],
                    published_at=timezone.make_aware(datetime.combine(item['published'], time(9, 0))),
                )
                stored_name = None
                try:
                    with transaction.atomic():
                        if sanitized:
                            publication.cover.save(sanitized.name, sanitized, save=False)
                            stored_name = publication.cover.name
                        publication.full_clean(exclude=['cover'])
                        publication.save()
                except Exception:
                    if stored_name:
                        publication.cover.storage.delete(stored_name)
                    raise
                self.stdout.write(self.style.SUCCESS(f'CREATED: {title}'))
                created += 1
            except Exception as exc:
                failed += 1
                self.stderr.write(self.style.ERROR(f'FAILED: {title}: {exc}'))
            finally:
                if sanitized:
                    sanitized.close()

        self.stdout.write(
            f'Summary: created={created}, would_create={would_create}, '
            f'skipped={skipped}, failed={failed}, author={author.get_username()}'
        )
        if failed:
            raise CommandError(f'{failed} publication(s) failed. Existing records were preserved.')
