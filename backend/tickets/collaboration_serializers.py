from collections.abc import Mapping

from django.contrib.auth import get_user_model
from rest_framework import serializers

from accounts.permissions import STAFF_GROUP_NAME
from accounts.models import TechnicianProfile
from tickets.models import Comment, Ticket, TicketActivity

User = get_user_model()


class TechnicianSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('id', 'username')
        read_only_fields = fields


class TicketAssignmentSerializer(serializers.Serializer):
    assignee_id = serializers.PrimaryKeyRelatedField(
        source='assignee',
        queryset=User.objects.filter(
            is_active=True,
            groups__name=STAFF_GROUP_NAME,
            technician_profile__is_available=True,
        ).distinct(),
        allow_null=True,
    )

    def to_internal_value(self, data):
        if not isinstance(data, Mapping):
            raise serializers.ValidationError({'detail': 'Expected a JSON object.'})
        unexpected = sorted(set(data.keys()) - {'assignee_id'})
        if unexpected:
            raise serializers.ValidationError({field: ['This field is not allowed.'] for field in unexpected})
        if 'assignee_id' not in data:
            raise serializers.ValidationError({'assignee_id': ['This field is required.']})
        raw_value = data['assignee_id']
        if raw_value is not None and (isinstance(raw_value, bool) or not isinstance(raw_value, int)):
            raise serializers.ValidationError({'assignee_id': ['Must be an integer or null.']})
        return super().to_internal_value(data)


class CommentCreateSerializer(serializers.Serializer):
    body = serializers.CharField(max_length=2000, trim_whitespace=True, allow_blank=False)

    def to_internal_value(self, data):
        if not isinstance(data, Mapping):
            raise serializers.ValidationError({'detail': 'Expected a JSON object.'})
        unexpected = sorted(set(data.keys()) - {'body'})
        if unexpected:
            raise serializers.ValidationError({field: ['This field is not allowed.'] for field in unexpected})
        if 'body' in data and not isinstance(data['body'], str):
            raise serializers.ValidationError({'body': ['Must be a string.']})
        return super().to_internal_value(data)


class CommentReadSerializer(serializers.ModelSerializer):
    author = TechnicianSerializer(read_only=True)

    class Meta:
        model = Comment
        fields = ('id', 'author', 'body', 'created_at')
        read_only_fields = fields


class TicketActivitySerializer(serializers.ModelSerializer):
    actor = TechnicianSerializer(read_only=True, allow_null=True)

    class Meta:
        model = TicketActivity
        fields = ('id', 'event_type', 'actor', 'details', 'created_at')
        read_only_fields = fields
