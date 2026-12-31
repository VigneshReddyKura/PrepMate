import unittest
from collections import Counter
from unittest.mock import patch
from uuid import uuid4

from fastapi import HTTPException
import test_milestone as fixture
from core_practice import BANK, TOPICS, grade
from test_milestone import AUTH, main


class CoreTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)
        self.keys = list(BANK)[:5]
        self.path = '/core/attempts'
        self.payload = {'id': str(uuid4()), 'version': 1, 'questions': self.keys,
                        'choices': [BANK[key]['answer'] for key in self.keys]}

    def submit(self, **changes):
        return self.client.post(self.path, headers=AUTH, json={**self.payload, **changes})

    def test_catalog_quality_and_grading_all_answers(self):
        original = {key: topic for key, topic in TOPICS.items() if 'area' not in topic}
        self.assertEqual(len(original), 24)
        self.assertEqual(sum(len(topic['items']) for topic in original.values()), 240)
        self.assertGreaterEqual(len(BANK), 1000)
        self.assertEqual(len({q['prompt'] for q in BANK.values()}), len(BANK))
        for topic in original.values():
            self.assertEqual(Counter(row['difficulty'] for row in topic['items']),
                             {'Foundation':4, 'Intermediate':4, 'Challenge':2})
        for key, q in BANK.items():
            self.assertTrue(q['concept'] and len(q['explanation']) > 30)
            self.assertEqual(len(set(q['options'])), 4)
            self.assertTrue(0 <= q['answer'] < 4)
            for choice in range(4):
                self.assertEqual(grade({'questions':[key], 'choices':[choice]}), int(choice == q['answer']))

    def test_no_provider_and_no_answer_leak(self):
        with patch.object(main, 'gemini_client', None), patch.object(main.pilot, 'generate') as generate:
            with self.assertRaises(HTTPException):
                main.provider_request('offline', '', {})
            catalog = self.client.get('/core', headers=AUTH).json()
            self.assertEqual(len(catalog['questions']), len(BANK))
            self.assertEqual(catalog['areas'].keys(), catalog['topics'].keys())
            self.assertFalse(any({'answer','explanation','reasons','group'} & q.keys() for q in catalog['questions']))
            self.assertEqual(self.submit().json()['result']['correct'], 5)
            key = self.keys[0]
            ref = self.client.get('/core/reference/'+key, headers=AUTH).json()
            self.assertEqual(ref['explanation'], BANK[key]['explanation'])
            self.assertEqual(self.client.get('/core/reference/unknown', headers=AUTH).status_code, 404)
            generate.assert_not_called()
            self.assertFalse(self.db.rows.get('ai_calls'))

    def test_auth_ownership_and_idempotence(self):
        for path in ['/core', '/core/reference/'+self.keys[0], self.path+'/'+self.payload['id']]:
            self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.post(self.path, json=self.payload).status_code, 401)
        first = self.submit().json()['result']
        self.assertEqual(self.submit().json()['result'], first)
        changed = list(self.payload['choices'])
        changed[0] = (changed[0]+1)%4
        self.assertEqual(self.submit(choices=changed).status_code, 409)
        path = self.path+'/'+first['id']
        self.assertEqual(self.client.get(path,headers=AUTH).json()['result'], first)
        bob = {'Authorization':'Bearer bob'}
        self.assertEqual(self.client.get(path,headers=bob).status_code, 404)
        self.assertEqual(self.client.get('/core',headers=bob).json()['history'], [])
        self.assertEqual(len(self.client.get('/core',headers=AUTH).json()['history']), 1)
        self.assertEqual(self.submit(choices=changed,id=str(uuid4())).json()['result']['correct'],4)

    def test_invalid_submissions_never_saved(self):
        for extra in [{'questions':[]}, {'questions':['missing']}, {'questions':self.keys[:1]*5},
                      {'choices':[True]*5}, {'choices':[1]*4}, {'choices':[4]*5},
                      {'choices':[0]*11}, {'correct':5}, {'user_id':'bob'}]:
            self.assertEqual(self.submit(**extra).status_code, 422)
        self.assertEqual(self.submit(version=2).status_code, 409)
        self.assertFalse(self.db.rows.get('preparation_settings'))

    def test_goal_research_export_and_history_limit(self):
        with patch('core_practice.HISTORY_LIMIT',2):
            for _ in range(3):
                self.assertTrue(self.submit(id=str(uuid4())).is_success)
        saved = self.client.put('/preparation-settings',headers=AUTH,json={
            'expected_version':3,'target_role':'Developer'}).json()['settings']
        self.assertNotIn('core_history', saved)
        self.assertTrue(self.client.put('/placement-research',headers=AUTH,json={
            'action':'respond','expected_version':4,'response':{'plan':'free','company':'general'}}).is_success)
        self.assertEqual(len(self.client.get('/core',headers=AUTH).json()['history']),2)
        with patch.object(main.pilot,'security_slot'):
            work = self.client.get('/account/export',headers=AUTH).json()['work']
        self.assertEqual(len(work['preparation_settings'][0]['settings']['core_history']),2)
        self.assertTrue(self.submit().is_success)
        settings = self.client.get('/preparation-settings',headers=AUTH).json()['settings']
        self.assertEqual(settings['target_role'],'Developer')
        self.assertEqual(settings['research']['plan'],'free')
        self.assertNotIn('core_history', settings)

    def test_stale_updates_do_not_erase_saved_work(self):
        self.submit()
        self.db.conflict=True
        self.assertEqual(self.submit(id=str(uuid4())).status_code,409)
        self.assertEqual(len(self.client.get('/core',headers=AUTH).json()['history']),1)
