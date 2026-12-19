import os
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from fastapi import HTTPException
import test_milestone as fixture
from validation_pilot import Change, change_settings, aggregate


class PhaseFour(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def save(self, version, action='respond', **data):
        return self.client.put('/placement-research', headers=fixture.AUTH, json={
            'expected_version': version, 'action': action, **data})

    def test_research_conflicts_and_legacy_goal(self):
        vote = dict(plan='month149', company='tcs', source='guide')
        self.assertEqual(self.save(0, response=vote).json()['version'], 1)
        self.assertEqual(self.save(0, response=vote).json()['version'], 1)
        self.assertEqual(self.save(0, 'remove').status_code, 409)
        result = self.client.put('/preparation-settings', headers=fixture.AUTH, json={
            'expected_version': 1, 'target_role': 'Developer', 'pilot': True})
        self.assertEqual(result.json()['settings']['research'], vote)
        self.assertIsNone(self.save(2, 'remove').json()['response'])
        settings = self.client.get('/preparation-settings', headers=fixture.AUTH).json()['settings']
        self.assertTrue(settings['pilot_since'])
        self.assertEqual(settings['target_role'], 'Developer')

    def test_invalid_choices_and_permissions(self):
        self.assertEqual(self.client.get('/placement-research').status_code, 401)
        self.assertEqual(self.client.get('/admin/placement-research', headers=fixture.AUTH).status_code, 403)
        self.assertEqual(self.save(0, response=dict(plan='pay', company='tcs')).status_code, 422)
        self.assertEqual(self.save(0, user_id='other').status_code, 422)
        self.assertEqual(self.save(0).status_code, 422)

    @patch.dict(os.environ, PREPMATE_COLLEGE_NAME='Demo', PREPMATE_COLLEGE_CODE='invitation-123')
    def test_group_consent_is_independent(self):
        now = datetime.now(timezone.utc)
        with self.assertRaises(HTTPException):
            change_settings({}, Change(action='join', expected_version=0), now)
        join = Change(action='join', expected_version=0, code='invitation-123')
        data = change_settings({'pilot': True}, join, now)
        self.assertEqual(data['college'], 'Demo')
        self.assertNotIn('invitation-123', str(data))
        with patch.dict(os.environ, PREPMATE_COLLEGE_CODE=''):
            with self.assertRaises(HTTPException):
                change_settings({}, join, now)
            self.assertEqual(change_settings(data, Change(action='leave', expected_version=1), now), {'pilot': True})

    def test_demand_thresholds(self):
        yes = dict(plan='week49', company='infosys', source='guide')
        no = dict(plan='free', company='general', source='skip')
        self.assertEqual(aggregate([yes]*19)['recommendation'], 'Collect more responses')
        self.assertEqual(aggregate([yes]*9+[no]*11)['recommendation'], 'Prioritize general practice')
        result = aggregate([yes]*10+[no]*10)
        self.assertEqual(result['paid'], 10)
        self.assertIn('INFOSYS', result['recommendation'])
        self.assertEqual(aggregate([])['total'], 0)
