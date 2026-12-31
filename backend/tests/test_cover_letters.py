"""Offline cover letter ownership, provenance, recovery and immutable version contracts."""
import copy
import json
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

import test_milestone as fixture
import main
from cover_letter_routes import review_checks, provider_schema, Mapping

LETTER = '55555555-5555-4555-8555-555555555555'


def mapping_data():
    return {'requirements': [{'requirement_quote': 'Python REST APIs', 'explanation': 'Python and a relevant API project are present.', 'evidence_ids': ['f1', 'f2']},
                             {'requirement_quote': 'production monitoring', 'explanation': 'No monitoring evidence is present.', 'evidence_ids': []}]}


def paragraph_data(text=None):
    return {'text': text or 'I would like to join Example Company as a Backend Developer. I use your tools for small team collaboration, and my Task API project gave me experience building Python REST APIs with owner checks.',
            'purpose': 'Connect the role and personal motivation to a real project.', 'evidence_ids': ['f2'], 'requirement_ids': ['r1'], 'uses_personalization': True}


def draft_data():
    return {'paragraphs': [paragraph_data(), {'text': 'I welcome the opportunity to discuss my work and learn how I could contribute to your team.',
        'purpose': 'Close with an invitation to discuss fit.', 'evidence_ids': [], 'requirement_ids': [], 'uses_personalization': False}]}


class CoverLetterTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)
        self.db.rows['resumes'] = [{'id': fixture.PLAN, 'user_id': fixture.USER, 'uploaded_at': '2026-10-23T06:00:00Z',
            'parsed_data': {'name': 'Synthetic Candidate', 'skills': ['Python'], 'projects': [
                {'title': 'Task API', 'description': 'Built Python REST APIs with owner checks.'}]}}]
        self.application = {'letter_id': LETTER, 'resume_id': fixture.PLAN, 'target_role': 'Backend Developer', 'company_name': 'Example Company',
            'job_description': 'We need Python REST APIs and production monitoring.', 'company_interest': 'I use your tools for small team collaboration.'}

    def create(self):
        result = self.client.post('/cover-letters', headers=fixture.AUTH, json=self.application)
        self.assertEqual(result.status_code, 200)
        return result.json()['letter']

    def saved(self):
        return self.client.get('/cover-letters/' + LETTER, headers=fixture.AUTH).json()['letter']

    def mutation(self, **extra):
        return {'request_id': str(uuid4()), 'expected_version': self.saved()['version'], **extra}

    def model(self, data):
        return patch.object(main, 'generate_with_retry', return_value=SimpleNamespace(text=json.dumps(data)))

    def ai(self, kind, data, **extra):
        body = self.mutation(kind=kind, **extra)
        with self.model(data):
            result = self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=body)
        self.assertEqual(result.status_code, 200, result.text)
        return result.json()['letter'], body

    def setup_draft(self):
        self.create()
        self.ai('mapping', mapping_data())
        response = self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH,
            json=self.mutation(selected_ids=['f1', 'f2']))
        self.assertEqual(response.status_code, 200)
        return self.ai('generate', draft_data())[0]

    def test_create_is_private_idempotent_and_uses_chosen_resume_snapshot(self):
        first = self.create()
        second = self.client.post('/cover-letters', headers=fixture.AUTH, json=self.application).json()['letter']
        self.assertEqual(first, second)
        self.assertEqual(len(self.db.rows['cover_letters']), 1)
        self.db.rows['resumes'][0]['parsed_data']['projects'][0]['description'] = 'Changed later'
        self.assertIn('owner checks', self.saved()['document']['facts'][1]['text'])
        self.assertEqual(self.saved()['document']['inputs']['company_interest'], self.application['company_interest'])

    def test_resume_ownership_and_creation_payload_are_checked(self):
        self.db.rows['resumes'][0]['user_id'] = fixture.OTHER
        self.assertEqual(self.client.post('/cover-letters', headers=fixture.AUTH, json=self.application).status_code, 404)
        self.db.rows['resumes'][0]['user_id'] = fixture.USER
        self.create()
        self.assertEqual(self.client.post('/cover-letters', headers=fixture.AUTH,
            json={**self.application, 'company_name': 'Changed company'}).status_code, 409)

    def test_all_routes_require_authentication_and_owner(self):
        self.create()
        path = '/cover-letters/' + LETTER
        endpoints = [('get', path, None), ('patch', path, self.mutation(selected_ids=['f1'])),
                     ('post', path + '/ai', self.mutation(kind='mapping')),
                     ('post', path + '/cancel-ai', self.mutation()),
                     ('post', path + '/apply', self.mutation(proposal_id=str(uuid4()))),
                     ('post', path + '/restore', self.mutation(version_id=str(uuid4())))]
        for verb, url, body in endpoints:
            kwargs = {'json': body} if body is not None else {}
            self.assertEqual(getattr(self.client, verb)(url, **kwargs).status_code, 401)
            self.assertEqual(getattr(self.client, verb)(url, headers={'Authorization': 'Bearer other'}, **kwargs).status_code, 404)
        self.assertEqual(self.client.get('/cover-letters').status_code, 401)
        self.assertEqual(self.client.get('/cover-letters', headers={'Authorization': 'Bearer other'}).json()['letters'], [])

    def test_mapping_uses_actual_job_quotes_and_exposes_missing_evidence(self):
        self.create()
        row, _ = self.ai('mapping', mapping_data())
        self.assertEqual(row['document']['mapping'][1]['evidence_ids'], [])
        checks = self.client.get('/cover-letters/' + LETTER, headers=fixture.AUTH).json()['checks']
        self.assertEqual(checks['unsupported_requirements'], ['r2'])
        for bad in [{'requirement_quote': 'Invented requirement', 'explanation': 'Wrong', 'evidence_ids': []},
                    {'requirement_quote': 'Python REST APIs', 'explanation': 'Wrong', 'evidence_ids': ['invented']}]:
            self.db.rows['cover_letters'][0]['document']['mapping_ready'] = False
            self.db.rows['cover_letters'][0]['document']['pending'] = None
            with self.model({'requirements': [bad]}):
                result = self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=self.mutation(kind='mapping'))
            self.assertEqual(result.status_code, 502)

    def test_missing_job_description_allows_truthful_resume_only_draft(self):
        self.application['job_description'] = ''
        self.create()
        self.assertTrue(self.saved()['document']['mapping_ready'])
        self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=self.mutation(selected_ids=['f2']))
        data = draft_data()
        data['paragraphs'][0]['requirement_ids'] = []
        self.ai('generate', data)

    def test_failed_ai_action_is_saved_and_can_retry_without_duplicate(self):
        self.create()
        body = self.mutation(kind='mapping')
        with patch.object(main, 'generate_with_retry', side_effect=TimeoutError()):
            result = self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=body)
        self.assertEqual(result.status_code, 502)
        self.assertEqual(self.saved()['document']['pending']['id'], body['request_id'])
        with self.model(mapping_data()) as model:
            first = self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=body).json()
            second = self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=body).json()
        self.assertEqual(first, second)
        self.assertEqual(model.call_count, 1)

    def test_pending_action_blocks_other_work_and_cancel_preserves_content(self):
        self.create()
        body = self.mutation(kind='mapping')
        with patch.object(main, 'generate_with_retry', side_effect=TimeoutError()):
            self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=body)
        self.assertEqual(self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=self.mutation(selected_ids=['f1'])).status_code, 409)
        self.assertEqual(self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=self.mutation(kind='mapping')).status_code, 409)
        result = self.client.post(f'/cover-letters/{LETTER}/cancel-ai', headers=fixture.AUTH, json=self.mutation())
        self.assertEqual(result.status_code, 200)
        self.assertIsNone(result.json()['letter']['document']['pending'])
        self.assertEqual(self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=body).status_code, 409)

    def test_first_generation_is_versioned_and_subsequent_generation_is_only_a_proposal(self):
        row = self.setup_draft()
        self.assertEqual(len(row['document']['versions']), 1)
        before = copy.deepcopy(row['document']['paragraphs'])
        data = draft_data()
        data['paragraphs'][0]['text'] = 'An alternative opening for Example Company.'
        row, _ = self.ai('generate', data)
        self.assertEqual(row['document']['paragraphs'], before)
        self.assertEqual(row['document']['proposals'][0]['paragraphs'][0]['text'], data['paragraphs'][0]['text'])

    def test_numbers_must_match_whole_values_in_the_sources(self):
        from cover_letter_routes import validate_paragraph
        facts = 'Portal built 2025 in Python3 for 120 users, 1,000 records, 20% faster, over three months, GPA 8.5'
        document = {'selected_ids':['f1'],'mapping':[],'facts':[{'id':'f1','kind':'Project','text':facts}],
                    'inputs':{'company_interest':'','company_name':'Example','target_role':'Developer'}}
        def check(text):
            validate_paragraph({'text':text,'evidence_ids':['f1'],'requirement_ids':[],'uses_personalization':False},document,'p1')
        for text in ['I have 5 years of experience.','I have five years of experience.','I led 12 people.','I led 20 people.',
                     'A 120% gain.','It took 25 days.','I handled 100 records.','I grew it five percent.']:
            with self.subTest(text=text), self.assertRaises(ValueError):
                check(text)
        for text in ['Built in 2025.','It served 120 users.','It held 1000 records.','It held 1,000 records.','It ran 20 percent faster.',
                     'It took 3 months.','It took three months.','I used Python 3.','My GPA is 8.5.','Two projects taught me this.']:
            with self.subTest(text=text):
                check(text)

    def test_selected_evidence_and_numerical_claims_are_validated(self):
        self.setup_draft()
        for data in [paragraph_data('I improved performance by 99%.'), {**paragraph_data(), 'evidence_ids': ['f99']}]:
            with self.model(data):
                result = self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH,
                    json=self.mutation(kind='rewrite', paragraph_id='p1', instruction='use_example'))
            self.assertEqual(result.status_code, 502)
            self.client.post(f'/cover-letters/{LETTER}/cancel-ai', headers=fixture.AUTH, json=self.mutation())
        original = self.saved()['document']['paragraphs'][0]['text']
        self.assertNotIn('99%', original)

    def test_edits_need_source_review_and_save_prior_version(self):
        row = self.setup_draft()
        original = row['document']['paragraphs'][0]['text']
        edits = [{'id': p['id'], 'text': 'An edited first paragraph.' if i == 0 else p['text']} for i, p in enumerate(row['document']['paragraphs'])]
        result = self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=self.mutation(paragraphs=edits, checkpoint='My edits')).json()
        self.assertEqual(result['checks']['needs_review'], ['p1'])
        self.assertEqual(result['letter']['document']['versions'][0]['paragraphs'][0]['text'], original)
        reviewed = self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=self.mutation(reviewed_ids=['p1'])).json()
        self.assertEqual(reviewed['checks']['needs_review'], [])
        self.assertIn('r1', reviewed['checks']['uncovered_requirement_ids'])

    def test_rewrite_requires_explicit_apply_and_restore_keeps_both_versions(self):
        before = self.setup_draft()
        replacement = paragraph_data('For Example Company, I would bring my experience building the Task API with Python.')
        row, _ = self.ai('rewrite', replacement, paragraph_id='p1', instruction='natural')
        self.assertEqual(row['document']['paragraphs'], before['document']['paragraphs'])
        proposal = row['document']['proposals'][0]
        body = self.mutation(proposal_id=proposal['id'])
        applied = self.client.post(f'/cover-letters/{LETTER}/apply', headers=fixture.AUTH, json=body).json()['letter']
        repeated = self.client.post(f'/cover-letters/{LETTER}/apply', headers=fixture.AUTH, json=body).json()['letter']
        self.assertEqual(applied, repeated)
        self.assertEqual(applied['document']['paragraphs'][0]['text'], replacement['text'])
        old_id = before['document']['versions'][0]['id']
        restored = self.client.post(f'/cover-letters/{LETTER}/restore', headers=fixture.AUTH, json=self.mutation(version_id=old_id)).json()['letter']
        self.assertEqual(restored['document']['paragraphs'], before['document']['paragraphs'])
        self.assertTrue(any(v['paragraphs'][0]['text'] == replacement['text'] for v in restored['document']['versions']))

    def test_stale_proposal_and_concurrent_save_do_not_overwrite_draft(self):
        row = self.setup_draft()
        row, _ = self.ai('rewrite', paragraph_data('A proposed new opening.'), paragraph_id='p1', instruction='shorten')
        proposal_id = row['document']['proposals'][0]['id']
        edits = [{'id': p['id'], 'text': p['text'] + ' Edited.'} for p in row['document']['paragraphs']]
        old_version = row['version']
        self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=self.mutation(paragraphs=edits, checkpoint='Edited'))
        self.assertEqual(self.client.post(f'/cover-letters/{LETTER}/apply', headers=fixture.AUTH, json=self.mutation(proposal_id=proposal_id)).status_code, 409)
        self.assertEqual(self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH,
            json={'request_id': str(uuid4()), 'expected_version': old_version, 'paragraphs': edits}).status_code, 409)
        self.assertEqual(self.saved()['document']['paragraphs'][0]['text'], edits[0]['text'])

    def test_changed_payload_with_same_id_and_invalid_fields_are_rejected(self):
        self.create()
        body = self.mutation(selected_ids=['f1'])
        self.assertEqual(self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=body).status_code, 200)
        self.assertEqual(self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json={**body, 'selected_ids': ['f2']}).status_code, 409)
        self.assertEqual(self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=self.mutation(selected_ids=['unknown'])).status_code, 422)

    def test_quality_pass_prefers_a_better_valid_draft_without_inventing_claims(self):
        self.create()
        self.ai('mapping', mapping_data())
        self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=self.mutation(selected_ids=['f2']))
        first = draft_data()
        first['paragraphs'][0]['text'] = 'I am writing to express my interest in Example Company as a Backend Developer.'
        improved = draft_data()
        improved['paragraphs'][0]['text'] = 'My Task API project is why I am applying to Example Company as a Backend Developer.'
        with patch.object(main, 'generate_with_retry', side_effect=[SimpleNamespace(text=json.dumps(first)), SimpleNamespace(text=json.dumps(improved))]) as model:
            result = self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH, json=self.mutation(kind='generate'))
        self.assertEqual(result.status_code, 200)
        self.assertEqual(model.call_count, 2)
        self.assertEqual(result.json()['letter']['document']['paragraphs'][0]['text'], improved['paragraphs'][0]['text'])

    def test_degree_entry_does_not_prove_graduation(self):
        self.db.rows['resumes'][0]['parsed_data']['education'] = [{'degree': 'BTech Computer Science', 'institution': 'Example Institute'}]
        self.setup_draft()
        self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH, json=self.mutation(selected_ids=['f2', 'f3']))
        data = paragraph_data('As a Computer Science graduate, I would like to join Example Company.')
        data['evidence_ids'] = ['f3']
        with self.model(data):
            result = self.client.post(f'/cover-letters/{LETTER}/ai', headers=fixture.AUTH,
                json=self.mutation(kind='rewrite', paragraph_id='p1', instruction='natural'))
        self.assertEqual(result.status_code, 502)
        self.assertNotIn('graduate', self.saved()['document']['paragraphs'][0]['text'])

    def test_signature_is_editable_versioned_and_checked_for_missing_name(self):
        row = self.setup_draft()
        original_id = row['document']['versions'][0]['id']
        changed = self.client.patch('/cover-letters/' + LETTER, headers=fixture.AUTH,
            json=self.mutation(signer_name='', checkpoint='Changed signature')).json()
        self.assertIn('[Your name]', changed['checks']['placeholders'])
        restored = self.client.post(f'/cover-letters/{LETTER}/restore', headers=fixture.AUTH,
            json=self.mutation(version_id=original_id)).json()
        self.assertEqual(restored['letter']['document']['signer_name'], 'Synthetic Candidate')

    def test_provider_array_bounds_are_removed_but_local_limits_remain(self):
        schema = provider_schema(Mapping)
        self.assertNotIn('maxItems', json.dumps(schema))
        self.assertIn('maxItems', json.dumps(Mapping.model_json_schema()))
        with self.assertRaises(ValueError):
            Mapping.model_validate({'requirements': mapping_data()['requirements'] * 5})

    def test_checklist_detects_placeholders_missing_names_repetition_and_filler(self):
        row = self.setup_draft()
        row['document']['paragraphs'][0]['text'] = '[Insert example]. I am writing to express my interest. This is a sufficiently long repeated sentence. This is a sufficiently long repeated sentence.'
        checks = review_checks(row['document'])
        self.assertFalse(checks['company_present'])
        self.assertFalse(checks['role_present'])
        self.assertTrue(checks['placeholders'])
        self.assertTrue(checks['generic_phrases'])
        self.assertTrue(checks['repeated_sentences'])
        self.assertEqual(checks['needs_review'], ['p1'])


if __name__ == '__main__':
    unittest.main()
