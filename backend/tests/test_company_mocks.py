import unittest
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from random import Random
from unittest.mock import patch

import test_milestone as fixture
from adaptive_learning import BANK, TOPICS, plan
from company_mocks import COMPANIES, build, catalog
from test_milestone import AUTH

NOW = datetime(2026, 12, 31, 9, tzinfo=timezone.utc)


class CompanyMocks(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)
        self.root = '/core/mocks'

    def at(self, minutes):
        return patch('placement_mocks.clock', return_value=NOW+timedelta(minutes=minutes))

    def start(self, track='tcs-full', section=None):
        with self.at(0):
            return self.client.post(f'{self.root}/start/{track}', params={'section': section} if section else {}, headers=AUTH)

    def put(self, mock, index, choice, minutes):
        with self.at(minutes):
            return self.client.put(f"{self.root}/{mock['id']}/answer", json={'index': index, 'choice': choice}, headers=AUTH)

    def post(self, mock, path, minutes):
        with self.at(minutes):
            return self.client.post(f"{self.root}/{mock['id']}/{path}", headers=AUTH)

    def test_every_company_builds_full_unique_sections(self):
        for track, company in COMPANIES.items():
            for seed in range(15):
                mock = build(track, None, BANK, TOPICS, set(), NOW, Random(seed))
                total = sum(s['count'] for s in company['sections'])
                self.assertEqual(len(mock['questions']), total, track)
                self.assertEqual(len(set(mock['questions'])), total, track)
                start = 0
                for sec in company['sections']:
                    ids = mock['questions'][start:start+sec['count']]
                    start += sec['count']
                    allowed = {t for part in sec['parts'] for t in part[1]+([part[3]] if part[2] else [])}
                    self.assertLessEqual({BANK[i]['topic'] for i in ids}, allowed)
                    # Questions about one passage, table or puzzle stay next to each other.
                    groups = [BANK[i].get('group') for i in ids]
                    for name in {g for g in groups if g}:
                        places = [i for i, g in enumerate(groups) if g == name]
                        self.assertEqual(places, list(range(places[0], places[0]+len(places))))
                    if sec['count'] >= 14:
                        self.assertEqual(len({BANK[i]['difficulty'] for i in ids}), 3)

    def test_a_second_mock_uses_new_questions(self):
        for track in COMPANIES:
            first = build(track, None, BANK, TOPICS, set(), NOW, Random(1))['questions']
            second = build(track, None, BANK, TOPICS, set(first), NOW, Random(2))['questions']
            self.assertLessEqual(len(set(first) & set(second)), len(first)*.1, track)

    def test_sections_run_in_order_and_never_reopen(self):
        mock = self.start().json()['mocks']['active']
        self.assertEqual([s['count'] for s in mock['sections']], [20, 25, 20])
        right = [BANK[k]['answer'] for k in mock['questions']]
        self.assertTrue(self.put(mock, 0, right[0], 1).json()['success'])
        # A later section is closed until its turn.
        early = self.put(mock, 20, right[20], 2).json()
        self.assertTrue(early['late'])
        self.assertIsNone(early['mocks']['active']['choices'][20])
        # Finishing early starts the next section at once. Repeating the click changes nothing.
        self.post(mock, 'sections/0/finish', 10)
        again = self.post(mock, 'sections/0/finish', 11).json()['mocks']['active']
        self.assertEqual(again['current'], 1)
        self.assertEqual(datetime.fromisoformat(again['sections'][1]['deadline']), NOW+timedelta(minutes=35))
        self.assertEqual(datetime.fromisoformat(again['deadline']), NOW+timedelta(minutes=60))
        self.assertTrue(self.put(mock, 1, right[1], 12).json()['late'])
        self.put(mock, 20, (right[20]+1) % 4, 12)
        # Being away lets the second section end by itself.
        with self.at(36):
            seen = self.client.get(self.root, headers=AUTH).json()['mocks']['active']
        self.assertEqual(seen['current'], 2)
        self.put(mock, 45, right[45], 37)
        result = self.post(mock, 'sections/2/finish', 40).json()['result']
        self.assertEqual([(s['score'], s['answered'], s['elapsed']) for s in result['sections']], [(1, 1, 600), (0, 1, 1500), (1, 1, 300)])
        self.assertEqual((result['score'], result['answered'], result['elapsed'], result['expired']), (2, 3, 2400, False))
        self.assertEqual(len(result['solutions']), 65)

    def test_expiry_and_ending_early(self):
        mock = self.start('wipro-full').json()['mocks']['active']
        self.put(mock, 0, BANK[mock['questions'][0]]['answer'], 1)
        late = self.put(mock, 47, 0, 500).json()['result']
        self.assertEqual((late['score'], late['answered'], late['elapsed'], late['expired']), (1, 1, 48*60, True))
        mock = self.start('wipro-full').json()['mocks']['active']
        ended = self.post(mock, 'finish', 5).json()['result']
        self.assertEqual([s['elapsed'] for s in ended['sections']], [300, 0, 0])
        self.assertFalse(ended['expired'])
        # Finishing again returns the saved report.
        self.assertEqual(self.post(mock, 'finish', 9).json()['result']['completed'], ended['completed'])

    def test_single_section_and_unknown_choices(self):
        self.assertEqual(self.start(section='coding').status_code, 404)
        self.assertEqual(self.start('unknown').status_code, 404)
        self.assertEqual(self.start('general', 'numerical').status_code, 404)
        mock = self.start(section='verbal').json()['mocks']['active']
        self.assertEqual((mock['mode'], len(mock['questions']), len(mock['sections'])), ('section', 25, 1))
        self.assertEqual(self.put(mock, 25, 0, 1).status_code, 422)
        self.assertEqual(self.put(mock, 100, 0, 1).status_code, 422)
        self.assertEqual(self.client.get(f"{self.root}/{mock['id']}", headers={'Authorization': 'Bearer bob'}).status_code, 404)
        self.assertEqual(self.client.post(f'{self.root}/start/tcs-full').status_code, 401)

    def test_wrong_answers_become_due_until_practised(self):
        mock = self.start(section='reasoning').json()['mocks']['active']
        wrong, good = mock['questions'][:2]
        self.put(mock, 0, (BANK[wrong]['answer']+1) % 4, 1)
        self.put(mock, 1, BANK[good]['answer'], 1)
        self.post(mock, 'finish', 5)
        settings = self.db.rows['preparation_settings'][0]['settings']
        self.assertEqual(plan(settings, NOW+timedelta(hours=1))['due'], [wrong])
        # Editing preferences keeps the list and never exposes it.
        shown = self.client.get('/preparation-settings', headers=AUTH).json()['settings']
        self.assertNotIn('mock_review', shown)
        attempt = dict(id='11111111-1111-4111-8111-111111111111', version=1, questions=[wrong], choices=[BANK[wrong]['answer']])
        self.assertEqual(self.client.post('/core/attempts', headers=AUTH, json=attempt).status_code, 200)
        settings = self.db.rows['preparation_settings'][0]['settings']
        self.assertEqual(settings['mock_review'], {})
        self.assertNotIn(wrong, plan(settings)['due'])

    def test_quick_mixes_keep_their_old_shape(self):
        mock = self.start('tcs').json()['mocks']['active']
        self.assertNotIn('sections', mock)
        self.assertEqual(len(mock['questions']), 10)
        summary = self.post(mock, 'finish', 1).json()['mocks']['history'][0]
        self.assertEqual((summary['total'], summary['track']), (10, 'tcs'))
        self.assertNotIn('sections', summary)

    def test_launch_page_states_the_real_formats(self):
        page = (Path(__file__).resolve().parents[2]/'frontend/src/pages/LandingPage.jsx').read_text(encoding='utf-8')
        for company in catalog().values():
            self.assertIn(f"['{company['name']}', {company['count']}, {company['minutes']},", page)
