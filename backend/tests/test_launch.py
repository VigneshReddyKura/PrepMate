from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import patch

import httpx
import test_milestone as fixture
from test_milestone import main, AUTH


class LaunchTests(TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def test_quick_is_optional_full_and_jobs_keep_requirements(self):
        body = {'target_role': 'Developer', 'interview_type': 'technical'}
        with patch.object(main, 'generate_with_retry', return_value=SimpleNamespace(
                text='{"message":"How would you test your code?"}')) as model:
            for extra in ({}, {'quick': True, 'job_id': fixture.PLAN, 'excerpt_id': '1'}):
                self.assertFalse(self.client.post('/start-interview', headers=AUTH,
                                                  json={**body, **extra}).json()['success'])
            model.assert_not_called()
            response = self.client.post('/start-interview', headers=AUTH, json={**body, 'quick': True})
            self.assertTrue(response.headers['X-Request-ID'])
            self.assertEqual(response.json()['transcript'][0]['context']['question_limit'], 3)
            self.assertIn('No resume was provided', model.call_args.args[0])
            self.assertNotIn('resume_id', self.db.rows['interview_sessions'][0])
            self.assertEqual(self.client.post('/start-interview', headers=AUTH, json={
                **body, 'quick': True, 'target_role': '   '}).status_code, 422)

    def test_storage_readiness_is_bounded_and_redacted(self):
        with patch.object(main, '_probe_until', 0), patch.object(main, '_storage_ready', False), \
                patch.object(self.db, 'table', side_effect=RuntimeError('private')) as read:
            for _ in range(2):
                response = self.client.get('/ready')
                self.assertEqual(response.status_code, 503)
                self.assertEqual(response.json(), {'ready': False})
            read.assert_called_once()
            self.assertEqual(self.client.get('/health').status_code, 200)

    def test_transient_auth_errors_do_not_invalidate_sessions(self):
        self.auth.auth.get_user.side_effect = httpx.ConnectError('unavailable')
        r = self.client.get('/preparation-resume', headers=AUTH)
        self.assertEqual(r.status_code, 503)
        self.assertIn('X-Request-ID', r.headers)

    def test_resend_is_limited_and_private(self):
        with patch.object(main.pilot, 'security_slot') as gate:
            self.auth.auth.resend.side_effect = [None, RuntimeError('private')]
            for value in ('alice@example.org', 'bob@example.org'):
                result = self.client.post('/resend-confirmation', json={'email': value})
                self.assertEqual(result.status_code, 200)
                self.assertNotIn(value, result.text)
                self.assertNotIn('private', result.text)
                gate.assert_any_call('confirmation-email', value, 3, 3600)
            self.assertEqual(self.auth.auth.resend.call_count, 2)
            self.assertEqual(self.client.post('/resend-confirmation', json={'email':'bad'}).status_code, 422)

    def test_export_and_confirmed_removal_are_scoped(self):
        self.db.rows['resumes'] = [{'id': i, 'user_id': uid} for i, uid in enumerate([fixture.USER, fixture.OTHER])]
        admin = self.db.auth.admin
        with patch.object(main.pilot, 'security_slot'), patch.object(admin, 'delete_user') as delete, \
                patch.object(admin, 'get_user_by_id') as get:
            result = self.client.get('/account/export', headers=AUTH)
            self.assertEqual(result.headers['cache-control'], 'no-store')
            self.assertEqual(result.json()['work']['resumes'], self.db.rows['resumes'][:1])
            body = {'password':'synthetic', 'confirmation':'DELETE'}
            self.assertEqual(self.client.post('/account/delete', json=body).status_code, 401)
            self.assertEqual(self.client.post('/account/delete', headers=AUTH,
                             json={**body, 'user_id':fixture.OTHER}).status_code, 422)
            self.assertEqual(self.client.post('/account/delete', headers=AUTH,
                             json={**body, 'confirmation':'no'}).status_code, 422)
            get.return_value.user = SimpleNamespace(id=fixture.USER, email='test@example.org')
            check = self.auth.auth.sign_in_with_password
            check.return_value.user.id = fixture.OTHER
            self.assertEqual(self.client.post('/account/delete', headers=AUTH, json=body).status_code, 403)
            with patch('account_settings.is_admin', return_value=True):
                self.assertEqual(self.client.post('/account/delete', headers=AUTH, json=body).status_code, 403)
            delete.assert_not_called()
            check.return_value.user.id = fixture.USER
            self.assertEqual(self.client.post('/account/delete', headers=AUTH, json=body).status_code, 200)
            delete.assert_called_once_with(fixture.USER)

    def test_read_retries_but_writes_are_never_replayed(self):
        calls = []
        def handle(request):
            calls.append(request.method)
            return httpx.Response(200 if len(calls) == 2 else 503)
        with main.StorageClient(transport=httpx.MockTransport(handle)) as client:
            self.assertEqual(client.get('https://test.invalid').status_code, 200)
            self.assertEqual(client.post('https://test.invalid').status_code, 503)
            self.assertEqual(client.get('https://test.invalid').status_code, 503)
        self.assertEqual(calls, ['GET', 'GET', 'POST', 'GET', 'GET'])
