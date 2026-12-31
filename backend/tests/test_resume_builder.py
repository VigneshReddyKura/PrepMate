"""Resume draft durability, ownership, evidence checks and preparation selection."""
import copy
import json
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4
import unittest

import test_milestone as fixture
import main
from resume_builder import ResumeContent, Entry, preparation_resumes, resume_text, review

BUILDER = '66666666-6666-4666-8666-666666666666'


def complete():
    c = ResumeContent().model_dump(mode='json')
    c.update(title='Backend resume', target_role='Backend Developer', skills='Python, SQL')
    c['contact'].update(name='Synthetic Candidate', email='candidate@example.com')
    c['projects'] = [Entry(id=uuid4(), title='Task API', dates='2026', technology='Python',
        notes='Built a Python task API with owner checks. Tested access with two users.',
        bullets='Built a Python task API with owner checks.').model_dump(mode='json')]
    c['education'] = [Entry(id=uuid4(), title='BTech (in progress)', organization='Example College', dates='2023–2027').model_dump(mode='json')]
    return c


class ResumeBuilderTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def create(self, **extra):
        r = self.client.post('/resume-builders', headers=fixture.AUTH, json={'builder_id': BUILDER, **extra})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()['builder']

    def get(self):
        return self.client.get('/resume-builders/' + BUILDER, headers=fixture.AUTH).json()['builder']

    def body(self, **extra):
        return {'request_id': str(uuid4()), 'expected_version': self.get()['version'], **extra}

    def save(self, content=None):
        r = self.client.patch('/resume-builders/' + BUILDER, headers=fixture.AUTH, json=self.body(content=content or complete()))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()['builder']

    def test_drafts_never_enter_resumes_until_confirmed_and_complete(self):
        self.create()
        r = self.client.post('/resume-builders/' + BUILDER + '/publish', headers=fixture.AUTH, json=self.body(confirmed=True))
        self.assertEqual(r.status_code, 400)
        self.assertFalse(self.db.rows.get('resumes'))
        self.save()
        r = self.client.post('/resume-builders/' + BUILDER + '/publish', headers=fixture.AUTH, json=self.body(confirmed=False))
        self.assertEqual(r.status_code, 422)

    def test_save_recovers_and_duplicate_requests_do_not_duplicate_versions(self):
        self.create()
        body = self.body(content=complete())
        for _ in range(2):
            r = self.client.patch('/resume-builders/' + BUILDER, headers=fixture.AUTH, json=body)
            self.assertEqual(r.status_code, 200)
        row = self.get()
        self.assertEqual(row['version'], 1)
        self.assertEqual(len(row['document']['versions']), 2)
        changed = {**body, 'content': complete()}
        self.assertEqual(self.client.patch('/resume-builders/' + BUILDER, headers=fixture.AUTH, json=changed).status_code, 409)

    def test_cross_owner_and_unauthenticated_access_denied(self):
        self.create()
        for method, path, body in [('get', '', None), ('patch', '', self.body(content=complete())),
            ('post', '/publish', self.body(confirmed=True)), ('post', '/improve', self.body(section='projects', entry_id=str(uuid4())))]:
            call = getattr(self.client, method)
            args = {'headers': {'Authorization': 'Bearer bob'}}
            if body: args['json'] = body
            self.assertEqual(call('/resume-builders/' + BUILDER + path, **args).status_code, 404)
        self.assertEqual(self.client.get('/resume-builders').status_code, 401)
        self.assertEqual(self.client.get('/resume-builders', headers={'Authorization': 'Bearer bob'}).json()['builders'], [])

    def test_stale_save_and_conflicting_commit_preserve_saved_data(self):
        self.create(); self.save()
        body = self.body(content=complete()); body['expected_version'] = 0
        self.assertEqual(self.client.patch('/resume-builders/' + BUILDER, headers=fixture.AUTH, json=body).status_code, 409)
        before = copy.deepcopy(self.get())
        self.db.conflict = True
        self.assertEqual(self.client.patch('/resume-builders/' + BUILDER, headers=fixture.AUTH, json=self.body(content=complete())).status_code, 409)
        self.assertEqual(self.get(), before)

    def test_restore_preserves_versions_and_does_not_change_published_resume(self):
        self.create(); first = self.save()
        c = copy.deepcopy(first['document']['content']); c['skills'] = 'Python, SQL, Docker'
        self.save(c)
        r = self.client.post('/resume-builders/' + BUILDER + '/restore', headers=fixture.AUTH,
            json=self.body(version_id=first['document']['versions'][-1]['id']))
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.get()['document']['content']['skills'], 'Python, SQL')
        self.assertEqual(len(self.get()['document']['versions']), 4)
        self.assertFalse(self.db.rows.get('resumes'))

    def test_publish_retries_are_idempotent_and_full_resume_is_available(self):
        self.create(); row = self.save()
        body = self.body(confirmed=True)
        ids = []
        for _ in range(2):
            r = self.client.post('/resume-builders/' + BUILDER + '/publish', headers=fixture.AUTH, json=body)
            self.assertEqual(r.status_code, 200, r.text); ids.append(r.json()['resume_id'])
        self.assertEqual(ids[0], ids[1]); self.assertEqual(len(self.db.rows['resumes']), 1)
        saved = preparation_resumes(self.db, fixture.USER)[0]
        self.assertIn('Example College', saved['raw_text']); self.assertIn('candidate@example.com', saved['raw_text'])
        self.assertNotIn('Tested access with two users', saved['raw_text'])
        self.assertEqual(saved['parsed_data']['education'][0]['degree'], 'BTech (in progress)')
        c = row['document']['content']; c['skills'] = 'JavaScript'; self.save(c)
        self.assertEqual(preparation_resumes(self.db, fixture.USER)[0]['parsed_data']['skills'], ['Python', 'SQL'])

    def test_preparation_choice_is_owned_and_falls_back_to_latest(self):
        self.db.rows['resumes'] = [{'id': fixture.PLAN, 'user_id': fixture.USER, 'uploaded_at': '2026-01-01', 'parsed_data': {}},
            {'id': fixture.SESSION, 'user_id': fixture.USER, 'uploaded_at': '2026-02-01', 'parsed_data': {}},
            {'id': str(uuid4()), 'user_id': fixture.OTHER, 'uploaded_at': '2026-03-01', 'parsed_data': {}}]
        self.assertEqual(preparation_resumes(self.db, fixture.USER)[0]['id'], fixture.SESSION)

        r = self.client.post('/preparation-resume', headers=fixture.AUTH, json={'resume_id': fixture.PLAN})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(preparation_resumes(self.db, fixture.USER)[0]['id'], fixture.PLAN)
        self.assertEqual(self.client.post('/preparation-resume', headers={'Authorization': 'Bearer bob'}, json={'resume_id': fixture.PLAN}).status_code, 404)
        self.db.rows['resume_preferences'][0]['resume_id'] = self.db.rows['resumes'][2]['id']
        self.assertEqual(preparation_resumes(self.db, fixture.USER)[0]['id'], fixture.SESSION)

    def test_pitch_uses_selected_resume_instead_of_the_newest_upload(self):
        self.db.rows['resumes'] = [{'id': fixture.PLAN, 'user_id': fixture.USER, 'uploaded_at': '2026-01-01', 'parsed_data': {'name': 'Selected Candidate', 'builder_content': {'notes': 'Private source notes, not resume claims'}}},
            {'id': fixture.SESSION, 'user_id': fixture.USER, 'uploaded_at': '2026-02-01', 'parsed_data': {'name': 'Newest Candidate'}}]
        self.client.post('/preparation-resume', headers=fixture.AUTH, json={'resume_id': fixture.PLAN})
        with patch.object(main, 'generate_with_retry', return_value=SimpleNamespace(text=json.dumps({'pitch': 'My pitch', 'tips': ['Be specific']}))) as generate:
            result = self.client.post('/generate-pitch', headers=fixture.AUTH, json={'target_role': 'Backend Developer'})
        self.assertEqual(result.status_code, 200)
        prompt = generate.call_args.args[0]
        self.assertIn('Selected Candidate', prompt)
        self.assertNotIn('Newest Candidate', prompt)
        self.assertNotIn('Private source notes', prompt)
        self.assertIn('builder_content', self.db.rows['resumes'][0]['parsed_data'])

    def test_import_makes_new_draft_and_keeps_original_untouched(self):
        original = {'id': fixture.PLAN, 'user_id': fixture.USER, 'parsed_data': {'name': 'Candidate', 'skills': ['Python'],
            'education': [{'degree': 'BTech', 'institution': 'Example College'}], 'experience': [{'role': 'Intern', 'organization': 'Company', 'description': 'Built APIs'}]}}
        self.db.rows['resumes'] = [copy.deepcopy(original)]
        row = self.create(resume_id=fixture.PLAN)
        self.assertEqual(row['document']['content']['experience'][0]['title'], 'Intern')
        self.assertEqual(self.db.rows['resumes'][0], original)

    def test_long_resumes_import_with_a_notice_instead_of_failing(self):
        words = 'Built and tested a service. ' * 400
        def parsed(count):
            return {'name': 'Candidate', 'skills': [f'Skill number {i}' for i in range(300)],
                    'projects': [{'title': 'T' * 400, 'description': words} for _ in range(count)],
                    'experience': [{'role': 'Intern', 'organization': 'Company', 'description': words} for _ in range(count)],
                    'education': []}
        for count in (1, 12):
            self.db.rows['resume_builders'] = []
            self.db.rows['resumes'] = [{'id': fixture.PLAN, 'user_id': fixture.USER, 'parsed_data': parsed(count)}]
            document = self.create(resume_id=fixture.PLAN)['document']
            self.assertTrue(document['import_shortened'])
            content = ResumeContent.model_validate(document['content'])
            self.assertEqual(len(content.projects), min(count, 10))
            self.assertTrue(all(e.bullets.startswith('Built and tested') for e in content.projects + content.experience))
            self.assertTrue(content.skills.endswith(tuple('0123456789')))
            self.assertLessEqual(len(content.skills), 2000)

    def test_ordinary_import_is_not_marked_as_shortened(self):
        self.db.rows['resumes'] = [{'id': fixture.PLAN, 'user_id': fixture.USER, 'parsed_data': {
            'name': None, 'skills': ['Python', 'SQL'], 'projects': [{'title': 'API', 'description': 'Built an API.'}]}}]
        document = self.create(resume_id=fixture.PLAN)['document']
        self.assertFalse(document['import_shortened'])
        self.assertEqual(document['content']['skills'], 'Python, SQL')
        self.assertEqual(document['content']['projects'][0]['bullets'], 'Built an API.')

    def suggestion(self, **changes):
        bullet = {'text': 'Built a Python task API with owner checks.', 'evidence_ids': ['f1'], 'reason': 'Names the contribution and access control.'}
        return {'bullets': [{**bullet, **changes}], 'follow_up': 'What test cases did you run?'}

    def improve(self, data, side_effect=None):
        row = self.get()
        with patch.object(main, 'generate_with_retry', return_value=SimpleNamespace(text=json.dumps(data)), side_effect=side_effect):
            return self.client.post('/resume-builders/' + BUILDER + '/improve', headers=fixture.AUTH,
                json=self.body(section='projects', entry_id=row['document']['content']['projects'][0]['id']))

    def test_suggestion_is_grounded_reviewable_and_never_replaces_content(self):
        self.create(); row = self.save()
        r = self.improve(self.suggestion())
        self.assertEqual(r.status_code, 200, r.text)
        document = r.json()['builder']['document']
        self.assertEqual(document['content'], row['document']['content'])
        self.assertEqual(document['suggestion']['content_snapshot'], document['content'])
        self.assertIn('owner checks', document['suggestion']['bullets'][0]['evidence_quote'])

    def test_invented_numbers_and_quotes_rejected_without_losing_draft(self):
        self.create(); self.save()
        before = copy.deepcopy(self.get())
        for changes in ({'text': 'Reduced latency by 95%.'}, {'evidence_ids': ['invented']}):
            self.assertEqual(self.improve(self.suggestion(**changes)).status_code, 502)
            self.assertEqual(self.get(), before)

    def test_provider_failure_and_concurrent_save_preserve_draft(self):
        self.create(); self.save()
        self.assertEqual(self.improve(self.suggestion(), side_effect=TimeoutError()).status_code, 502)
        before = self.get()['document']['content']
        self.db.conflict = True
        self.assertEqual(self.improve(self.suggestion()).status_code, 409)
        self.assertEqual(self.get()['document']['content'], before)

    def test_invalid_citation_can_recover_once_without_writing_unverified_suggestions(self):
        self.create(); self.save()
        responses = [SimpleNamespace(text=json.dumps(self.suggestion(evidence_ids=['unknown']))),
                     SimpleNamespace(text=json.dumps(self.suggestion()))]
        row = self.get()
        with patch.object(main, 'generate_with_retry', side_effect=responses) as generate:
            r = self.client.post('/resume-builders/' + BUILDER + '/improve', headers=fixture.AUTH,
                json=self.body(section='projects', entry_id=row['document']['content']['projects'][0]['id']))
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(generate.call_count, 2)
        self.assertEqual(r.json()['builder']['document']['suggestion']['bullets'][0]['evidence_quotes'],
                         ['Built a Python task API with owner checks.'])

    def test_structure_limits_and_actionable_review(self):
        self.create()
        content = complete(); content['projects'].append(copy.deepcopy(content['projects'][0]))
        self.assertEqual(self.client.patch('/resume-builders/' + BUILDER, headers=fixture.AUTH, json=self.body(content=content)).status_code, 422)
        content = complete(); content['projects'][0]['dates'] = ''; content['contact']['github'] = 'javascript:alert(1)'
        checks = review(content)
        self.assertTrue(checks['ready']); self.assertTrue(any('dates' in x for x in checks['suggestions']))
        self.assertTrue(any('https' in x for x in checks['suggestions']))
        self.assertNotIn(content['projects'][0]['notes'], resume_text(content))

