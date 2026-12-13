from django.contrib import admin
from django.db.models import Count

from tickets.models import Attachment, Category, Ticket


@admin.register(Attachment)
class AttachmentAdmin(admin.ModelAdmin):
    list_display = ('id', 'ticket', 'uploader', 'kind', 'size', 'created_at')
    fields = ('ticket', 'uploader', 'kind', 'size', 'created_at')
    readonly_fields = ('ticket', 'uploader', 'kind', 'size', 'created_at')
    list_select_related = ('ticket', 'uploader')

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'description', 'ticket_count')
    search_fields = ('name', 'description')
    ordering = ('name', 'id')

    def get_queryset(self, request):
        queryset = super().get_queryset(request)
        return queryset.annotate(_ticket_count=Count('tickets'))

    @admin.display(ordering='_ticket_count', description='Tickets')
    def ticket_count(self, obj):
        return obj._ticket_count


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'title',
        'category',
        'author',
        'status',
        'priority',
        'location',
        'created_at',
        'updated_at',
    )
    list_filter = ('status', 'priority', 'category', 'created_at')
    search_fields = (
        'title',
        'description',
        'location',
        'author__username',
        'category__name',
    )
    readonly_fields = ('created_at', 'updated_at')
    list_select_related = ('author', 'category')
    autocomplete_fields = ('author', 'category')
    ordering = ('-created_at', '-id')
