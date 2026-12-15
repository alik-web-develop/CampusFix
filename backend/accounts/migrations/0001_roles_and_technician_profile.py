from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


ROLE_GROUPS = ('Student', 'Teacher', 'Manager', 'Admin')


def provision_roles(apps, schema_editor):
    Group = apps.get_model('auth', 'Group')
    User = apps.get_model(*settings.AUTH_USER_MODEL.split('.'))
    TechnicianProfile = apps.get_model('accounts', 'TechnicianProfile')
    db = schema_editor.connection.alias
    groups = {name: Group.objects.using(db).get_or_create(name=name)[0] for name in ROLE_GROUPS}
    staff = Group.objects.using(db).filter(name='Staff').first()
    through = User.groups.through
    role_ids = [group.pk for group in groups.values()]
    for user in User.objects.using(db).all().iterator():
        has_roles = through.objects.using(db).filter(user_id=user.pk, group_id__in=role_ids).exists()
        is_staff_tech = staff and through.objects.using(db).filter(user_id=user.pk, group_id=staff.pk).exists()
        if not has_roles and not is_staff_tech and not user.is_superuser:
            through.objects.using(db).get_or_create(user_id=user.pk, group_id=groups['Student'].pk)
        if is_staff_tech:
            TechnicianProfile.objects.using(db).get_or_create(user_id=user.pk)


class Migration(migrations.Migration):
    initial = True
    dependencies = [
        ('auth', '0012_alter_user_first_name_max_length'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]
    operations = [
        migrations.CreateModel(
            name='TechnicianProfile',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('is_available', models.BooleanField(default=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('user', models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name='technician_profile', to=settings.AUTH_USER_MODEL)),
            ],
        ),
        migrations.RunPython(provision_roles, migrations.RunPython.noop),
    ]
