from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('tickets', '0004_collaboration_activity')]

    operations = [
        migrations.AddField(
            model_name='ticket',
            name='submission_key',
            field=models.UUIDField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='attachment',
            name='upload_key',
            field=models.UUIDField(blank=True, null=True),
        ),
        migrations.AddConstraint(
            model_name='ticket',
            constraint=models.UniqueConstraint(
                fields=('author', 'submission_key'),
                name='ticket_unique_author_submission_key',
            ),
        ),
        migrations.AddConstraint(
            model_name='attachment',
            constraint=models.UniqueConstraint(
                fields=('ticket', 'upload_key'),
                name='attachment_unique_ticket_upload_key',
            ),
        ),
    ]
