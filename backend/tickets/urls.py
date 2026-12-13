from django.urls import include, path
from rest_framework.routers import DefaultRouter

from tickets.views import CategoryListView, TicketViewSet, stats_view

router = DefaultRouter()
router.register('tickets', TicketViewSet, basename='ticket')

urlpatterns = [
    path('categories/', CategoryListView.as_view(), name='category-list'),
    path('stats/', stats_view, name='ticket-stats'),
    path('', include(router.urls)),
]
