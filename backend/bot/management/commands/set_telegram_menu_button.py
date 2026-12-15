import os

from django.core.management.base import BaseCommand, CommandError

from bot.telegram_bot import configure_menu_button


class Command(BaseCommand):
    help = 'Explicitly configure the default Telegram bot menu button for the Mini App.'

    def handle(self, *args, **options):
        token = os.environ.get('TELEGRAM_BOT_TOKEN')
        webapp_url = os.environ.get('TELEGRAM_WEBAPP_URL')
        if not token or not webapp_url:
            raise CommandError('Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBAPP_URL first.')
        try:
            configure_menu_button(token, webapp_url)
        except Exception as exc:
            # Suppress the exception because HTTP errors can contain the token URL.
            raise CommandError('Telegram menu button could not be configured; verify the token, HTTPS URL, and bot configuration.') from None
        self.stdout.write(self.style.SUCCESS('Telegram menu button configured.'))
