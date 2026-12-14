from collections.abc import Mapping

from django.core.exceptions import ValidationError as DjangoValidationError
from django.urls import reverse
from rest_framework import serializers

from tickets.models import Attachment


class AttachmentCreateSerializer(serializers.Serializer):
    image = serializers.FileField()
    kind = serializers.ChoiceField(choices=Attachment.Kind.choices, required=False, default=Attachment.Kind.REPORT)

    def to_internal_value(self, data):
        if not isinstance(data, Mapping):
            raise serializers.ValidationError({'detail': 'Expected multipart form data.'})
        unexpected = sorted(set(data.keys()) - {'image', 'kind'})
        if unexpected:
            raise serializers.ValidationError({field: ['This field is not allowed.'] for field in unexpected})
        if hasattr(data, 'getlist') and len(data.getlist('image')) > 1:
            raise serializers.ValidationError({'image': ['Upload one image per request.']})
        return super().to_internal_value(data)

    def validate_image(self, value):
        from tickets.attachment_services import sanitize_image

        try:
            cleaned, size = sanitize_image(value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages) from exc
        return {'file': cleaned, 'size': size}


class AttachmentReadSerializer(serializers.ModelSerializer):
    uploader = serializers.SerializerMethodField()
    content_url = serializers.SerializerMethodField()
    upload_id = serializers.UUIDField(source='upload_key', read_only=True, allow_null=True)

    class Meta:
        model = Attachment
        fields = ('id', 'kind', 'created_at', 'size', 'uploader', 'content_url', 'upload_id')

    def get_uploader(self, obj):
        return {'id': obj.uploader_id, 'username': obj.uploader.get_username()}

    def get_content_url(self, obj):
        return reverse('ticket-attachment-content', kwargs={'ticket_pk': obj.ticket_id, 'attachment_pk': obj.pk})
