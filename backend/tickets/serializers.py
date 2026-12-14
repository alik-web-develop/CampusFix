from collections.abc import Mapping

from django.contrib.auth import get_user_model
from rest_framework import serializers

from tickets.models import Category, Ticket

User = get_user_model()

TICKET_WRITE_ALLOWED_FIELDS = {'title', 'description', 'location', 'category_id'}
TICKET_STATUS_ALLOWED_FIELDS = {'status', 'priority'}

ALLOWED_STATUS_TRANSITIONS = {
    Ticket.Status.OPEN: {Ticket.Status.OPEN, Ticket.Status.IN_PROGRESS},
    Ticket.Status.IN_PROGRESS: {Ticket.Status.IN_PROGRESS, Ticket.Status.RESOLVED},
    Ticket.Status.RESOLVED: set(),
}


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('id', 'name', 'description')
        read_only_fields = ('id', 'name', 'description')


class TicketAuthorSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('id', 'username')
        read_only_fields = ('id', 'username')


class TicketCategorySummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('id', 'name')
        read_only_fields = ('id', 'name')


class TicketReadSerializer(serializers.ModelSerializer):
    author = TicketAuthorSerializer(read_only=True)
    assignee = TicketAuthorSerializer(read_only=True, allow_null=True)
    category = TicketCategorySummarySerializer(read_only=True)

    class Meta:
        model = Ticket
        fields = (
            'id',
            'author',
            'assignee',
            'category',
            'title',
            'description',
            'location',
            'status',
            'priority',
            'created_at',
            'updated_at',
            'resolved_at',
        )
        read_only_fields = fields


class TicketWriteSerializer(serializers.ModelSerializer):
    title = serializers.CharField(
        max_length=120,
        trim_whitespace=True,
        allow_blank=False,
    )
    description = serializers.CharField(
        max_length=2000,
        trim_whitespace=True,
        allow_blank=False,
    )
    location = serializers.CharField(
        max_length=120,
        trim_whitespace=True,
        allow_blank=False,
    )
    category_id = serializers.PrimaryKeyRelatedField(
        queryset=Category.objects.all(),
        source='category',
    )

    class Meta:
        model = Ticket
        fields = ('title', 'description', 'location', 'category_id')

    def to_internal_value(self, data):
        if not isinstance(data, Mapping):
            raise serializers.ValidationError({'detail': 'Expected a JSON object.'})

        unexpected = sorted(set(data.keys()) - TICKET_WRITE_ALLOWED_FIELDS)
        if unexpected:
            raise serializers.ValidationError(
                {field: ['This field is not allowed.'] for field in unexpected}
            )

        type_errors = {}
        for text_field in ('title', 'description', 'location'):
            if text_field in data and not isinstance(data[text_field], str):
                type_errors[text_field] = ['Must be a string.']

        if 'category_id' in data:
            raw_cat = data['category_id']
            if isinstance(raw_cat, bool) or not isinstance(raw_cat, int):
                type_errors['category_id'] = ['Must be an integer.']

        if type_errors:
            raise serializers.ValidationError(type_errors)

        return super().to_internal_value(data)

    def create(self, validated_data):
        ticket = Ticket(
            author=validated_data['author'],
            submission_key=validated_data.get('submission_key'),
            category=validated_data['category'],
            title=validated_data['title'],
            description=validated_data['description'],
            location=validated_data['location'],
            status=Ticket.Status.OPEN,
            priority=Ticket.Priority.MEDIUM,
        )
        ticket.full_clean()
        ticket.save()
        return ticket

    def update(self, instance, validated_data):
        for field_name in ('title', 'description', 'location', 'category'):
            if field_name in validated_data:
                setattr(instance, field_name, validated_data[field_name])
        instance.full_clean()
        instance.save()
        return instance


class TicketStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=Ticket.Status.choices, required=False)
    priority = serializers.ChoiceField(choices=Ticket.Priority.choices, required=False)

    def to_internal_value(self, data):
        if not isinstance(data, Mapping):
            raise serializers.ValidationError({'detail': 'Expected a JSON object.'})

        unexpected = sorted(set(data.keys()) - TICKET_STATUS_ALLOWED_FIELDS)
        if unexpected:
            raise serializers.ValidationError(
                {field: ['This field is not allowed.'] for field in unexpected}
            )

        if not data:
            raise serializers.ValidationError(
                {'detail': 'At least one of status or priority must be provided.'}
            )

        type_errors = {}
        for field_name in ('status', 'priority'):
            if field_name in data and not isinstance(data[field_name], str):
                type_errors[field_name] = ['Must be a string.']

        if type_errors:
            raise serializers.ValidationError(type_errors)

        return super().to_internal_value(data)

    def validate(self, attrs):
        if self.instance is None:
            raise serializers.ValidationError({'detail': 'Ticket instance is required.'})

        current_status = self.instance.status
        if current_status == Ticket.Status.RESOLVED:
            raise serializers.ValidationError(
                {'detail': 'Resolved tickets are read-only and cannot be modified.'}
            )

        if 'status' in attrs:
            new_status = attrs['status']
            allowed = ALLOWED_STATUS_TRANSITIONS.get(current_status, set())
            if new_status not in allowed:
                raise serializers.ValidationError(
                    {
                        'status': [
                            f'Invalid status transition from {current_status} to {new_status}.'
                        ]
                    }
                )

        return attrs
