from io import StringIO
import os
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.test import TestCase
from django.utils.crypto import get_random_string

from tickets.models import Category, Ticket

User = get_user_model()


class CategoryModelTests(TestCase):
    def test_category_name_must_be_unique(self):
        Category.objects.create(name='Projectors & AV', description='AV gear')

        duplicate = Category(name='Projectors & AV')
        with self.assertRaises(ValidationError):
            duplicate.full_clean()

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Category.objects.create(name='Projectors & AV')

    def test_category_trims_and_rejects_blank_name(self):
        category = Category(name='  Furniture  ', description='  Chairs and desks  ')
        category.full_clean()
        category.save()

        self.assertEqual(category.name, 'Furniture')
        self.assertEqual(category.description, 'Chairs and desks')
        self.assertEqual(str(category), 'Furniture')

        blank_category = Category(name='   ')
        with self.assertRaises(ValidationError) as ctx:
            blank_category.full_clean()
        self.assertIn('name', ctx.exception.message_dict)

    def test_category_name_max_length(self):
        too_long = Category(name='A' * 101)
        with self.assertRaises(ValidationError) as ctx:
            too_long.full_clean()
        self.assertIn('name', ctx.exception.message_dict)


class TicketModelTests(TestCase):
    def setUp(self):
        self.author = User.objects.create_user(
            username='student1',
            email='student1@campus.example',
            password=get_random_string(16),
        )
        self.category = Category.objects.create(
            name='Computers & Labs',
            description='Lab hardware',
        )

    def test_ticket_creation_defaults_relationships_and_ordering(self):
        first = Ticket(
            author=self.author,
            category=self.category,
            title='  Monitor flickering  ',
            description='  Display blinks on HDMI.  ',
            location='  Lab 101  ',
        )
        first.full_clean()
        first.save()

        self.assertEqual(first.status, Ticket.Status.OPEN)
        self.assertEqual(first.priority, Ticket.Priority.MEDIUM)
        self.assertEqual(first.title, 'Monitor flickering')
        self.assertEqual(first.description, 'Display blinks on HDMI.')
        self.assertEqual(first.location, 'Lab 101')
        self.assertIsNotNone(first.created_at)
        self.assertIsNotNone(first.updated_at)
        self.assertIn('Monitor flickering', str(first))
        self.assertEqual(list(self.author.tickets.all()), [first])
        self.assertEqual(list(self.category.tickets.all()), [first])

        second = Ticket.objects.create(
            author=self.author,
            category=self.category,
            title='Broken mouse',
            description='Left button does not register clicks.',
            location='Lab 102',
        )
        self.assertEqual(list(Ticket.objects.all()), [second, first])

    def test_category_deletion_is_protected_when_referenced(self):
        ticket = Ticket.objects.create(
            author=self.author,
            category=self.category,
            title='Broken chair',
            description='Backrest screw is missing.',
            location='Room 201',
        )

        with self.assertRaises(ProtectedError):
            self.category.delete()

        ticket.delete()
        self.category.delete()
        self.assertFalse(Category.objects.filter(pk=self.category.pk).exists())

    def test_author_deletion_cascades_to_tickets_only(self):
        Ticket.objects.create(
            author=self.author,
            category=self.category,
            title='Projector bulb dim',
            description='Hard to read slides from back row.',
            location='Room 304',
        )

        self.author.delete()

        self.assertEqual(Ticket.objects.count(), 0)
        self.assertTrue(Category.objects.filter(pk=self.category.pk).exists())

    def test_required_text_validation_rejects_empty_and_whitespace(self):
        invalid = Ticket(
            author=self.author,
            category=self.category,
            title='   ',
            description='\t\n',
            location=' ',
        )
        with self.assertRaises(ValidationError) as ctx:
            invalid.full_clean()

        self.assertIn('title', ctx.exception.message_dict)
        self.assertIn('description', ctx.exception.message_dict)
        self.assertIn('location', ctx.exception.message_dict)

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Ticket.objects.create(
                    author=self.author,
                    category=self.category,
                    title='',
                    description='Valid description',
                    location='Room 101',
                )

    def test_max_field_lengths_are_enforced(self):
        oversized = Ticket(
            author=self.author,
            category=self.category,
            title='T' * 121,
            description='D' * 2001,
            location='L' * 121,
        )
        with self.assertRaises(ValidationError) as ctx:
            oversized.full_clean()

        self.assertIn('title', ctx.exception.message_dict)
        self.assertIn('description', ctx.exception.message_dict)
        self.assertIn('location', ctx.exception.message_dict)

    def test_invalid_status_and_priority_are_rejected(self):
        bad_ticket = Ticket(
            author=self.author,
            category=self.category,
            title='Valid title',
            description='Valid description',
            location='Room 101',
            status='CLOSED',
            priority='URGENT',
        )
        with self.assertRaises(ValidationError) as ctx:
            bad_ticket.full_clean()

        self.assertIn('status', ctx.exception.message_dict)
        self.assertIn('priority', ctx.exception.message_dict)

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Ticket.objects.create(
                    author=self.author,
                    category=self.category,
                    title='Valid title',
                    description='Valid description',
                    location='Room 101',
                    status='CLOSED',
                )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Ticket.objects.create(
                    author=self.author,
                    category=self.category,
                    title='Valid title',
                    description='Valid description',
                    location='Room 101',
                    priority='URGENT',
                )


class SeedDemoCommandTests(TestCase):
    def test_seed_demo_requires_passwords_in_non_interactive_mode(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(CommandError):
                call_command('seed_demo', '--noinput')

    def test_seed_demo_creates_demo_data_and_is_idempotent(self):
        reporter_pw = get_random_string(16)
        tech_pw = get_random_string(16)
        unrelated_user = User.objects.create_user(
            username='unrelated_user',
            email='other@campus.example',
            password=get_random_string(16),
        )
        unrelated_category = Category.objects.create(
            name='Custom Unrelated Category',
            description='Pre-existing category',
        )
        unrelated_ticket = Ticket.objects.create(
            author=unrelated_user,
            category=unrelated_category,
            title='Unrelated existing ticket',
            description='Should remain untouched.',
            location='Annex 1',
        )

        out = StringIO()
        with patch.dict(
            os.environ,
            {
                'CAMPUSFIX_DEMO_REPORTER_PASSWORD': reporter_pw,
                'CAMPUSFIX_DEMO_TECH_PASSWORD': tech_pw,
            },
        ):
            call_command('seed_demo', '--noinput', stdout=out)

        staff_group = Group.objects.get(name='Staff')
        reporter1 = User.objects.get(username='reporter1')
        reporter2 = User.objects.get(username='reporter2')
        tech1 = User.objects.get(username='tech1')

        self.assertTrue(reporter1.check_password(reporter_pw))
        self.assertTrue(reporter2.check_password(reporter_pw))
        self.assertTrue(tech1.check_password(tech_pw))
        self.assertFalse(reporter1.is_staff)
        self.assertFalse(reporter2.is_staff)
        self.assertFalse(tech1.is_staff)
        self.assertFalse(reporter1.groups.filter(name='Staff').exists())
        self.assertFalse(reporter2.groups.filter(name='Staff').exists())
        self.assertTrue(tech1.groups.filter(pk=staff_group.pk).exists())

        self.assertGreaterEqual(Category.objects.count(), 6)
        self.assertEqual(Ticket.objects.count(), 13)

        # Simulate manual admin edit on an existing seeded ticket and re-run without env passwords.
        edited_ticket = Ticket.objects.filter(author=reporter1).first()
        edited_ticket.status = Ticket.Status.RESOLVED
        edited_ticket.priority = Ticket.Priority.LOW
        edited_ticket.save()

        new_reporter_pw = get_random_string(16)
        reporter1.set_password(new_reporter_pw)
        reporter1.save()

        with patch.dict(os.environ, {}, clear=True):
            call_command('seed_demo', '--noinput', stdout=StringIO())

        self.assertEqual(Group.objects.filter(name='Staff').count(), 1)
        self.assertEqual(User.objects.count(), 4)
        self.assertEqual(Category.objects.count(), 7)
        self.assertEqual(Ticket.objects.count(), 13)

        edited_ticket.refresh_from_db()
        self.assertEqual(edited_ticket.status, Ticket.Status.RESOLVED)
        self.assertEqual(edited_ticket.priority, Ticket.Priority.LOW)

        reporter1.refresh_from_db()
        self.assertTrue(reporter1.check_password(new_reporter_pw))

        unrelated_ticket.refresh_from_db()
        self.assertEqual(unrelated_ticket.title, 'Unrelated existing ticket')
