from django.urls import path

from publications.views import (PublicationActionView, PublicationCoverView, PublicationDetailView, PublicationListView, PublicationManagementDetailView, PublicationManagementListCreateView)

urlpatterns = [
    path('publications/', PublicationListView.as_view(), name='publication-list'),
    path('publications/management/', PublicationManagementListCreateView.as_view(), name='publication-management-list'),
    path('publications/management/<int:pk>/', PublicationManagementDetailView.as_view(), name='publication-management-detail'),
    path('publications/management/<int:pk>/action/', PublicationActionView.as_view(), name='publication-action'),
    path('publications/<int:pk>/cover/', PublicationCoverView.as_view(), name='publication-cover'),
    path('publications/<int:pk>/', PublicationDetailView.as_view(), name='publication-detail'),
]
