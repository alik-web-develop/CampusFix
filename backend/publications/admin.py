from django.contrib import admin

from publications.models import Publication


@admin.register(Publication)
class PublicationAdmin(admin.ModelAdmin):
    list_display = ('title', 'category', 'status', 'is_pinned', 'author', 'published_at')
    list_filter = ('status', 'category', 'is_pinned')
    search_fields = ('title', 'summary', 'content')
    readonly_fields = ('created_at', 'updated_at', 'published_at')

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
