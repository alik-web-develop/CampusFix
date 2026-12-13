from django.db import transaction
from django.db.models import Count, Q
from django.http import Http404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from accounts.permissions import (
    IsActiveAuthenticated,
    IsOwnerOfOpenTicket,
    IsTechnicianObjectPermission,
    get_visible_tickets_queryset,
)
from tickets.models import Category, Ticket
from tickets.serializers import (
    CategorySerializer,
    TicketReadSerializer,
    TicketStatusUpdateSerializer,
    TicketWriteSerializer,
)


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
        base_qs = Ticket.objects.select_related('author', 'category').order_by(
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

        if errors:
            raise ValidationError(errors)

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
        ticket = serializer.save(author=request.user)
        read_data = TicketReadSerializer(ticket).data
        return Response(read_data, status=status.HTTP_201_CREATED)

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
        update_fields = {'updated_at': timezone.now()}
        for field_name, value in serializer.validated_data.items():
            if field_name == 'category':
                ticket.category = value
                update_fields['category_id'] = value.pk
            else:
                setattr(ticket, field_name, value)
                update_fields[field_name] = value
        ticket.full_clean()

        with transaction.atomic():
            updated_rows = Ticket.objects.filter(
                pk=ticket.pk,
                **expected_state,
            ).update(**update_fields)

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

        updated_ticket = Ticket.objects.select_related('author', 'category').get(pk=ticket.pk)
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

            update_fields = {'updated_at': timezone.now()}
            if 'status' in serializer.validated_data:
                update_fields['status'] = serializer.validated_data['status']
            if 'priority' in serializer.validated_data:
                update_fields['priority'] = serializer.validated_data['priority']

            updated_rows = Ticket.objects.filter(
                pk=current_ticket.pk,
                status=current_ticket.status,
            ).update(**update_fields)

            if updated_rows == 0:
                raise ValidationError(
                    {
                        'detail': (
                            'Ticket status changed concurrently; '
                            'please refresh and retry.'
                        )
                    }
                )

            current_ticket.refresh_from_db()

        read_data = TicketReadSerializer(current_ticket).data
        return Response(read_data, status=status.HTTP_200_OK)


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
