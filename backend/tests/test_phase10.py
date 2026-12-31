"""Campus rehearsal uses the application routes with in-memory auth and storage."""
import asyncio
import threading
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

import httpx
import test_milestone as fixture
from test_milestone import main, AuthApiError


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
                # More successful sign-ins than the old shared limit of 60 still work.
                for i in range(30):
                    response = await client.post('/login', json=dict(email=f'new{i}@example.com',password='test'))
                    self.assertEqual(response.status_code, 200)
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

    def fail_sign_in(self, code='invalid_credentials', status=400):
        self.auth.auth.sign_in_with_password.side_effect = AuthApiError('private', status, code)

    def test_password_guessing_from_one_ip_still_stops_after_sixty(self):
        self.fail_sign_in()
        for i in range(61):
            r = self.client.post('/login', json={'email':f'guess{i}@example.com','password':'x'})
            self.assertEqual(r.status_code, 429 if i == 60 else 400)
        self.assertEqual(self.auth.auth.sign_in_with_password.call_count, 60)
        self.assertTrue(0 < int(r.headers['retry-after']) <= 600)
        self.assertTrue(r.headers['x-request-id'])
        # Even a correct guess is refused while the address is paused.
        self.auth.auth.sign_in_with_password.side_effect = None
        self.assertEqual(self.client.post('/login', json={'email':'a@example.com','password':'x'}).status_code, 429)
        for bucket in self.db.rows['security_buckets']:
            bucket['expires_at'] = '2026-01-01T00:00:00.12345+00:00'  # PostgREST returns text.
        with patch.object(main.pilot, 'security_slot'):
            main.pilot.check_login_failures()

    def test_provider_limits_and_unconfirmed_email_are_not_wrong_passwords(self):
        for code, status in (('over_request_rate_limit', 429), ('email_not_confirmed', 400), ('unexpected_failure', 500)):
            self.fail_sign_in(code, status)
            self.client.post('/login', json={'email':'a@example.com','password':'x'})
        self.assertFalse([b for b in self.db.rows['security_buckets'] if b['key'].startswith('login-failed-ip')])

    def test_login_fails_closed_when_the_failure_count_is_unavailable(self):
        with patch.object(self.db, 'table', side_effect=RuntimeError('private storage detail')):
            r = self.client.post('/login', json={'email':'a@example.com','password':'x'})
        self.assertEqual(r.status_code, 503)
        self.assertNotIn('private', r.text)
        self.auth.auth.sign_in_with_password.assert_not_called()

    def test_signup_with_an_existing_email_matches_a_new_account(self):
        new, existing = str(uuid4()), str(uuid4())
        form = {'email':'same@example.com','password':'synthetic-test-only'}
        self.auth.auth.sign_up.return_value = SimpleNamespace(user=SimpleNamespace(id=new, identities=[{'id':'1'}]))
        first = self.client.post('/signup', json=form)
        # An unconfirmed account returns the same user, whose profile already exists.
        repeated = self.client.post('/signup', json=form)
        self.auth.auth.sign_up.return_value = SimpleNamespace(user=SimpleNamespace(id=existing, identities=[]))
        placeholder = self.client.post('/signup', json=form)
        for r in (first, repeated, placeholder):
            self.assertEqual(r.status_code, 200)
            self.assertEqual(set(r.json()), {'success','user_id'})
        self.assertEqual([p['id'] for p in self.db.rows['profiles']], [new])

    def test_repeated_signup_keeps_an_existing_profile(self):
        user = str(uuid4())
        self.db.rows['profiles'] = [{'id':user,'full_name':'Synthetic','target_role':'Developer'}]
        self.auth.auth.sign_up.return_value = SimpleNamespace(user=SimpleNamespace(id=user, identities=[{'id':'1'}]))
        self.client.post('/signup', json={'email':'a@example.com','password':'synthetic-test-only'})
        self.assertEqual(self.db.rows['profiles'][0]['full_name'], 'Synthetic')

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
