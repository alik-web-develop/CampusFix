import uuid

from django.conf import settings
from django.db import models

from tickets.models import PrivateAttachmentStorage


def publication_cover_path(instance, filename):
    suffix = filename.rsplit('.', 1)[-1].lower()
    return f'publication-covers/{uuid.uuid4().hex}.{suffix}'


class Publication(models.Model):
    class Category(models.TextChoices):
        TECHNOLOGY = 'technology', 'Technology'
        COMPETITIONS = 'competitions', 'Competitions'
        SCHOOL_EVENTS = 'school-events', 'School events'
        MAINTENANCE = 'maintenance', 'Maintenance'
        ANNOUNCEMENTS = 'announcements', 'General announcements'

    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        PUBLISHED = 'published', 'Published'
        ARCHIVED = 'archived', 'Archived'

    title = models.CharField(max_length=160)
    summary = models.CharField(max_length=400)
    content = models.TextField(max_length=20000)
    category = models.CharField(max_length=24, choices=Category.choices, default=Category.ANNOUNCEMENTS)
    cover = models.ImageField(storage=PrivateAttachmentStorage(), upload_to=publication_cover_path, max_length=255, blank=True)
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='campus_publications')
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT, db_index=True)
    is_pinned = models.BooleanField(default=False, db_index=True)
    event_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    published_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-is_pinned', '-published_at', '-created_at', '-id']

    def __str__(self):
        return self.title
