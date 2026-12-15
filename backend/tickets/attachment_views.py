import uuid

from django.db import IntegrityError, OperationalError, transaction, connection
from django.db.models import F
from django.http import FileResponse, Http404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import status
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsActiveAuthenticated, can_process_tickets, get_visible_tickets_queryset
from tickets.attachment_serializers import AttachmentCreateSerializer, AttachmentReadSerializer
from tickets.attachment_services import allowed_content_type
from tickets.activity_services import record_ticket_activity
from tickets.models import Attachment, Ticket, TicketActivity

MAX_ATTACHMENTS = 5


class AttachmentConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'Attachment upload conflicted with another update. Retry the upload.'
    default_code = 'conflict'


def existing_upload_response(ticket, uploader, upload_key):
    existing = Attachment.objects.filter(ticket=ticket, upload_key=upload_key).select_related('uploader').first()
    if existing is None:
        return None
    if existing.uploader_id != uploader.pk:
        raise AttachmentConflict('This upload key is already used for another uploader.')
    return Response(AttachmentReadSerializer(existing).data, status=status.HTTP_200_OK)


def get_ticket(user, ticket_pk):
    ticket = get_visible_tickets_queryset(user, Ticket.objects.all()).filter(pk=ticket_pk).first()
    if ticket is None:
        raise Http404
    return ticket


def can_upload(user, ticket):
    if ticket.status == Ticket.Status.RESOLVED:
        return False
    return can_process_tickets(user) or ticket.author_id == user.pk and ticket.status == Ticket.Status.OPEN


@method_decorator(never_cache, name='dispatch')
class TicketAttachmentListCreateView(APIView):
    permission_classes = [IsActiveAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, ticket_pk):
        ticket = get_ticket(request.user, ticket_pk)
        items = ticket.attachments.select_related('uploader').all()
        return Response(AttachmentReadSerializer(items, many=True).data)

    def post(self, request, ticket_pk):
        ticket = get_ticket(request.user, ticket_pk)
        if not can_upload(request.user, ticket):
            raise PermissionDenied('Attachments can be added only to an OPEN owned ticket or an unresolved ticket by a technician.')
        raw_upload_key = request.headers.get('Idempotency-Key')
        upload_key = None
        if raw_upload_key:
            try:
                upload_key = uuid.UUID(raw_upload_key)
            except (TypeError, ValueError, AttributeError) as exc:
                raise ValidationError({'Idempotency-Key': ['Must be a valid UUID.']}) from exc
            previous_upload = existing_upload_response(ticket, request.user, upload_key)
            if previous_upload:
                return previous_upload
        serializer = AttachmentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        stored_name = None
        try:
            with transaction.atomic():
                # SQLite serializes writers on UPDATE; other supported databases
                # also acquire a row lock. Recheck state after entering the write.
                locked = Ticket.objects.select_for_update().get(pk=ticket.pk)
                if connection.vendor == 'sqlite':
                    Ticket.objects.filter(pk=ticket.pk).update(updated_at=F('updated_at'))
                    locked.refresh_from_db()
                if not can_upload(request.user, locked):
                    raise PermissionDenied('This ticket no longer accepts attachments.')
                if upload_key:
                    previous_upload = existing_upload_response(locked, request.user, upload_key)
                    if previous_upload:
                        return previous_upload
                if Attachment.objects.filter(ticket_id=locked.pk).count() >= MAX_ATTACHMENTS:
                    return Response({'detail': 'A ticket may contain at most five images.'}, status=status.HTTP_409_CONFLICT)
                attachment = Attachment(
                    ticket=locked,
                    uploader=request.user,
                    kind=data['kind'],
                    size=data['image']['size'],
                    upload_key=upload_key,
                )
                attachment.image.save(data['image']['file'].name, data['image']['file'], save=False)
                stored_name = attachment.image.name
                attachment.save()
                record_ticket_activity(
                    locked,
                    request.user,
                    TicketActivity.Event.ATTACHMENT_ADDED,
                    {'attachment_id': attachment.pk, 'kind': attachment.kind},
                )
        except APIException:
            if stored_name:
                attachment.image.storage.delete(stored_name)
            raise
        except Ticket.DoesNotExist as exc:
            if stored_name:
                attachment.image.storage.delete(stored_name)
            raise Http404 from exc
        except IntegrityError as exc:
            if stored_name:
                attachment.image.storage.delete(stored_name)
            if upload_key:
                previous_upload = existing_upload_response(ticket, request.user, upload_key)
                if previous_upload:
                    return previous_upload
            raise AttachmentConflict() from exc
        except OperationalError as exc:
            if stored_name:
                attachment.image.storage.delete(stored_name)
            raise AttachmentConflict() from exc
        except Exception:
            if stored_name:
                attachment.image.storage.delete(stored_name)
            raise
        return Response(AttachmentReadSerializer(attachment).data, status=status.HTTP_201_CREATED)


@method_decorator(never_cache, name='dispatch')
class TicketAttachmentContentView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, ticket_pk, attachment_pk):
        ticket = get_ticket(request.user, ticket_pk)
        try:
            attachment = Attachment.objects.get(ticket_id=ticket.pk, pk=attachment_pk)
            file_handle = attachment.image.open('rb')
        except (Attachment.DoesNotExist, FileNotFoundError, OSError):
            raise Http404
        response = FileResponse(file_handle, content_type=allowed_content_type(attachment))
        response['X-Content-Type-Options'] = 'nosniff'
        response['Cache-Control'] = 'private, no-store'
        safe_extension = {
            'image/jpeg': '.jpg',
            'image/png': '.png',
            'image/webp': '.webp',
        }.get(response['Content-Type'], '.bin')
        response['Content-Disposition'] = f'inline; filename="ticket-{ticket.pk}-attachment-{attachment.pk}{safe_extension}"'
        return response


@method_decorator(never_cache, name='dispatch')
class TicketAttachmentDeleteView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def delete(self, request, ticket_pk, attachment_pk):
        ticket = get_ticket(request.user, ticket_pk)
        try:
            with transaction.atomic():
                locked = Ticket.objects.select_for_update().get(pk=ticket.pk)
                if connection.vendor == 'sqlite':
                    Ticket.objects.filter(pk=ticket.pk).update(updated_at=F('updated_at'))
                    locked.refresh_from_db()
                attachment = Attachment.objects.filter(ticket_id=locked.pk, pk=attachment_pk).first()
                if attachment is None:
                    raise Http404
                if attachment.uploader_id != request.user.pk or not can_upload(request.user, locked):
                    raise PermissionDenied('Only the uploader may remove this image while the ticket is unresolved and authorized.')
                record_ticket_activity(
                    locked,
                    request.user,
                    TicketActivity.Event.ATTACHMENT_REMOVED,
                    {'attachment_id': attachment.pk, 'kind': attachment.kind},
                )
                attachment.delete()
        except Ticket.DoesNotExist as exc:
            raise Http404 from exc
        except OperationalError as exc:
            raise AttachmentConflict() from exc
        return Response(status=status.HTTP_204_NO_CONTENT)
