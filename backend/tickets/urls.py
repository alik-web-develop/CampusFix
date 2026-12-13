from django.urls import include, path
from rest_framework.routers import DefaultRouter

from tickets.views import CategoryListView, TicketViewSet, stats_view
from tickets.attachment_views import TicketAttachmentContentView, TicketAttachmentDeleteView, TicketAttachmentListCreateView

router = DefaultRouter()
router.register('tickets', TicketViewSet, basename='ticket')

urlpatterns = [
    path('tickets/<int:ticket_pk>/attachments/', TicketAttachmentListCreateView.as_view(), name='ticket-attachments'),
    path('tickets/<int:ticket_pk>/attachments/<int:attachment_pk>/content/', TicketAttachmentContentView.as_view(), name='ticket-attachment-content'),
    path('tickets/<int:ticket_pk>/attachments/<int:attachment_pk>/', TicketAttachmentDeleteView.as_view(), name='ticket-attachment-detail'),
    path('categories/', CategoryListView.as_view(), name='category-list'),
    path('stats/', stats_view, name='ticket-stats'),
    path('', include(router.urls)),
]
