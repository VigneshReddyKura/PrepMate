import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch

import test_milestone as fixture
from project_interview import claims
from test_milestone import AUTH, main

VAGUE = 'We built a chat app with React. It improved performance a lot and is very scalable for the whole college.'
PROJECT = 'A chat app for my college hostel. I built the message storage and login.'


class Claims(unittest.TestCase):
    def kinds(self, text):
        return [c['kind'] for c in claims(text)]

    def test_flags_claims_without_support(self):
        self.assertEqual(self.kinds(VAGUE), ['result', 'scale', 'role', 'choice'])
        self.assertEqual(claims(VAGUE)[0]['words'], 'improved')
        self.assertIn(claims(VAGUE)[0]['quote'], VAGUE)

    def test_supported_or_honest_answers_are_left_alone(self):
        for text in ('I cut the page load from 4.2 s to 1.3 s with an index, because the query read 50,000 rows.',
                     'I improved search. It went from 900 ms to 200 ms in my test.',
                     'I did not measure it. I would time 100 requests before and after.',
                     'The login is secure as far as I tested: a wrong token and an expired token were both refused.', ''):
            self.assertEqual(self.kinds(text), [], text)

    def test_people_and_features_are_not_technology_choices(self):
        for text in ('I built it with my friend over two weeks.', 'I built a portal with login and reports.'):
            self.assertNotIn('choice', self.kinds(text), text)
        self.assertEqual(claims('I built the site with Django.')[0]['words'], 'built the site with Django')

    def test_our_team_with_own_part_named_is_fine(self):
        self.assertNotIn('role', self.kinds('Our team of four made the app. I wrote the payment page and its error messages myself.'))


class ProjectInterview(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def message(self, opened):
        for row in main.supabase.rows['interview_sessions']:
            row.setdefault('version', 0)
            row.setdefault('completed', False)
        return self.client.post('/interview-message', headers=AUTH, json=dict(session_id=opened['session_id'], answer=VAGUE))

    def model(self, *replies):
        return patch.object(main, 'generate_with_retry', side_effect=[SimpleNamespace(text=json.dumps(r)) for r in replies])

    def start(self, **extra):
        return self.client.post('/start-interview', headers=AUTH, json=dict(target_role='Developer', interview_type='project', quick=True, **extra))

    def test_presses_on_the_students_own_words_then_compares_the_retry(self):
        review = {**fixture.assessment_data(answer='improved performance a lot')['reviews'][0], 'question_number': 1}
        report = {**fixture.assessment_data(), 'reviews': [review]}
        again = {**review, 'evidence_quote': '900 ms'}
        better = 'I timed 100 requests: 900 ms before and 200 ms after, because I added an index.'
        with self.model({'message': 'What did you build?'}, {'message': 'You said “improved performance”. How did you measure it?', 'should_end': False}, report, again) as model:
            opened = self.start(project=PROJECT).json()
            self.assertEqual(opened['transcript'][0]['context']['project'], PROJECT)
            self.assertIn(PROJECT, model.call_args[0][0])
            self.assertEqual(self.message(opened).status_code, 200)
            prompt = model.call_args[0][0]
            self.assertIn('How did you measure it', prompt)
            self.assertIn('Never invent facts', prompt)
            feedback = self.client.post('/end-interview', headers=AUTH, json=dict(session_id=opened['session_id'])).json()['feedback']
            self.assertEqual([c['kind'] for c in feedback['reviews'][0]['claims']], ['result', 'scale', 'role', 'choice'])
            retry = self.client.post(f"/interviews/{opened['session_id']}/questions/1/retries", headers=AUTH,
                                     json=dict(request_id='11111111-1111-4111-8111-111111111111', answer=better))
        self.assertEqual(retry.status_code, 200, retry.text)
        result = retry.json()['interview']['feedback']['reviews'][0]['retries'][0]['assessment']
        self.assertEqual(result['claims'], [])
        self.assertEqual(len(result['comparison']['previous_claims']), 4)

    def test_needs_a_description_but_not_a_resume(self):
        self.assertEqual(self.start().status_code, 422)
        self.assertEqual(self.start(project='My app').status_code, 422)
        main.supabase.rows['resumes'] = []
        with self.model({'message': 'Tell me about it.'}):
            self.assertTrue(self.start(project=PROJECT).json()['success'])

    def test_lists_projects_from_the_selected_resume_only(self):
        found = self.client.get('/interview-projects', headers=AUTH).json()
        self.assertTrue(found['success'])
        self.assertTrue(all(p.keys() == {'title', 'description'} for p in found['projects']))
        main.supabase.rows['resumes'] = []
        self.assertEqual(self.client.get('/interview-projects', headers=AUTH).json()['projects'], [])
        self.assertEqual(self.client.get('/interview-projects').status_code, 401)

    def test_other_interviews_are_unchanged(self):
        with self.model({'message': 'Explain indexes.'}, {'message': 'Why?', 'should_end': False}) as model:
            opened = self.client.post('/start-interview', headers=AUTH, json=dict(target_role='Developer', interview_type='technical', quick=True)).json()
            self.assertNotIn('project', opened['transcript'][0]['context'])
            self.assertEqual(self.message(opened).status_code, 200)
            self.assertNotIn('unsupported claims', model.call_args[0][0])
