"""Goal persistence, ownership, dashboard priorities and data minimisation."""
import unittest
from unittest.mock import patch
import test_milestone as fixture
import main


class JourneyTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def summary(self):
        result = self.client.get('/dashboard-summary', headers=fixture.AUTH)
        self.assertEqual(result.status_code, 200, result.text)
        return result.json()

    def settings(self, **extra):
        body = {'expected_version': 0, 'target_role': 'Backend Developer', 'stage': 'starting', 'resume_status': 'have', 'status': 'complete', **extra}
        return self.client.put('/preparation-settings', headers=fixture.AUTH, json=body)

    def seed_resume(self):
        self.db.rows['resumes'] = [{'id': fixture.PLAN, 'user_id': fixture.USER, 'uploaded_at': '2026-10-24', 'parsed_data': {'name': 'Candidate'}}]

    def test_setup_requires_auth_and_is_isolated(self):
        self.assertEqual(self.client.get('/preparation-settings').status_code, 401)
        self.assertEqual(self.settings().status_code, 200)
        self.assertEqual(self.client.get('/preparation-settings', headers={'Authorization': 'Bearer bob'}).json()['settings']['status'], 'new')
        self.assertEqual(self.summary()['target_role'], 'Backend Developer')

    def test_retry_is_idempotent_and_stale_edits_rejected(self):
        for _ in range(2): self.assertEqual(self.settings().json()['settings']['version'], 1)
        self.assertEqual(self.settings(target_role='Data Analyst').status_code, 409)
        self.assertEqual(self.settings(expected_version=1, target_role='Data Analyst').json()['settings']['version'], 2)
        self.db.conflict = True
        self.assertEqual(self.settings(expected_version=2, target_role='New role').status_code, 409)

    def test_blank_role_requires_exploring_or_skip(self):
        self.assertEqual(self.settings(target_role='  ').status_code, 422)
        self.assertEqual(self.settings(target_role='', stage='exploring').status_code, 200)
        self.assertEqual(self.summary()['next_action']['to'], '/explore-roles')
        result = self.settings(expected_version=1, target_role='', status='skipped')
        self.assertEqual(result.json()['settings']['status'], 'skipped')
        self.assertEqual(self.summary()['settings']['status'], 'skipped')

    def test_resume_build_or_later_preferences_choose_working_first_actions(self):
        self.settings(resume_status='build')
        self.assertEqual(self.summary()['next_action']['to'], '/resume/build')
        self.settings(expected_version=1, resume_status='later')
        self.assertEqual(self.summary()['next_action']['to'], '/communication')

    def test_existing_unfinished_interview_takes_priority_even_if_older_than_history(self):
        fixture.MilestoneTests.seed_interview(self)
        self.db.rows['interview_sessions'] += [{'id': str(i), 'user_id': fixture.USER, 'created_at': '2026-10-24', 'completed': True, 'feedback': {'score': 60}} for i in range(12)]
        self.settings(stage='applying')
        result = self.summary()
        self.assertEqual(result['next_action']['to'], f'/interview?session={fixture.SESSION}')
        self.assertTrue(any(w['kind'] == 'interview' for w in result['continue_work']))

    def test_feedback_links_to_a_specific_question_and_does_not_expose_transcript(self):
        self.seed_resume()
        fixture.MilestoneTests.seed_interview(self, completed=True, feedback={'score': 50, 'reviews': [
            {'question_number': 2, 'score': 45, 'gaps': ['Explain the tradeoff'], 'practice_task': {'completed': False}, 'retries': []}]})
        with patch.object(main, 'generate_with_retry') as generate:
            data = self.summary()
        generate.assert_not_called()
        self.assertTrue(data['next_action']['to'].endswith('#question-2'))
        self.assertEqual(data['next_action']['description'], 'Explain the tradeoff')
        self.assertNotIn('transcript', data['interviews'][0]); self.assertNotIn('feedback', data['interviews'][0])
        self.assertTrue(data['interviews'][0]['has_feedback'])
        self.db.rows['interview_sessions'][0]['feedback']['reviews'][0]['retries'] = [{'status': 'completed'}]
        self.assertNotIn('#question', self.summary()['next_action']['to'])

    def test_weak_answer_needs_a_low_score_but_not_a_resume(self):
        reviews = [{'question_number': 1, 'score': 85, 'gaps': [], 'practice_task': {}, 'retries': []},
                   {'question_number': 2, 'score': 69, 'gaps': ['Add a result'], 'practice_task': {}, 'retries': []}]
        fixture.MilestoneTests.seed_interview(self, completed=True, feedback={'score': 77, 'reviews': reviews})
        self.assertTrue(self.summary()['weak_answer']['to'].endswith(fixture.SESSION + '#question-2'))
        saved = self.db.rows['interview_sessions'][0]['feedback']['reviews']
        saved[1]['retries'] = [{'status': 'completed'}]
        self.assertIsNone(self.summary()['weak_answer'])

    def test_drafts_are_linked_without_returning_private_draft_content(self):
        self.db.rows['resume_builders'] = [{'id': fixture.PLAN, 'user_id': fixture.USER, 'updated_at': '2026-10-24', 'document': {'content': {'title': 'My draft', 'notes': 'Private text'}}}]
        result = self.summary()
        self.assertIn(fixture.PLAN, result['next_action']['to'])
        self.assertNotIn('Private text', str(result))
        self.db.rows['resume_builders'][0]['user_id'] = fixture.OTHER
        self.assertEqual(self.summary()['continue_work'], [])

    def test_stage_specific_links_prefill_goal_and_new_goal_preserves_older_plan(self):
        self.seed_resume(); fixture.MilestoneTests.seed_plan(self)
        self.settings(target_role='Data Analyst')
        result = self.summary()
        self.assertEqual(result['next_action']['to'], '/roadmap?role=Data+Analyst')
        self.assertEqual(result['roadmap']['roadmap_data']['target_role'], 'Backend Developer')
        self.settings(expected_version=1, stage='practising')
        self.assertEqual(self.summary()['next_action']['to'], '/interview?role=Backend+Developer')
        self.settings(expected_version=2, stage='applying')
        self.assertEqual(self.summary()['next_action']['to'], '/jd-match')

    def test_pending_report_is_recoverable_and_partial_old_feedback_does_not_break_summary(self):
        fixture.MilestoneTests.seed_interview(self, completed=True)
        result = self.summary()
        self.assertEqual(result['next_action']['title'], 'Finish your interview report')
        self.db.rows['interview_sessions'][0]['feedback'] = {'overall_feedback': 'Old report'}
        self.assertEqual(self.summary()['interviews'][0]['score'], None)

    def test_ongoing_session_precedes_a_pending_report(self):
        fixture.MilestoneTests.seed_interview(self)
        self.db.rows['interview_sessions'].append({'id': fixture.PLAN, 'user_id': fixture.USER,
            'created_at': '2026-10-24', 'completed': True, 'feedback': None})
        data = self.summary()
        self.assertEqual(data['next_action']['to'], f'/interview?session={fixture.SESSION}')
        self.assertEqual(data['continue_work'][0]['kind'], 'interview')
