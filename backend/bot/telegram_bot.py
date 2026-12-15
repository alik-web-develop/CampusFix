"""Small standard-library Telegram bot for the CampusFix Mini App."""
import json
import os
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen


BOT_TOKEN_ENV = 'TELEGRAM_BOT_TOKEN'
WEBAPP_URL_ENV = 'TELEGRAM_WEBAPP_URL'
WELCOME_TEXT = 'Welcome to CampusFix. Report campus maintenance issues, follow ticket progress, and read campus updates.'
HELP_TEXT = 'CampusFix helps students and staff report campus issues and follow their progress. Use Open CampusFix to sign in to your existing account.'


def validate_webapp_url(value):
    parsed = urlparse(value or '')
    local_http = parsed.scheme == 'http' and parsed.hostname in {'localhost', '127.0.0.1'}
    if not parsed.hostname or parsed.username or parsed.password or not (parsed.scheme == 'https' or local_http):
        raise ValueError('TELEGRAM_WEBAPP_URL must be HTTPS (or localhost HTTP for development).')
    return value


class TelegramBot:
    def __init__(self, token, webapp_url, *, opener=urlopen, sleep=time.sleep):
        if not token:
            raise ValueError('TELEGRAM_BOT_TOKEN is required.')
        self.token = token
        self.webapp_url = validate_webapp_url(webapp_url)
        self.opener = opener
        self.sleep = sleep
        self.offset = 0

    def _request(self, method, payload):
        url = f'https://api.telegram.org/bot{self.token}/{method}'
        request = Request(url, data=json.dumps(payload).encode('utf-8'), headers={'Content-Type': 'application/json'}, method='POST')
        with self.opener(request, timeout=25) as response:
            result = json.loads(response.read().decode('utf-8'))
        if not result.get('ok'):
            raise RuntimeError('Telegram API request was rejected.')
        return result.get('result')

    def handle_update(self, update):
        message = update.get('message') or {}
        text = message.get('text', '').strip().split(maxsplit=1)[0].split('@', 1)[0].lower()
        chat = message.get('chat') or {}
        chat_id = chat.get('id')
        if not chat_id or text not in {'/start', '/help'}:
            return
        payload = {'chat_id': chat_id, 'text': WELCOME_TEXT if text == '/start' else HELP_TEXT}
        if text == '/start' and chat.get('type') == 'private':
            payload['reply_markup'] = {'inline_keyboard': [[{'text': 'Open CampusFix', 'web_app': {'url': self.webapp_url}}]]}
        self._request('sendMessage', payload)

    def poll_once(self):
        updates = self._request('getUpdates', {'offset': self.offset, 'timeout': 20, 'allowed_updates': ['message']}) or []
        for update in updates:
            self.offset = max(self.offset, int(update.get('update_id', 0)) + 1)
            try:
                self.handle_update(update)
            except (HTTPError, URLError, TimeoutError, ValueError, RuntimeError):
                # Do not include HTTP errors in logs: their URL carries the secret token.
                continue

    def run(self):
        failures = 0
        while True:
            try:
                self.poll_once()
                failures = 0
            except KeyboardInterrupt:
                return
            except (HTTPError, URLError, TimeoutError, ValueError, RuntimeError, json.JSONDecodeError):
                failures += 1
                self.sleep(min(30, 2 ** min(failures - 1, 5)))


def configure_menu_button(token, webapp_url, *, opener=urlopen):
    bot = TelegramBot(token, webapp_url, opener=opener)
    return bot._request('setChatMenuButton', {'menu_button': {'type': 'web_app', 'text': 'Open CampusFix', 'web_app': {'url': bot.webapp_url}}})


def main():
    token = os.environ.get(BOT_TOKEN_ENV)
    webapp_url = os.environ.get(WEBAPP_URL_ENV)
    bot = TelegramBot(token, webapp_url)
    print('CampusFix Telegram bot started. Press Ctrl+C to stop.')
    bot.run()


if __name__ == '__main__':
    main()
