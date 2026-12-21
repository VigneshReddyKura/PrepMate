"""Campus rehearsal uses the application routes with in-memory auth and storage."""
import asyncio
import threading
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

import httpx
import test_milestone as fixture
from test_milestone import main


class CampusTests(TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def test_fifty_students_one_ip(self):
        self.auth.auth.sign_up.side_effect = lambda body: SimpleNamespace(user=SimpleNamespace(id=str(uuid4())))
        self.auth.auth.sign_in_with_password.side_effect = lambda body: SimpleNamespace(
            session=SimpleNamespace(access_token='test', refresh_token='test', expires_at=100),
            user=SimpleNamespace(id=str(uuid4())))
        original = self.db.rpc
        lock = threading.Lock()

        def atomic(name, params):
            def run():
                with lock:
                    return original(name, params).execute()
            return SimpleNamespace(execute=run)

        async def exercise():
            transport = httpx.ASGITransport(app=main.app, client=('192.0.2.5', 8000))
            async with httpx.AsyncClient(transport=transport, base_url='http://test') as client:
                async def student(i):
                    form = dict(email=f'practice{i}@example.com', password='synthetic-test-only')
                    for path in ('/signup', '/login'):
                        r = await client.post(path, json=form)
                        self.assertEqual(r.status_code, 200, r.text)
                        self.assertTrue(r.json()['success'])
                await asyncio.gather(*(student(i) for i in range(50)))
                for i in range(11):
                    response = await client.post('/login', json=dict(email=f'new{i}@example.com',password='test'))
                    self.assertEqual(response.status_code, 429 if i == 10 else 200)
                self.assertEqual(response.headers['retry-after'], '600')
                self.assertTrue(response.headers['x-request-id'])
                self.assertEqual((await client.get('/health')).status_code, 200)
                self.assertEqual((await client.post('/forgot-password', json={'email':'a@example.com'})).status_code, 200)
        with patch.object(self.db, 'rpc', side_effect=atomic):
            asyncio.run(exercise())
        self.assertNotIn('@example.com', str(self.db.rows['security_buckets']))

    def test_same_account_limit_and_cors(self):
        self.auth.auth.sign_in_with_password.return_value = SimpleNamespace(
            session=SimpleNamespace(access_token='test', refresh_token='test', expires_at=100),
            user=SimpleNamespace(id=str(uuid4())))
        for index in range(21):
            r = self.client.post('/login', json={'email':'same@example.com','password':'x'},
                                 headers={'Origin':'https://prepmate-ruddy.vercel.app'})
            self.assertEqual(r.status_code, 429 if index == 20 else 200)
        self.assertIn('Retry-After', r.headers['access-control-expose-headers'])
        self.assertEqual(self.auth.auth.sign_in_with_password.call_count, 20)

    def test_health_does_not_construct_provider(self):
        with patch.object(main, 'gemini_client', main.DeferredProvider()), patch('google.genai.Client') as client:
            self.assertEqual(self.client.get('/health').json()['trust'], 1)
            client.assert_not_called()
            self.assertIs(main.gemini_client.models, main.gemini_client.models)
            client.assert_called_once()

    def test_provider_mail_quota_has_a_private_retry_message(self):
        error = RuntimeError('private provider content')
        error.code = 'over_email_send_rate_limit'
        self.auth.auth.resend.side_effect = error
        self.auth.auth.reset_password_for_email.side_effect = error
        for route in ('/resend-confirmation', '/forgot-password'):
            r = self.client.post(route, json={'email':'test@example.com'})
            self.assertEqual(r.status_code, 429)
            self.assertEqual(r.headers['retry-after'], '3600')
            self.assertNotIn('private provider',r.text)
            self.assertNotIn('test@example.com',r.text)
