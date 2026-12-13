from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxLengthValidator
from django.db import models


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

    class Meta:
        ordering = ['-created_at', '-id']
        constraints = [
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
