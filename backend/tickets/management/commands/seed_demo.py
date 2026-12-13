import getpass
import os
import sys

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from tickets.models import Category, Ticket

STAFF_GROUP_NAME = 'Staff'
REPORTER_PASSWORD_ENV = 'CAMPUSFIX_DEMO_REPORTER_PASSWORD'
TECH_PASSWORD_ENV = 'CAMPUSFIX_DEMO_TECH_PASSWORD'

DEMO_CATEGORIES = [
    {
        'name': 'Projectors & AV',
        'description': 'Classroom projectors, projection screens, speakers, and AV cables.',
    },
    {
        'name': 'Computers & Labs',
        'description': 'Lab workstations, monitors, keyboards, mice, and local lab hardware.',
    },
    {
        'name': 'Furniture',
        'description': 'Desks, chairs, whiteboards, doors, and classroom fixtures.',
    },
    {
        'name': 'Network & Wi-Fi',
        'description': 'Campus Wi-Fi access points, Ethernet wall jacks, and local switches.',
    },
    {
        'name': 'Lighting & Electrical',
        'description': 'Overhead lighting, power outlets, extension strips, and wall switches.',
    },
    {
        'name': 'HVAC & Plumbing',
        'description': 'Heating, ventilation, air conditioning, and restroom plumbing.',
    },
]

DEMO_TICKETS = [
    {
        'author': 'reporter1',
        'category': 'Projectors & AV',
        'title': 'Projector flickers during lectures',
        'description': 'Ceiling projector dims and flickers every few minutes over HDMI input.',
        'location': 'Building A, Room 204',
        'status': Ticket.Status.OPEN,
        'priority': Ticket.Priority.HIGH,
    },
    {
        'author': 'reporter2',
        'category': 'Projectors & AV',
        'title': 'No audio from podium speakers',
        'description': 'Left speaker emits static and right speaker has no output.',
        'location': 'Main Auditorium',
        'status': Ticket.Status.IN_PROGRESS,
        'priority': Ticket.Priority.MEDIUM,
    },
    {
        'author': 'reporter1',
        'category': 'Computers & Labs',
        'title': 'Workstation 08 fails to boot',
        'description': 'PC powers on with fan noise but monitor stays in standby mode.',
        'location': 'Computer Lab 102',
        'status': Ticket.Status.OPEN,
        'priority': Ticket.Priority.HIGH,
    },
    {
        'author': 'reporter2',
        'category': 'Computers & Labs',
        'title': 'Missing keyboard keys on station 14',
        'description': 'Spacebar and Enter keys stick intermittently during typing.',
        'location': 'Computer Lab 105',
        'status': Ticket.Status.RESOLVED,
        'priority': Ticket.Priority.LOW,
    },
    {
        'author': 'reporter1',
        'category': 'Furniture',
        'title': 'Loose desk bolt in front row',
        'description': 'Front-row student desk wobbles noticeably when writing.',
        'location': 'Building B, Room 112',
        'status': Ticket.Status.OPEN,
        'priority': Ticket.Priority.LOW,
    },
    {
        'author': 'reporter2',
        'category': 'Furniture',
        'title': 'Broken latch on seminar room door',
        'description': 'Door latch does not catch unless pulled firmly from outside.',
        'location': 'Library Seminar Room 3',
        'status': Ticket.Status.IN_PROGRESS,
        'priority': Ticket.Priority.MEDIUM,
    },
    {
        'author': 'reporter1',
        'category': 'Network & Wi-Fi',
        'title': 'Weak Wi-Fi signal near east windows',
        'description': 'Laptops repeatedly disconnect from campus Wi-Fi in the east wing.',
        'location': 'Library 2nd Floor',
        'status': Ticket.Status.IN_PROGRESS,
        'priority': Ticket.Priority.HIGH,
    },
    {
        'author': 'reporter2',
        'category': 'Network & Wi-Fi',
        'title': 'Dead Ethernet wall port at instructor desk',
        'description': 'No link light when plugging a laptop directly into wall port B-12.',
        'location': 'Building C, Room 305',
        'status': Ticket.Status.OPEN,
        'priority': Ticket.Priority.MEDIUM,
    },
    {
        'author': 'reporter1',
        'category': 'Lighting & Electrical',
        'title': 'Two overhead fluorescent tubes out',
        'description': 'Front lighting row stays dark, making the whiteboard harder to read.',
        'location': 'Building A, Room 118',
        'status': Ticket.Status.RESOLVED,
        'priority': Ticket.Priority.MEDIUM,
    },
    {
        'author': 'reporter2',
        'category': 'Lighting & Electrical',
        'title': 'Loose power outlet behind lab bench',
        'description': 'Wall outlet cover plate shifts slightly when plugging in equipment.',
        'location': 'Physics Lab 210',
        'status': Ticket.Status.OPEN,
        'priority': Ticket.Priority.HIGH,
    },
    {
        'author': 'reporter1',
        'category': 'HVAC & Plumbing',
        'title': 'Rattling ventilation grille',
        'description': 'Ceiling air vent vibrates loudly whenever HVAC fan runs at full speed.',
        'location': 'Building B, Room 301',
        'status': Ticket.Status.IN_PROGRESS,
        'priority': Ticket.Priority.LOW,
    },
    {
        'author': 'reporter2',
        'category': 'HVAC & Plumbing',
        'title': 'Slow drain in ground floor sink',
        'description': 'Handwashing sink drains slowly during peak break times.',
        'location': 'Building A, Ground Restroom',
        'status': Ticket.Status.RESOLVED,
        'priority': Ticket.Priority.MEDIUM,
    },
]


def _resolve_password(env_var, prompt_label, noinput):
    env_value = os.environ.get(env_var, '')
    if env_value and env_value.strip():
        return env_value

    if noinput or not sys.stdin.isatty():
        raise CommandError(
            f'Environment variable {env_var} is required in non-interactive mode.'
        )

    password = getpass.getpass(f'{prompt_label}: ')
    if not password or not password.strip():
        raise CommandError(f'{prompt_label} cannot be blank.')
    confirm = getpass.getpass(f'Confirm {prompt_label}: ')
    if password != confirm:
        raise CommandError(f'{prompt_label} confirmation did not match.')
    return password


class Command(BaseCommand):
    help = 'Seed idempotent demo categories, users, Staff group, and sample tickets.'

    def add_arguments(self, parser):
        parser.add_argument(
            '--noinput',
            action='store_true',
            help='Fail instead of prompting interactively if required passwords are missing.',
        )

    def handle(self, *args, **options):
        noinput = options['noinput']
        User = get_user_model()

        existing_usernames = set(
            User.objects.filter(
                username__in=['reporter1', 'reporter2', 'tech1']
            ).values_list('username', flat=True)
        )

        reporter_password = None
        if 'reporter1' not in existing_usernames or 'reporter2' not in existing_usernames:
            reporter_password = _resolve_password(
                REPORTER_PASSWORD_ENV,
                'Demo reporter password (reporter1, reporter2)',
                noinput,
            )

        tech_password = None
        if 'tech1' not in existing_usernames:
            tech_password = _resolve_password(
                TECH_PASSWORD_ENV,
                'Demo technician password (tech1)',
                noinput,
            )

        created_counts = {
            'groups': 0,
            'users': 0,
            'categories': 0,
            'tickets': 0,
        }

        with transaction.atomic():
            staff_group, group_created = Group.objects.get_or_create(
                name=STAFF_GROUP_NAME
            )
            if group_created:
                created_counts['groups'] += 1

            users = {}
            for username, email in [
                ('reporter1', 'reporter1@campus.example'),
                ('reporter2', 'reporter2@campus.example'),
            ]:
                user = User.objects.filter(username=username).first()
                if user is None:
                    user = User.objects.create_user(
                        username=username,
                        email=email,
                        password=reporter_password,
                    )
                    created_counts['users'] += 1
                users[username] = user

            tech_user = User.objects.filter(username='tech1').first()
            if tech_user is None:
                tech_user = User.objects.create_user(
                    username='tech1',
                    email='tech1@campus.example',
                    password=tech_password,
                )
                tech_user.groups.add(staff_group)
                created_counts['users'] += 1
            users['tech1'] = tech_user

            categories = {}
            for item in DEMO_CATEGORIES:
                category = Category.objects.filter(name=item['name']).first()
                if category is None:
                    category = Category(
                        name=item['name'],
                        description=item['description'],
                    )
                    category.full_clean()
                    category.save()
                    created_counts['categories'] += 1
                categories[category.name] = category

            for spec in DEMO_TICKETS:
                author = users[spec['author']]
                ticket = Ticket.objects.filter(
                    author=author,
                    title=spec['title'],
                ).first()
                if ticket is None:
                    ticket = Ticket(
                        author=author,
                        category=categories[spec['category']],
                        title=spec['title'],
                        description=spec['description'],
                        location=spec['location'],
                        status=spec['status'],
                        priority=spec['priority'],
                    )
                    ticket.full_clean()
                    ticket.save()
                    created_counts['tickets'] += 1

        self.stdout.write(
            self.style.SUCCESS(
                'Demo seed complete: '
                f"{created_counts['groups']} group(s), "
                f"{created_counts['users']} user(s), "
                f"{created_counts['categories']} category(ies), "
                f"{created_counts['tickets']} ticket(s) created."
            )
        )
