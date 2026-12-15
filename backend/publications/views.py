from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.http import FileResponse, Http404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsActiveAuthenticated, is_manager
from tickets.attachment_services import allowed_content_type, sanitize_image
from publications.models import Publication

EDIT_FIELDS = {'title', 'summary', 'content', 'category', 'event_date', 'remove_cover'}
PUBLICATION_MAX_INPUT_BYTES = 25 * 1024 * 1024
PUBLICATION_MAX_STORED_BYTES = 5 * 1024 * 1024
PUBLICATION_MAX_DIMENSION = 2560
PUBLICATION_MAX_PIXELS = 50_000_000


def publication_data(publication, request, include_content=True):
    data = {
        'id': publication.pk,
        'title': publication.title,
        'summary': publication.summary,
        'category': publication.category,
        'status': publication.status,
        'is_pinned': publication.is_pinned,
        'author': {'id': publication.author_id, 'username': publication.author.get_username()},
        'event_date': publication.event_date.isoformat() if publication.event_date else None,
        'created_at': publication.created_at.isoformat(),
        'updated_at': publication.updated_at.isoformat(),
        'published_at': publication.published_at.isoformat() if publication.published_at else None,
        'cover_url': (
            f'/api/publications/{publication.pk}/cover/?v={int(publication.updated_at.timestamp() * 1_000_000)}'
            if publication.cover else None
        ),
    }
    if include_content:
        data['content'] = publication.content
    return data


def validate_publication_payload(payload, *, creating=False):
    if not hasattr(payload, 'keys'):
        raise ValidationError({'detail': 'Expected an object.'})
    unknown = sorted(set(payload.keys()) - EDIT_FIELDS - {'cover'})
    if unknown:
        raise ValidationError({field: ['This field is not allowed.'] for field in unknown})
    errors = {}
    values = {}
    limits = {'title': (160, True), 'summary': (400, True), 'content': (20000, True)}
    for field, (limit, required) in limits.items():
        raw = payload.get(field)
        if raw is None:
            if creating:
                errors[field] = ['This field is required.']
            elif field in payload:
                errors[field] = ['This field cannot be null.']
            continue
        if not isinstance(raw, str):
            errors[field] = ['Must be text.']
            continue
        value = raw.strip()
        if not value:
            errors[field] = ['This field cannot be blank.']
        elif len(value) > limit:
            errors[field] = [f'Ensure this value has at most {limit} characters.']
        else:
            values[field] = value
    if creating and 'category' not in payload:
        values['category'] = Publication.Category.ANNOUNCEMENTS
    elif 'category' in payload:
        category = payload['category']
        if category not in Publication.Category.values:
            errors['category'] = ['Choose a supported publication category.']
        else:
            values['category'] = category
    if 'event_date' in payload:
        from datetime import date
        raw_date = payload['event_date']
        if raw_date in ('', None):
            values['event_date'] = None
        else:
            try:
                values['event_date'] = date.fromisoformat(raw_date)
            except (TypeError, ValueError):
                errors['event_date'] = ['Use a valid date.']
    if 'remove_cover' in payload:
        if payload['remove_cover'] not in (True, False, 'true', 'false'):
            errors['remove_cover'] = ['Must be a boolean value.']
        else:
            values['remove_cover'] = payload['remove_cover'] in (True, 'true')
    if errors:
        raise ValidationError(errors)
    return values


def get_publication_or_404(pk, *, manager=False):
    queryset = Publication.objects.select_related('author')
    if not manager:
        queryset = queryset.filter(status=Publication.Status.PUBLISHED)
    publication = queryset.filter(pk=pk).first()
    if not publication:
        raise Http404
    return publication


@method_decorator(never_cache, name='dispatch')
class PublicationListView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request):
        queryset = Publication.objects.filter(status=Publication.Status.PUBLISHED).select_related('author')
        category = request.query_params.get('category', '').strip()
        if category:
            if category not in Publication.Category.values:
                raise ValidationError({'category': ['Choose a supported category.']})
            queryset = queryset.filter(category=category)
        return Response([publication_data(item, request, include_content=False) for item in queryset])


@method_decorator(never_cache, name='dispatch')
class PublicationDetailView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, pk):
        return Response(publication_data(get_publication_or_404(pk), request))


@method_decorator(never_cache, name='dispatch')
class PublicationCoverView(APIView):
    permission_classes = [IsActiveAuthenticated]

    def get(self, request, pk):
        publication = Publication.objects.filter(pk=pk).select_related('author').first()
        if not publication or not publication.cover:
            raise Http404
        if publication.status != Publication.Status.PUBLISHED and not is_manager(request.user):
            raise Http404
        try:
            response = FileResponse(publication.cover.open('rb'), content_type=allowed_content_type(publication.cover))
        except OSError as exc:
            raise Http404 from exc
        response['X-Content-Type-Options'] = 'nosniff'
        response['Cache-Control'] = 'private, no-store'
        extension = {
            'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
        }.get(response['Content-Type'], '.bin')
        response['Content-Disposition'] = f'inline; filename="publication-{publication.pk}-cover{extension}"'
        return response


@method_decorator(never_cache, name='dispatch')
class PublicationManagementListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def check_manager(self, request):
        if not is_manager(request.user):
            raise PermissionDenied('Publication management capability is required.')

    def get(self, request):
        self.check_manager(request)
        queryset = Publication.objects.select_related('author')
        search = request.query_params.get('search', '').strip()
        category = request.query_params.get('category', '').strip()
        state = request.query_params.get('status', '').strip()
        if search:
            from django.db.models import Q
            queryset = queryset.filter(Q(title__icontains=search) | Q(summary__icontains=search))
        if category:
            queryset = queryset.filter(category=category)
        if state:
            queryset = queryset.filter(status=state)
        return Response([publication_data(item, request) for item in queryset])

    def post(self, request):
        self.check_manager(request)
        values = validate_publication_payload(request.data, creating=True)
        upload = request.data.get('cover')
        sanitized = None
        if upload:
            try:
                sanitized, _ = sanitize_image(
                    upload,
                    max_input_bytes=PUBLICATION_MAX_INPUT_BYTES,
                    max_output_bytes=PUBLICATION_MAX_STORED_BYTES,
                    max_dimension=PUBLICATION_MAX_DIMENSION,
                    max_pixels=PUBLICATION_MAX_PIXELS,
                )
            except DjangoValidationError as exc:
                raise ValidationError({'cover': exc.messages}) from exc
        publication = Publication(author=request.user, **{key: value for key, value in values.items() if key != 'remove_cover'})
        stored_name = None
        storage = publication.cover.storage
        if sanitized:
            publication.cover.save(sanitized.name, sanitized, save=False)
            stored_name = publication.cover.name
        try:
            with transaction.atomic():
                publication.full_clean(exclude=['cover'])
                publication.save()
        except Exception:
            if stored_name:
                storage.delete(stored_name)
            raise
        return Response(publication_data(publication, request), status=status.HTTP_201_CREATED)


@method_decorator(never_cache, name='dispatch')
class PublicationManagementDetailView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def check_manager(self, request):
        if not is_manager(request.user):
            raise PermissionDenied('Publication management capability is required.')

    def patch(self, request, pk):
        self.check_manager(request)
        publication = get_publication_or_404(pk, manager=True)
        if publication.status == Publication.Status.ARCHIVED:
            raise PermissionDenied('Archived publications are read-only.')
        values = validate_publication_payload(request.data)
        upload = request.data.get('cover')
        new_cover = None
        old_name = publication.cover.name if publication.cover else None
        new_name = None
        storage = publication.cover.storage
        if upload:
            try:
                new_cover, _ = sanitize_image(
                    upload,
                    max_input_bytes=PUBLICATION_MAX_INPUT_BYTES,
                    max_output_bytes=PUBLICATION_MAX_STORED_BYTES,
                    max_dimension=PUBLICATION_MAX_DIMENSION,
                    max_pixels=PUBLICATION_MAX_PIXELS,
                )
            except DjangoValidationError as exc:
                raise ValidationError({'cover': exc.messages}) from exc
        remove_cover = values.pop('remove_cover', False)
        for key, value in values.items():
            setattr(publication, key, value)
        if remove_cover or new_cover:
            publication.cover = ''
        try:
            with transaction.atomic():
                publication.full_clean(exclude=['cover'])
                if new_cover:
                    publication.cover.save(new_cover.name, new_cover, save=False)
                    new_name = publication.cover.name
                publication.save()
        except Exception:
            if new_name:
                storage.delete(new_name)
            raise
        if old_name and (remove_cover or new_cover):
            transaction.on_commit(lambda: publication.cover.storage.delete(old_name))
        return Response(publication_data(publication, request))


@method_decorator(never_cache, name='dispatch')
class PublicationActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if not is_manager(request.user):
            raise PermissionDenied('Publication management capability is required.')
        if set(request.data) != {'action'}:
            raise ValidationError({'action': ['Provide only an action.']})
        action_name = request.data['action']
        publication = get_publication_or_404(pk, manager=True)
        with transaction.atomic():
            if action_name == 'publish' and publication.status == Publication.Status.DRAFT:
                publication.status = Publication.Status.PUBLISHED
                publication.published_at = timezone.now()
            elif action_name == 'unpublish' and publication.status == Publication.Status.PUBLISHED:
                publication.status = Publication.Status.DRAFT
                publication.published_at = None
                publication.is_pinned = False
            elif action_name == 'archive' and publication.status != Publication.Status.ARCHIVED:
                publication.status = Publication.Status.ARCHIVED
                publication.is_pinned = False
            elif action_name == 'pin' and publication.status == Publication.Status.PUBLISHED:
                publication.is_pinned = True
            elif action_name == 'unpin' and publication.is_pinned:
                publication.is_pinned = False
            else:
                raise ValidationError({'action': ['This action is not valid for the current publication state.']})
            publication.save()
        return Response(publication_data(publication, request))
