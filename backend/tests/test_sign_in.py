"""Confirmation codes, honest email errors and Google sign-in, all offline."""
from types import SimpleNamespace as NS
from unittest import TestCase
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import test_milestone as fixture
from auth_recovery import easy_password
from sign_in import GoogleStatus
from test_milestone import AuthApiError, main

SOON = 'For security purposes, you can only request this after 42 seconds.'
FORM = {'email': 'a@example.com', 'password': 'synthetic-test-only'}


class SignInTests(TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)
        self.user = str(uuid4())
        self.session = NS(session=NS(access_token='access', refresh_token='refresh', expires_at=100), user=NS(id=self.user))

    def post(self, path, body):
        return self.client.post(path, json=body)

    def test_code_and_link_sign_the_student_in(self):
        verify = self.auth.auth.verify_otp
        verify.return_value = self.session
        r = self.post('/confirm-email', {'email': ' A@Example.com ', 'code': '123456'})
        self.assertEqual((r.status_code, r.json()['access_token'], r.json()['user_id']), (200, 'access', self.user))
        verify.assert_called_with({'email': 'a@example.com', 'token': '123456', 'type': 'signup'})
        self.assertEqual(self.post('/confirm-email', {'token_hash': 'h' * 40}).status_code, 200)
        verify.assert_called_with({'token_hash': 'h' * 40, 'type': 'signup'})
        self.assertEqual([p['id'] for p in self.db.rows['profiles'] if p['id'] == self.user], [self.user])

    def test_confirmation_needs_exactly_one_proof(self):
        for body in ({}, {'email': 'a@example.com'}, {'code': '123456'}, {'email': 'a@example.com', 'code': '12345'},
                     {'email': 'a@example.com', 'code': 'abcdef'}, {'email': 'a@example.com', 'code': '123456', 'token_hash': 'h' * 40},
                     {'email': 'nobody', 'code': '123456'}):
            self.assertEqual(self.post('/confirm-email', body).status_code, 422)
        self.auth.auth.verify_otp.assert_not_called()

    def test_eight_characters_are_enough_unless_easy_to_guess(self):
        for password, allowed in [('river42x', True), ('nikhil-river', True), ('Password@123', False), ('98765432', False),
                                  ('aaaaaaa1', False), ('Nikhil@2004', False)]:
            self.assertEqual(not easy_password(password, 'nikhil@b.edu'), allowed, password)
        r = self.post('/signup', {'email': 'a@example.com', 'password': 'qwerty123'})
        self.assertEqual((r.status_code, 'too easy' in r.json()['error']), (400, True), r.text)
        self.assertEqual(self.post('/reset-password', {'token_hash': 'h' * 40, 'password': 'qwerty123'}).status_code, 400)
        self.auth.auth.verify_otp.assert_not_called()
        self.assertEqual(self.post('/signup', {'email': 'a@example.com', 'password': 'river42'}).status_code, 422)

    def test_codes_cannot_be_guessed(self):
        self.auth.auth.verify_otp.side_effect = AuthApiError('private', 403, 'otp_expired')
        body = {'email': 'a@example.com', 'code': '123456'}
        for i in range(11):
            r = self.post('/confirm-email', body)
            self.assertEqual(r.status_code, 429 if i == 10 else 400)
            self.assertNotIn('private', r.text)
        self.assertEqual(self.auth.auth.verify_otp.call_count, 10)
        # The emailed link is not caught by the limit on codes.
        self.auth.auth.verify_otp.side_effect = None
        self.auth.auth.verify_otp.return_value = self.session
        self.assertEqual(self.post('/confirm-email', {'token_hash': 'h' * 40}).status_code, 200)

    def test_outages_are_not_reported_as_wrong_codes(self):
        for error, status in ((AuthApiError('private', 500, None), 503), (RuntimeError('private'), 503), (AuthApiError('private', 429, None), 429)):
            self.auth.auth.verify_otp.side_effect = error
            self.auth.auth.exchange_code_for_session.side_effect = error
            for path, body in (('/confirm-email', {'token_hash': 'h' * 40}), ('/auth/google', {'code': 'c' * 20, 'verifier': 'v' * 64})):
                r = self.post(path, body)
                self.assertEqual(r.status_code, status)
                self.assertNotIn('private', r.text)

    def test_asking_again_too_soon_never_looks_like_the_hourly_limit(self):
        error = AuthApiError(SOON, 429, 'over_email_send_rate_limit')
        self.auth.auth.sign_up.side_effect = error
        self.auth.auth.resend.side_effect = error
        self.auth.auth.reset_password_for_email.side_effect = error
        r = self.post('/signup', FORM)
        self.assertEqual((r.status_code, set(r.json())), (200, {'success', 'user_id'}))
        for path in ('/resend-confirmation', '/forgot-password'):
            self.assertEqual(self.post(path, {'email': 'a@example.com'}).status_code, 200)
        self.auth.auth.sign_up.side_effect = AuthApiError('email rate limit exceeded', 429, 'over_email_send_rate_limit')
        r = self.post('/signup', FORM)
        self.assertEqual((r.status_code, r.headers['retry-after']), (429, '3600'))

    def test_email_that_could_not_be_sent_is_never_called_sent(self):
        for error in (AuthApiError('private', 400, 'email_address_not_authorized'), AuthApiError('private', 500, 'unexpected_failure')):
            self.auth.auth.sign_up.side_effect = error
            self.auth.auth.resend.side_effect = error
            self.auth.auth.reset_password_for_email.side_effect = error
            for path, body in (('/signup', FORM), ('/resend-confirmation', {'email': 'a@example.com'}), ('/forgot-password', {'email': 'a@example.com'})):
                r = self.post(path, body)
                self.assertEqual(r.status_code, 503)
                self.assertIn('could not send the email', r.text)
                self.assertNotIn('private', r.text)
                self.assertNotIn('example.com', r.text)

    def test_account_specific_mail_errors_stay_private(self):
        self.auth.auth.resend.side_effect = AuthApiError('private', 400, 'user_not_found')
        self.assertEqual(self.post('/resend-confirmation', {'email': 'a@example.com'}).status_code, 200)

    def test_sign_in_errors_say_what_to_do(self):
        for code, text in (('invalid_credentials', 'Wrong email or password'), ('email_not_confirmed', 'Confirm your email')):
            self.auth.auth.sign_in_with_password.side_effect = AuthApiError('private', 400, code)
            r = self.post('/login', {'email': 'a@example.com', 'password': 'x'})
            self.assertEqual(r.status_code, 400)
            self.assertTrue(r.json()['error'].startswith(text))

    def test_google_link_is_offered_only_when_enabled(self):
        with patch.object(GoogleStatus, 'enabled', return_value=False):
            self.assertIsNone(self.client.get('/auth-options').json()['google_url'])
        with patch.object(GoogleStatus, 'enabled', return_value=True):
            url = urlsplit(self.client.get('/auth-options').json()['google_url'])
        self.assertEqual(url.path, '/auth/v1/authorize')
        query = parse_qs(url.query)
        self.assertEqual(query['provider'], ['google'])
        self.assertTrue(query['redirect_to'][0].endswith('/login'))

    def test_google_status_is_remembered_and_survives_an_outage(self):
        status = GoogleStatus('https://example.invalid', 'key')
        status.fetch = Mock(return_value=True)
        self.assertTrue(status.enabled() and status.enabled())
        self.assertEqual(status.fetch.call_count, 1)
        status.expires = 0
        status.fetch.side_effect = RuntimeError('private')
        self.assertTrue(status.enabled())

    def test_google_return_creates_a_profile_but_keeps_an_existing_one(self):
        self.auth.auth.exchange_code_for_session.return_value = self.session
        body = {'code': 'c' * 20, 'verifier': 'v' * 64}
        self.assertEqual(self.post('/auth/google', body).json()['access_token'], 'access')
        self.auth.auth.exchange_code_for_session.assert_called_with({'auth_code': 'c' * 20, 'code_verifier': 'v' * 64})
        row = next(p for p in self.db.rows['profiles'] if p['id'] == self.user)
        row['target_role'] = 'Developer'
        self.post('/auth/google', body)
        self.assertEqual([p['target_role'] for p in self.db.rows['profiles'] if p['id'] == self.user], ['Developer'])
        self.auth.auth.exchange_code_for_session.side_effect = AuthApiError('private', 400, 'bad_code_verifier')
        r = self.post('/auth/google', body)
        self.assertEqual(r.status_code, 400)
        self.assertNotIn('private', r.text)
