from django.urls import path

from accounts.views import (ManagementRoleDetailView, ManagementRoleListView, ManagementTechnicianDetailView, ManagementTechnicianListView, csrf_view, login_view, logout_view, me_view, register_view)

urlpatterns = [
    path('csrf/', csrf_view, name='auth-csrf'),
    path('register/', register_view, name='auth-register'),
    path('login/', login_view, name='auth-login'),
    path('logout/', logout_view, name='auth-logout'),
    path('me/', me_view, name='auth-me'),
    path('management/roles/', ManagementRoleListView.as_view(), name='management-roles'),
    path('management/roles/<int:user_id>/', ManagementRoleDetailView.as_view(), name='management-role-detail'),
    path('management/technicians/', ManagementTechnicianListView.as_view(), name='management-technicians'),
    path('management/technicians/<int:user_id>/', ManagementTechnicianDetailView.as_view(), name='management-technician-detail'),
]
