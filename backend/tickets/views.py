import uuid

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, OperationalError, transaction
from django.db.models import Count, Q
from django.http import Http404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from rest_framework.response import Response

from accounts.permissions import (
    IsActiveAuthenticated,
    IsOwnerOfOpenTicket,
    IsTechnicianObjectPermission,
    can_process_tickets,
    get_visible_tickets_queryset,
    is_manager,
    is_technician,
)
from accounts.models import TechnicianProfile
from tickets.activity_services import lock_ticket_for_write, record_ticket_activity
from tickets.collaboration_serializers import TicketAssignmentSerializer, TechnicianSerializer
from tickets.models import Category, Ticket, TicketActivity
from tickets.serializers import (
    CategorySerializer,
    TicketReadSerializer,
    TicketStatusUpdateSerializer,
    TicketWriteSerializer,
)

User = get_user_model()


class IdempotencyConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'This request key was already used with different ticket details.'
    default_code = 'idempotency_conflict'


@method_decorator(never_cache, name='dispatch')
class CategoryListView(generics.ListAPIView):
    """Read-only list of maintenance categories for authenticated users."""

    permission_classes = [IsActiveAuthenticated]
    serializer_class = CategorySerializer
    pagination_class = None
    queryset = Category.objects.order_by('name', 'id')


@method_decorator(never_cache, name='dispatch')
class TicketViewSet(
    mixins.ListModelMixin,
    mixins.CreateModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """
    Role-scoped ticket CRUD and technician status transition endpoints.

    Visibility is enforced in get_queryset() so hidden foreign tickets return 404.
    PUT is omitted intentionally; partial updates use PATCH.
    """

    http_method_names = ['get', 'post', 'patch', 'delete', 'head', 'options']
    pagination_class = None

    def get_permissions(self):
        if self.action in ('partial_update', 'destroy'):
            return [IsOwnerOfOpenTicket()]
        if self.action == 'status':
            return [IsTechnicianObjectPermission()]
        return [IsActiveAuthenticated()]

    def get_serializer_class(self):
        if self.action in ('create', 'partial_update'):
            return TicketWriteSerializer
        if self.action == 'status':
            return TicketStatusUpdateSerializer
        return TicketReadSerializer

    def get_queryset(self):
        base_qs = Ticket.objects.select_related('author', 'assignee', 'category').order_by(
            '-created_at',
            '-id',
        )
        queryset = get_visible_tickets_queryset(self.request.user, base_qs)

        if self.action == 'list':
            queryset = self._apply_filters(queryset)

        return queryset

    def _apply_filters(self, queryset):
        params = self.request.query_params
        search = params.get('search', '').strip()
        status_param = params.get('status', '').strip()
        priority_param = params.get('priority', '').strip()
        category_param = params.get('category', '').strip()
        assigned_param = params.get('assigned', '').strip()
        assignee_param = params.get('assignee', '').strip()

        errors = {}
        if status_param and status_param not in Ticket.Status.values:
            errors['status'] = [
                f"Invalid status filter. Allowed values: {', '.join(Ticket.Status.values)}."
            ]

        if priority_param and priority_param not in Ticket.Priority.values:
            errors['priority'] = [
                f"Invalid priority filter. Allowed values: {', '.join(Ticket.Priority.values)}."
            ]

        category_id = None
        if category_param:
            if not category_param.isdigit() or int(category_param) <= 0:
                errors['category'] = ['Category filter must be a positive integer ID.']
            else:
                category_id = int(category_param)

        if assigned_param and assigned_param != 'me':
            errors['assigned'] = ['Allowed value: me.']

        assignee_id = None
        if assignee_param:
            if not assignee_param.isdigit() or int(assignee_param) <= 0:
                errors['assignee'] = ['Assignee must be a positive integer ID.']
            elif not is_manager(self.request.user):
                raise PermissionDenied('Only managers may filter tickets by technician.')
            else:
                assignee_id = int(assignee_param)

        if errors:
            raise ValidationError(errors)

        if assigned_param == 'me':
            if not can_process_tickets(self.request.user):
                raise PermissionDenied('Only ticket operators may filter their assignments.')
            queryset = queryset.filter(assignee_id=self.request.user.pk)
        if assignee_id is not None:
            queryset = queryset.filter(assignee_id=assignee_id)

        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(location__icontains=search)
            )
        if status_param:
            queryset = queryset.filter(status=status_param)
        if priority_param:
            queryset = queryset.filter(priority=priority_param)
        if category_id is not None:
            queryset = queryset.filter(category_id=category_id)

        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        raw_key = request.headers.get('Idempotency-Key')
        submission_key = None
        if raw_key:
            try:
                submission_key = uuid.UUID(raw_key)
            except (TypeError, ValueError, AttributeError) as exc:
                raise ValidationError({'Idempotency-Key': ['Must be a valid UUID.']}) from exc

        if submission_key:
            existing = Ticket.objects.filter(author=request.user, submission_key=submission_key).first()
            if existing:
                return self._idempotent_ticket_response(existing, serializer.validated_data)

        try:
            with transaction.atomic():
                ticket = serializer.save(author=request.user, submission_key=submission_key)
                record_ticket_activity(
                    ticket,
                    request.user,
                    TicketActivity.Event.TICKET_CREATED,
                    {'status': Ticket.Status.OPEN},
                )
        except DjangoValidationError as exc:
            existing = Ticket.objects.filter(author=request.user, submission_key=submission_key).first() if submission_key else None
            if existing:
                return self._idempotent_ticket_response(existing, serializer.validated_data)
            detail = exc.message_dict if hasattr(exc, 'message_dict') else {'detail': exc.messages}
            raise ValidationError(detail) from exc
        except IntegrityError:
            existing = Ticket.objects.filter(author=request.user, submission_key=submission_key).first() if submission_key else None
            if existing:
                return self._idempotent_ticket_response(existing, serializer.validated_data)
            raise
        except OperationalError as exc:
            existing = Ticket.objects.filter(author=request.user, submission_key=submission_key).first() if submission_key else None
            if existing:
                return self._idempotent_ticket_response(existing, serializer.validated_data)
            raise IdempotencyConflict('Ticket creation is being reconciled. Retry with the same request key.') from exc
        ticket = Ticket.objects.select_related('author', 'assignee', 'category').get(pk=ticket.pk)
        read_data = TicketReadSerializer(ticket).data
        return Response(read_data, status=status.HTTP_201_CREATED)

    def _idempotent_ticket_response(self, ticket, validated_data):
        matches = (
            ticket.title == validated_data['title']
            and ticket.description == validated_data['description']
            and ticket.location == validated_data['location']
            and ticket.category_id == validated_data['category'].pk
        )
        if not matches:
            raise IdempotencyConflict()
        ticket = Ticket.objects.select_related('author', 'assignee', 'category').get(pk=ticket.pk)
        return Response(TicketReadSerializer(ticket).data, status=status.HTTP_200_OK)

    def partial_update(self, request, *args, **kwargs):
        ticket = self.get_object()
        expected_state = {
            'author_id': request.user.pk,
            'status': Ticket.Status.OPEN,
            'updated_at': ticket.updated_at,
            'title': ticket.title,
            'description': ticket.description,
            'location': ticket.location,
            'category_id': ticket.category_id,
            'priority': ticket.priority,
        }
        serializer = self.get_serializer(instance=ticket, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        original_values = {
            'title': ticket.title,
            'description': ticket.description,
            'location': ticket.location,
            'category': ticket.category,
        }
        update_fields = {'updated_at': timezone.now()}
        for field_name, value in serializer.validated_data.items():
            if field_name == 'category':
                ticket.category = value
                update_fields['category_id'] = value.pk
            else:
                setattr(ticket, field_name, value)
                update_fields[field_name] = value
        ticket.full_clean()

        changed_fields = []
        for field, value in serializer.validated_data.items():
            if field == 'category':
                if original_values['category'].pk != value.pk:
                    changed_fields.append(field)
            elif original_values[field] != value:
                changed_fields.append(field)
        changed_fields.sort()
        details = {'changed_fields': changed_fields}
        safe_fields = {'title', 'location'}
        safe_before = {}
        safe_after = {}
        for field in changed_fields:
            if field not in safe_fields and field != 'category':
                continue
            if field == 'category':
                safe_before[field] = original_values['category'].name
                safe_after[field] = serializer.validated_data['category'].name
            else:
                safe_before[field] = original_values[field]
                safe_after[field] = serializer.validated_data[field]
        if safe_before:
            details.update(before=safe_before, after=safe_after)

        try:
            with transaction.atomic():
                updated_rows = Ticket.objects.filter(
                    pk=ticket.pk,
                    **expected_state,
                ).update(**update_fields)
                if updated_rows:
                    record_ticket_activity(
                        ticket,
                        request.user,
                        TicketActivity.Event.CONTENT_UPDATED,
                        details,
                    )
        except Ticket.DoesNotExist as exc:
            raise Http404 from exc
        except OperationalError as exc:
            raise ValidationError({'detail': 'Ticket changed concurrently; refresh and retry.'}) from exc

        if updated_rows == 0:
            current_ticket = Ticket.objects.filter(pk=ticket.pk).first()
            if current_ticket is None:
                raise Http404
            if (
                current_ticket.author_id != request.user.pk
                or current_ticket.status != Ticket.Status.OPEN
            ):
                raise PermissionDenied('Only the owner of an OPEN ticket may modify it.')
            raise ValidationError(
                {'detail': 'Ticket changed while editing; refresh and try again.'}
            )

        updated_ticket = Ticket.objects.select_related('author', 'assignee', 'category').get(pk=ticket.pk)
        read_data = TicketReadSerializer(updated_ticket).data
        return Response(read_data, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        ticket = self.get_object()
        expected_state = {
            'author_id': request.user.pk,
            'status': Ticket.Status.OPEN,
            'updated_at': ticket.updated_at,
            'title': ticket.title,
            'description': ticket.description,
            'location': ticket.location,
            'category_id': ticket.category_id,
            'priority': ticket.priority,
        }

        with transaction.atomic():
            deleted_rows, _ = Ticket.objects.filter(
                pk=ticket.pk,
                **expected_state,
            ).delete()

        if deleted_rows == 0:
            current_ticket = Ticket.objects.filter(pk=ticket.pk).first()
            if current_ticket is None:
                raise Http404
            if (
                current_ticket.author_id != request.user.pk
                or current_ticket.status != Ticket.Status.OPEN
            ):
                raise PermissionDenied(
                    'Only the owner of an OPEN ticket may delete it.'
                )
            raise ValidationError(
                {'detail': 'Ticket changed while deleting; refresh and try again.'}
            )

        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=['patch'], url_path='status')
    def status(self, request, pk=None):
        """
        Update ticket status and/or priority (technician only).

        Uses an atomic compare-and-set UPDATE filtered by the persisted status
        so stale concurrent requests cannot bypass transition rules on SQLite.
        """
        ticket = self.get_object()

        with transaction.atomic():
            try:
                current_ticket = Ticket.objects.select_related(
                    'author', 'category'
                ).get(pk=ticket.pk)
            except Ticket.DoesNotExist as exc:
                raise Http404 from exc

            serializer = self.get_serializer(
                instance=current_ticket,
                data=request.data,
            )
            serializer.is_valid(raise_exception=True)

            old_status = current_ticket.status
            old_priority = current_ticket.priority
            update_fields = {'updated_at': timezone.now()}
            if 'status' in serializer.validated_data:
                update_fields['status'] = serializer.validated_data['status']
                if old_status != Ticket.Status.RESOLVED and serializer.validated_data['status'] == Ticket.Status.RESOLVED:
                    update_fields['resolved_at'] = timezone.now()
            if 'priority' in serializer.validated_data:
                update_fields['priority'] = serializer.validated_data['priority']

            try:
                updated_rows = Ticket.objects.filter(
                    pk=current_ticket.pk,
                    status=current_ticket.status,
                    priority=current_ticket.priority,
                    assignee_id=current_ticket.assignee_id,
                    updated_at=current_ticket.updated_at,
                ).update(**update_fields)
            except OperationalError as exc:
                raise ValidationError({'detail': 'Ticket changed concurrently; refresh and retry.'}) from exc

            if updated_rows == 0:
                raise ValidationError(
                    {
                        'detail': (
                            'Ticket status changed concurrently; '
                            'please refresh and retry.'
                        )
                    }
                )

            new_status = update_fields.get('status', old_status)
            new_priority = update_fields.get('priority', old_priority)
            if new_status != old_status:
                record_ticket_activity(
                    current_ticket,
                    request.user,
                    TicketActivity.Event.STATUS_CHANGED,
                    {'before': old_status, 'after': new_status},
                )
            if new_priority != old_priority:
                record_ticket_activity(
                    current_ticket,
                    request.user,
                    TicketActivity.Event.PRIORITY_CHANGED,
                    {'before': old_priority, 'after': new_priority},
                )
            current_ticket.refresh_from_db()

        read_data = TicketReadSerializer(current_ticket).data
        return Response(read_data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['patch'], url_path='assignment')
    def assignment(self, request, pk=None):
        ticket = self.get_object()
        if not can_process_tickets(request.user):
            raise PermissionDenied('Ticket operator capability is required to assign tickets.')
        serializer = TicketAssignmentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        assignee = serializer.validated_data['assignee']
        try:
            with transaction.atomic():
                current = lock_ticket_for_write(ticket.pk)
                if current.status == Ticket.Status.RESOLVED:
                    raise PermissionDenied('Resolved tickets cannot be reassigned.')
                if assignee is not None and (not is_technician(assignee) or not TechnicianProfile.objects.filter(user_id=assignee.pk, is_available=True).exists()):
                    raise ValidationError({'assignee_id': ['The selected user is not an available active technician.']})
                old_assignee_id = current.assignee_id
                old_assignee_name = current.assignee.get_username() if current.assignee_id else None
                new_assignee_id = assignee.pk if assignee else None
                if old_assignee_id == new_assignee_id:
                    updated = current
                else:
                    updated_rows = Ticket.objects.filter(
                        pk=current.pk,
                        status=current.status,
                        updated_at=current.updated_at,
                        assignee_id=old_assignee_id,
                    ).update(assignee_id=new_assignee_id, updated_at=timezone.now())
                    if not updated_rows:
                        raise ValidationError({'detail': 'Ticket changed concurrently; refresh and retry.'})
                    record_ticket_activity(
                        current,
                        request.user,
                        TicketActivity.Event.ASSIGNED if assignee else TicketActivity.Event.UNASSIGNED,
                        {
                            'before': {'id': old_assignee_id, 'username': old_assignee_name},
                            'after': {'id': new_assignee_id, 'username': assignee.get_username() if assignee else None},
                        },
                    )
                    updated = Ticket.objects.select_related('author', 'assignee', 'category').get(pk=current.pk)
        except Ticket.DoesNotExist as exc:
            raise Http404 from exc
        except OperationalError as exc:
            raise ValidationError({'detail': 'Ticket changed concurrently; refresh and retry.'}) from exc
        return Response(TicketReadSerializer(updated).data, status=status.HTTP_200_OK)


@never_cache
@api_view(['GET'])
@permission_classes([IsActiveAuthenticated])
def stats_view(request):
    """Return aggregate ticket counts scoped to the caller's visible queryset."""
    queryset = get_visible_tickets_queryset(request.user)
    counts = queryset.aggregate(
        total=Count('id'),
        open=Count('id', filter=Q(status=Ticket.Status.OPEN)),
        in_progress=Count('id', filter=Q(status=Ticket.Status.IN_PROGRESS)),
        resolved=Count('id', filter=Q(status=Ticket.Status.RESOLVED)),
    )
    return Response(
        {
            'total': counts['total'] or 0,
            'open': counts['open'] or 0,
            'in_progress': counts['in_progress'] or 0,
            'resolved': counts['resolved'] or 0,
        }
    )
