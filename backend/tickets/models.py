from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxLengthValidator
from django.db import models
from django.utils.deconstruct import deconstructible
from django.core.files.storage import FileSystemStorage
import uuid


@deconstructible
class PrivateAttachmentStorage(FileSystemStorage):
    """Local storage with a settings-driven root and no public URL."""

    def __init__(self):
        super().__init__(location=None, base_url=None)

    @property
    def location(self):
        return str(settings.PRIVATE_MEDIA_ROOT)

    @property
    def base_url(self):
        return None


def attachment_upload_path(instance, filename):
    extension = filename.rsplit('.', 1)[-1].lower()
    return f'attachments/{uuid.uuid4().hex}.{extension}'


class Category(models.Model):
    """Maintenance request category (e.g. Projectors, Furniture, Network)."""

    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['name', 'id']
        verbose_name_plural = 'categories'
        constraints = [
            models.CheckConstraint(
                condition=~models.Q(name=''),
                name='category_name_not_empty',
            ),
        ]

    def clean(self):
        if isinstance(self.name, str):
            self.name = self.name.strip()
        if isinstance(self.description, str):
            self.description = self.description.strip()

        if not self.name:
            raise ValidationError({'name': 'Category name cannot be blank.'})

    def __str__(self):
        return self.name


class TicketStatus(models.TextChoices):
    OPEN = 'OPEN', 'Open'
    IN_PROGRESS = 'IN_PROGRESS', 'In Progress'
    RESOLVED = 'RESOLVED', 'Resolved'


class TicketPriority(models.TextChoices):
    LOW = 'LOW', 'Low'
    MEDIUM = 'MEDIUM', 'Medium'
    HIGH = 'HIGH', 'High'


class Ticket(models.Model):
    """Educational-facility maintenance issue reported by a user."""

    Status = TicketStatus
    Priority = TicketPriority

    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='tickets',
    )
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='assigned_tickets',
        null=True,
        blank=True,
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='tickets',
    )
    title = models.CharField(max_length=120)
    description = models.TextField(
        max_length=2000,
        validators=[MaxLengthValidator(2000)],
    )
    location = models.CharField(max_length=120)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.OPEN,
        db_index=True,
    )
    priority = models.CharField(
        max_length=10,
        choices=Priority.choices,
        default=Priority.MEDIUM,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    submission_key = models.UUIDField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at', '-id']
        constraints = [
            models.UniqueConstraint(
                fields=('author', 'submission_key'),
                name='ticket_unique_author_submission_key',
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=TicketStatus.values),
                name='ticket_valid_status',
            ),
            models.CheckConstraint(
                condition=models.Q(priority__in=TicketPriority.values),
                name='ticket_valid_priority',
            ),
            models.CheckConstraint(
                condition=~models.Q(title=''),
                name='ticket_title_not_empty',
            ),
            models.CheckConstraint(
                condition=~models.Q(description=''),
                name='ticket_description_not_empty',
            ),
            models.CheckConstraint(
                condition=~models.Q(location=''),
                name='ticket_location_not_empty',
            ),
        ]

    def clean(self):
        errors = {}
        for field_name in ('title', 'description', 'location'):
            value = getattr(self, field_name)
            if isinstance(value, str):
                value = value.strip()
                setattr(self, field_name, value)
            if not value:
                errors[field_name] = 'This field cannot be blank.'

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        prefix = f'#{self.pk} ' if self.pk is not None else ''
        return f'{prefix}{self.title} ({self.status})'


class Attachment(models.Model):
    class Kind(models.TextChoices):
        REPORT = 'REPORT', 'Report'
        REPAIR = 'REPAIR', 'Repair'

    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name='attachments')
    uploader = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ticket_attachments')
    image = models.ImageField(storage=PrivateAttachmentStorage(), upload_to=attachment_upload_path, max_length=255)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.REPORT)
    created_at = models.DateTimeField(auto_now_add=True)
    size = models.PositiveIntegerField()
    upload_key = models.UUIDField(null=True, blank=True)

    class Meta:
        ordering = ['created_at', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=('ticket', 'upload_key'),
                name='attachment_unique_ticket_upload_key',
            ),
        ]


class Comment(models.Model):
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name='comments')
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ticket_comments')
    body = models.CharField(max_length=2000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'id']


class TicketActivity(models.Model):
    class Event(models.TextChoices):
        TICKET_CREATED = 'TICKET_CREATED', 'Ticket created'
        CONTENT_UPDATED = 'CONTENT_UPDATED', 'Content updated'
        STATUS_CHANGED = 'STATUS_CHANGED', 'Status changed'
        PRIORITY_CHANGED = 'PRIORITY_CHANGED', 'Priority changed'
        ASSIGNED = 'ASSIGNED', 'Technician assigned'
        UNASSIGNED = 'UNASSIGNED', 'Technician unassigned'
        COMMENT_ADDED = 'COMMENT_ADDED', 'Comment added'
        ATTACHMENT_ADDED = 'ATTACHMENT_ADDED', 'Attachment added'
        ATTACHMENT_REMOVED = 'ATTACHMENT_REMOVED', 'Attachment removed'

    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name='activity')
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name='ticket_activities',
        null=True,
        blank=True,
    )
    event_type = models.CharField(max_length=24, choices=Event.choices)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'id']
