from django.apps import apps
from django.contrib.auth import get_user_model
from django.db.models.signals import m2m_changed
from django.dispatch import receiver

from accounts.models import TechnicianProfile

User = get_user_model()


@receiver(m2m_changed, sender=User.groups.through)
def provision_technician_profile(sender, instance, action, reverse, model, pk_set, **kwargs):
    if action != 'post_add':
        return
    Group = apps.get_model('auth', 'Group')
    staff_id = Group.objects.filter(name='Staff').values_list('pk', flat=True).first()
    if staff_id is None:
        return
    if reverse:
        if instance.pk == staff_id:
            for user in User.objects.filter(pk__in=pk_set):
                TechnicianProfile.objects.get_or_create(user=user)
    elif staff_id in pk_set:
        TechnicianProfile.objects.get_or_create(user=instance)
