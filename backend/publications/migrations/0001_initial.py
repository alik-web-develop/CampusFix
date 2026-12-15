import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models
import publications.models
import tickets.models


class Migration(migrations.Migration):
    initial = True
    dependencies = [migrations.swappable_dependency(settings.AUTH_USER_MODEL), ('tickets', '0005_upload_idempotency')]
    operations = [
        migrations.CreateModel(
            name='Publication',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('title', models.CharField(max_length=160)),
                ('summary', models.CharField(max_length=400)),
                ('content', models.TextField(max_length=20000)),
                ('category', models.CharField(choices=[('technology', 'Technology'), ('competitions', 'Competitions'), ('school-events', 'School events'), ('maintenance', 'Maintenance'), ('announcements', 'General announcements')], default='announcements', max_length=24)),
                ('cover', models.ImageField(blank=True, max_length=255, storage=tickets.models.PrivateAttachmentStorage(), upload_to=publications.models.publication_cover_path)),
                ('status', models.CharField(choices=[('draft', 'Draft'), ('published', 'Published'), ('archived', 'Archived')], db_index=True, default='draft', max_length=12)),
                ('is_pinned', models.BooleanField(db_index=True, default=False)),
                ('event_date', models.DateField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('published_at', models.DateTimeField(blank=True, null=True)),
                ('author', models.ForeignKey(on_delete=django.db.models.deletion.PROTECT, related_name='campus_publications', to=settings.AUTH_USER_MODEL)),
            ],
            options={'ordering': ['-is_pinned', '-published_at', '-created_at', '-id']},
        ),
    ]
