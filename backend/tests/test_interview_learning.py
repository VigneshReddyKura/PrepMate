"""Offline contracts for grounded answer reviews and durable practice/retry state."""
import copy
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import test_milestone as fixture
import main
from interview_learning import InterviewAssessment, AnswerReview, assess_interview, actual_quote


class InterviewLearningTests(unittest.TestCase):
    seed_interview = fixture.MilestoneTests.seed_interview

    def setUp(self):
        fixture.MilestoneTests.setUp(self)
        self.seed_interview()

    def model(self, data):
        return patch.object(main, 'generate_with_retry', return_value=SimpleNamespace(text=json.dumps(data)))

    def detailed(self):
        with self.model(fixture.assessment_data()):
            result = self.client.post('/end-interview', headers=fixture.AUTH, json={'session_id': fixture.SESSION})
        self.assertEqual(result.status_code, 200)
        return result.json()['feedback']

    def path(self, ending):
        return f'/interviews/{fixture.SESSION}/questions/1/{ending}'

    def retry_data(self, quote='Improved answer', points=30):
        data = fixture.assessment_data(answer=quote)['reviews'][0]
        data['rubric']['relevance'] = points
        return data

    def test_exact_evidence_is_restored_but_invented_quotes_fail(self):
        self.assertEqual(actual_quote('I use SQL, with indexes.', 'sql with indexes'), 'SQL, with indexes')
        with self.assertRaises(ValueError):
            actual_quote('I use SQL.', 'I measured a 90% speedup')

    def test_every_question_must_be_covered_in_order(self):
        self.seed_interview(answers=2)
        for reviews in [fixture.assessment_data()['reviews'], fixture.assessment_data(2)['reviews'][::-1]]:
            with self.model({**fixture.assessment_data(2), 'reviews': reviews}):
                result = self.client.post('/end-interview', headers=fixture.AUTH, json={'session_id': fixture.SESSION})
            self.assertEqual(result.status_code, 502)
            self.assertIsNone(self.db.rows['interview_sessions'][0]['feedback'])

    def test_fabricated_evidence_is_not_saved(self):
        with self.model(fixture.assessment_data(answer='Invented performance result')):
            result = self.client.post('/end-interview', headers=fixture.AUTH, json={'session_id': fixture.SESSION})
        self.assertEqual(result.status_code, 502)
        self.assertIsNone(self.db.rows['interview_sessions'][0]['feedback'])

    def test_backend_computes_integer_mean_and_original_scores(self):
        self.seed_interview(answers=2)
        data = fixture.assessment_data(2)
        data['reviews'][1]['rubric'].update(relevance=40, reasoning=25, examples=8, structure=8)  # 81
        with self.model(data):
            result = self.client.post('/end-interview', headers=fixture.AUTH, json={'session_id': fixture.SESSION}).json()['feedback']
        self.assertEqual([r['score'] for r in result['reviews']], [64, 81])
        self.assertEqual(result['score'], 73)
        self.assertIs(type(result['score']), int)
        self.assertFalse(result['reviews'][0]['practice_task']['selected'])

    def test_all_learning_routes_require_auth_and_owner(self):
        paths = [('post', f'/interviews/{fixture.SESSION}/answer-reviews', {}),
                 ('patch', self.path('practice'), {'selected': True}),
                 ('post', self.path('retries'), {'request_id': str(uuid4()), 'answer': 'Answer'})]
        self.assertEqual(self.client.get('/interview-practice').status_code, 401)
        self.seed_interview(user_id=fixture.OTHER)
        with patch.object(main, 'generate_with_retry') as model:
            for verb, path, body in paths:
                self.assertEqual(getattr(self.client, verb)(path, json=body).status_code, 401)
                self.assertEqual(getattr(self.client, verb)(path, headers=fixture.AUTH, json=body).status_code, 404)
            self.assertEqual(self.client.get('/interview-practice', headers=fixture.AUTH).json()['tasks'], [])
            model.assert_not_called()

    def test_legacy_upgrade_preserves_original_report_and_is_reused(self):
        old = {'score': 80, 'overall_feedback': 'Old report', 'strengths': [], 'areas_to_improve': []}
        self.seed_interview(feedback=old, completed=True)
        path = f'/interviews/{fixture.SESSION}/answer-reviews'
        with self.model(fixture.assessment_data()) as model:
            one = self.client.post(path, headers=fixture.AUTH).json()['interview']
            two = self.client.post(path, headers=fixture.AUTH).json()['interview']
        self.assertEqual(one['feedback']['original_report'], old)
        self.assertEqual(one, two)
        self.assertEqual(model.call_count, 1)
        self.assertEqual(one['score'], 64)

    def test_task_selection_completion_removal_and_score_are_independent(self):
        self.detailed()
        path = self.path('practice')
        self.assertEqual(self.client.patch(path, headers=fixture.AUTH, json={'completed': True}).status_code, 409)
        for body in [{'selected': True}, {'completed': True}]:
            self.assertEqual(self.client.patch(path, headers=fixture.AUTH, json=body).status_code, 200)
        tasks = self.client.get('/interview-practice', headers=fixture.AUTH).json()['tasks']
        self.assertEqual(len(tasks), 1)
        self.assertTrue(tasks[0]['completed'])
        self.assertEqual(tasks[0]['original_score'], 64)
        self.assertEqual(self.db.rows['interview_sessions'][0]['score'], 64)
        self.client.patch(path, headers=fixture.AUTH, json={'selected': False})
        self.assertEqual(self.client.get('/interview-practice', headers=fixture.AUTH).json()['tasks'], [])
        self.client.patch(path, headers=fixture.AUTH, json={'selected': True})
        self.assertFalse(self.client.get('/interview-practice', headers=fixture.AUTH).json()['tasks'][0]['completed'])

    def test_task_changes_reject_forged_fields_null_and_string_bool(self):
        self.detailed()
        for body in [{'selected': 'true'}, {'selected': None}, {}, {'score': 100}]:
            self.assertEqual(self.client.patch(self.path('practice'), headers=fixture.AUTH, json=body).status_code, 422)

    def test_retry_failure_is_durable_and_reuses_same_request_without_duplicate(self):
        self.detailed()
        body = {'request_id': str(uuid4()), 'answer': 'Improved answer'}
        with patch.object(main, 'generate_with_retry', side_effect=TimeoutError()):
            result = self.client.post(self.path('retries'), headers=fixture.AUTH, json=body)
        self.assertEqual(result.status_code, 502)
        saved = self.client.get(f'/interviews/{fixture.SESSION}', headers=fixture.AUTH).json()['interview']
        self.assertEqual(saved['feedback']['reviews'][0]['retries'][0]['answer'], body['answer'])
        self.assertEqual(saved['feedback']['reviews'][0]['retries'][0]['status'], 'pending')
        with self.model(self.retry_data()) as model:
            first = self.client.post(self.path('retries'), headers=fixture.AUTH, json=body).json()['interview']
            second = self.client.post(self.path('retries'), headers=fixture.AUTH, json=body).json()['interview']
        self.assertEqual(first, second)
        self.assertEqual(model.call_count, 1)
        attempt = first['feedback']['reviews'][0]['retries'][0]
        self.assertEqual(attempt['assessment']['score'], 69)
        self.assertEqual(attempt['assessment']['comparison']['score_delta'], 5)
        self.assertEqual(attempt['assessment']['comparison']['previous_answer'], 'My answer')
        self.assertEqual(first['score'], 64)

    def test_next_retry_compares_with_last_successful_attempt(self):
        self.detailed()
        for answer, points in [('Improved answer', 30), ('Further answer', 35)]:
            with self.model(self.retry_data(answer, points)):
                response = self.client.post(self.path('retries'), headers=fixture.AUTH, json={'request_id': str(uuid4()), 'answer': answer})
            self.assertEqual(response.status_code, 200)
        latest = response.json()['interview']['feedback']['reviews'][0]['retries'][-1]['assessment']
        self.assertEqual(latest['comparison']['previous_score'], 69)
        self.assertEqual(latest['comparison']['previous_answer'], 'Improved answer')
        self.assertEqual(latest['comparison']['score_delta'], 5)

    def test_pending_retry_rejects_different_payload_or_request(self):
        self.detailed()
        body = {'request_id': str(uuid4()), 'answer': 'Improved answer'}
        with patch.object(main, 'generate_with_retry', side_effect=TimeoutError()):
            self.client.post(self.path('retries'), headers=fixture.AUTH, json=body)
        with patch.object(main, 'generate_with_retry') as model:
            for next_body in [{**body, 'answer': 'Replacement'}, {**body, 'request_id': str(uuid4())}]:
                self.assertEqual(self.client.post(self.path('retries'), headers=fixture.AUTH, json=next_body).status_code, 409)
            model.assert_not_called()

    def test_retry_conflict_does_not_lose_saved_answer(self):
        self.detailed()
        def conflict(*args, **kwargs):
            self.db.conflict = True
            return SimpleNamespace(text=json.dumps(self.retry_data()))
        with patch.object(main, 'generate_with_retry', side_effect=conflict):
            result = self.client.post(self.path('retries'), headers=fixture.AUTH, json={'request_id': str(uuid4()), 'answer': 'Improved answer'})
        self.assertEqual(result.status_code, 409)
        attempt = self.db.rows['interview_sessions'][0]['feedback']['reviews'][0]['retries'][0]
        self.assertEqual(attempt['answer'], 'Improved answer')
        self.assertEqual(attempt['status'], 'pending')

    def test_tasks_from_older_pages_remain_available(self):
        self.detailed()
        template = copy.deepcopy(self.db.rows['interview_sessions'][0])
        template['feedback']['reviews'][0]['practice_task']['selected'] = True
        self.db.rows['interview_sessions'] = [{**copy.deepcopy(template), 'id': str(uuid4())} for _ in range(205)]
        self.assertEqual(len(self.client.get('/interview-practice', headers=fixture.AUTH).json()['tasks']), 205)

    def test_different_rubric_cannot_be_compared(self):
        self.detailed()
        self.db.rows['interview_sessions'][0]['feedback']['reviews'][0]['rubric_version'] = 'future-v2'
        with patch.object(main, 'generate_with_retry') as model:
            result = self.client.post(self.path('retries'), headers=fixture.AUTH,
                json={'request_id': str(uuid4()), 'answer': 'Improved answer'})
        self.assertEqual(result.status_code, 409)
        model.assert_not_called()

    def test_rubric_rejects_out_of_range_and_non_integer_points(self):
        for value in [41, -1, 12.5, '30', True]:
            data = fixture.assessment_data()
            data['reviews'][0]['rubric']['relevance'] = value
            with self.assertRaises(ValueError):
                InterviewAssessment.model_validate(data)


if __name__ == '__main__':
    unittest.main()
