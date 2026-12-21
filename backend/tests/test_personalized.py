import unittest
from unittest.mock import Mock
from uuid import uuid4

import test_milestone as fixture
from test_milestone import AUTH
from test_adaptive_learning import NOW, attempt
from adaptive_learning import plan, BANK
from preparation_journey import practice_snapshot
from monitor_release import probe


class PersonalizationTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def test_experience_and_diagnostic_do_not_override_reviews(self):
        settings = dict(experience='advanced', target_role='Python backend developer',
                        daily_minutes=30, core_history=[attempt(NOW, correct=False)])
        result = plan(settings, NOW)
        self.assertEqual(result['recommended'][0], 'sql-1')
        self.assertEqual(len(result['recommended']), 8)
        self.assertTrue(any(BANK[k]['difficulty']=='Intermediate' for k in result['recommended']))
        self.assertNotIn('sql-1', result['diagnostic'])
        self.assertEqual(len({BANK[k]['topic'] for k in result['diagnostic']}), 5)
        self.assertTrue(all(BANK[k]['difficulty']=='Foundation' for k in result['diagnostic']))

    def test_settings_legacy_update_and_dashboard(self):
        payload = dict(expected_version=0, target_role='Backend developer', daily_minutes=60)
        def save(**extra):
            return self.client.put('/preparation-settings',headers=AUTH,json={**payload, **extra})
        self.assertEqual(save(experience='invalid').status_code,422)
        self.assertEqual(save(objective='invalid').status_code,422)
        self.assertTrue(save(experience='intermediate',objective='internship').json()['success'])
        saved=save(expected_version=1,daily_minutes=5).json()['settings']
        self.assertEqual(saved['experience'],'intermediate')
        self.assertEqual(saved['objective'],'internship')
        answer=dict(id=str(uuid4()),version=1,questions=['sql-1'],choices=[BANK['sql-1']['answer']])
        self.assertTrue(self.client.post('/core/attempts',headers=AUTH,json=answer).json()['success'])
        summary=self.client.get('/dashboard-summary',headers=AUTH).json()['practice']
        learning=self.client.get('/core',headers=AUTH).json()['learning']
        self.assertEqual(summary['learning']['recommended'],learning['recommended'])
        self.assertEqual(len(summary['learning']['recommended']),3)
        self.assertEqual(summary['skills'][0]['accuracy'],100)
        self.assertEqual(summary['history'][0]['count'],1)
        self.assertNotIn('choices',str(summary))
        self.assertNotIn('solution',str(summary))
        other=self.client.get('/dashboard-summary',headers={'Authorization':'Bearer bob'}).json()
        self.assertEqual(other['practice']['history'],[])

    def test_pilot_projection(self):
        active=dict(track='general',deadline=NOW.isoformat(),choices=[1])
        member=dict(joined=NOW.isoformat(),weeks=[dict(quizzes=1)],code='private')
        settings=dict(mock_active=active,core_pilot=member,lab_completions={'sql':NOW.isoformat()})
        data=practice_snapshot(settings,plan(settings,NOW),NOW)
        self.assertEqual(data['mission']['week'],1)
        self.assertEqual(data['labs'],settings['lab_completions'])
        self.assertNotIn('choices',data['active'])
        self.assertNotIn('code',data['mission'])

    def test_throttle_without_retry_hint(self):
        fetch=Mock(return_value=(429,{'X-Render-Routing':'hibernate-rate-limited'},b''))
        sleep=Mock()
        self.assertFalse(probe('API liveness',fetch,sleep)[1])
        fetch.assert_called_once()
        sleep.assert_not_called()
