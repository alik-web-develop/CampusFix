from django.contrib.auth import get_user_model
from django.db import OperationalError, transaction
from django.http import Http404
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import generics, status
from rest_framework.exceptions import APIException, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsActiveAuthenticated, IsTicketOperator, can_process_tickets, get_visible_tickets_queryset, is_technician
from tickets.activity_services import lock_ticket_for_write, record_ticket_activity
from tickets.collaboration_serializers import (
    CommentCreateSerializer,
    CommentReadSerializer,
    TechnicianSerializer,
    TicketActivitySerializer,
)
from tickets.models import Comment, Ticket, TicketActivity

User = get_user_model()


class TicketMutationConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = 'Ticket changed concurrently. Refresh and retry.'
    default_code = 'conflict'


def get_visible_ticket(user, ticket_id):
    ticket = get_visible_tickets_queryset(
        user,
        Ticket.objects.select_related('author'),
    ).filter(pk=ticket_id).first()
    if ticket is None:
        raise Http404
    return ticket


@method_decorator(never_cache, name='dispatch')
class TechnicianListView(generics.ListAPIView):
    permission_classes = [IsTicketOperator]
    serializer_class = TechnicianSerializer
    pagination_class = None

    def get_queryset(self):
        candidates = User.objects.filter(
            is_active=True,
            groups__name='Staff',
            technician_profile__is_available=True,
        ).distinct().order_by('username', 'id')
        eligible_ids = [user.pk for user in candidates if is_technician(user)]
        return candidates.filter(pk__in=eligible_ids)


@method_decorator(never_cache, name='dispatch')
class TicketCommentListCreateView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, ticket_pk):
        ticket = get_visible_ticket(request.user, ticket_pk)
        comments = Comment.objects.filter(ticket=ticket).select_related('author')
        return Response(CommentReadSerializer(comments, many=True).data)

    def post(self, request, ticket_pk):
        ticket = get_visible_ticket(request.user, ticket_pk)
        if not (can_process_tickets(request.user) or ticket.author_id == request.user.pk):
            raise PermissionDenied('Only the ticket owner or a technician may comment.')
        serializer = CommentCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                current = lock_ticket_for_write(ticket.pk)
                if not get_visible_tickets_queryset(request.user, Ticket.objects.all()).filter(pk=current.pk).exists():
                    raise Http404
                if not (can_process_tickets(request.user) or current.author_id == request.user.pk):
                    raise PermissionDenied('Only the ticket owner or a technician may comment.')
                if current.status == Ticket.Status.RESOLVED:
                    raise PermissionDenied('Resolved tickets do not accept comments.')
                comment = Comment.objects.create(
                    ticket=current,
                    author=request.user,
                    body=serializer.validated_data['body'],
                )
                record_ticket_activity(
                    current,
                    request.user,
                    TicketActivity.Event.COMMENT_ADDED,
                    {'comment_id': comment.pk},
                )
        except Ticket.DoesNotExist as exc:
            raise Http404 from exc
        except OperationalError as exc:
            raise TicketMutationConflict() from exc
        comment = Comment.objects.select_related('author').get(pk=comment.pk)
        return Response(CommentReadSerializer(comment).data, status=status.HTTP_201_CREATED)


@method_decorator(never_cache, name='dispatch')
class TicketActivityListView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, ticket_pk):
        ticket = get_visible_ticket(request.user, ticket_pk)
        events = TicketActivity.objects.filter(ticket=ticket).select_related('actor')
        return Response(TicketActivitySerializer(events, many=True).data)
