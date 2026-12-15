import io
import json
import unittest
from unittest.mock import Mock

from bot.telegram_bot import TelegramBot, validate_webapp_url


class FakeResponse:
    def __init__(self, result):
        self.body = json.dumps({'ok': True, 'result': result}).encode()

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return self.body


class TelegramBotTests(unittest.TestCase):
    def test_webapp_url_requires_https_except_local_development(self):
        self.assertEqual(validate_webapp_url('https://campus.example'), 'https://campus.example')
        self.assertEqual(validate_webapp_url('http://localhost:5173'), 'http://localhost:5173')
        with self.assertRaises(ValueError):
            validate_webapp_url('http://campus.example')

    def test_start_sends_private_web_app_button(self):
        opener = Mock(return_value=FakeResponse(True))
        bot = TelegramBot('dummy-token', 'https://campus.example', opener=opener)
        bot.handle_update({'message': {'text': '/start', 'chat': {'id': 42, 'type': 'private'}}})
        request = opener.call_args.args[0]
        payload = json.loads(request.data)
        self.assertEqual(payload['chat_id'], 42)
        self.assertEqual(payload['reply_markup']['inline_keyboard'][0][0]['web_app']['url'], 'https://campus.example')

    def test_group_start_does_not_create_mini_app_button(self):
        opener = Mock(return_value=FakeResponse(True))
        bot = TelegramBot('dummy-token', 'https://campus.example', opener=opener)
        bot.handle_update({'message': {'text': '/start', 'chat': {'id': -42, 'type': 'group'}}})
        payload = json.loads(opener.call_args.args[0].data)
        self.assertNotIn('reply_markup', payload)

    def test_start_at_usernames_is_recognized_and_offsets_advance(self):
        opener = Mock(side_effect=[FakeResponse([{'update_id': 4, 'message': {'text': '/help@campusfixbot', 'chat': {'id': 5, 'type': 'private'}}}]), FakeResponse(True), FakeResponse([])])
        bot = TelegramBot('dummy-token', 'https://campus.example', opener=opener)
        bot.poll_once()
        self.assertEqual(bot.offset, 5)
        self.assertEqual(json.loads(opener.call_args_list[1].args[0].data)['chat_id'], 5)
