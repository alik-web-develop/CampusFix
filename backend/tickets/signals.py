from django.db import transaction
from django.db.models.signals import post_delete
from django.dispatch import receiver

from tickets.models import Attachment


@receiver(post_delete, sender=Attachment)
def delete_attachment_file_after_commit(sender, instance, **kwargs):
    if instance.image and instance.image.name:
        storage = instance.image.storage
        name = instance.image.name
        transaction.on_commit(lambda: storage.delete(name))
