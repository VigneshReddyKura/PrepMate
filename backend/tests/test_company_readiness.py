import json
import unittest
from datetime import datetime, timedelta, timezone
from random import Random

import test_milestone as fixture
from adaptive_learning import BANK, TOPICS
from company_mocks import COMPANIES, build
from company_readiness import readiness
from placement_mocks import company_result
from test_milestone import AUTH

NOW = datetime(2027, 1, 20, 9, tzinfo=timezone.utc)


def mock(track, only=None, wrong=0, day=0, skip=False):
    """A finished mock with the first `wrong` answers of each section wrong."""
    start = NOW+timedelta(days=day)
    made = dict(id=f'{track}{only}{day}', **build(track, only, BANK, TOPICS, set(), start, Random(3)))
    choices, at = [], 0
    for sec in made['sections']:
        for i, key in enumerate(made['questions'][at:at+sec['count']]):
            choices.append(None if skip else (BANK[key]['answer']+1) % 4 if i < wrong else BANK[key]['answer'])
        at += sec['count']
    made.update(choices=choices, seconds=[30]*len(choices))
    return company_result(made, datetime.fromisoformat(made['deadline']), False)


class Readiness(unittest.TestCase):
    def page(self, *mocks, track='tcs-full', **settings):
        return readiness(dict(mock_history=list(mocks), **settings), track, NOW)

    def test_missing_evidence_is_said_plainly(self):
        for track, test in COMPANIES.items():
            page = self.page(track=track)
            self.assertEqual(len(page['sections']), len(test['sections']))
            self.assertEqual((page['timed'], page['next']['kind'], page['next']['section']), (0, 'section', test['sections'][0]['key']))
            self.assertTrue(all(s['average'] is None and s['topics'] for s in page['sections']))

    def test_next_step_follows_the_evidence(self):
        one = mock('tcs-full', 'numerical', wrong=10)
        page = self.page(one)
        self.assertEqual((page['sections'][0]['average'], page['timed'], page['next']['section']), (50, 1, 'verbal'))
        # Every section timed: now the weakest section decides.
        page = self.page(mock('tcs-full', wrong=12))
        self.assertIn(page['next']['kind'], ('mistake', 'topic'))
        strong = self.page(mock('tcs-full', wrong=0))
        self.assertEqual([s['average'] for s in strong['sections']], [100]*3)
        self.assertEqual(strong['next']['kind'], 'section')
        old = self.page(mock('tcs-full', wrong=0, day=-40))
        self.assertIn('30 days', old['next']['reason'])
        sections = [mock('tcs-full', s['key'], day=-1) for s in COMPANIES['tcs-full']['sections']]
        self.assertEqual(self.page(*sections)['next']['kind'], 'full')

    def test_other_companies_and_unopened_sections_do_not_count(self):
        self.assertEqual(self.page(mock('wipro-full'))['timed'], 0)
        started = mock('tcs-full', skip=True)
        for sec in started['sections'][1:]:
            sec['elapsed'] = 0
        self.assertEqual(self.page(started)['timed'], 1)

    def test_page_never_predicts_selection(self):
        text = json.dumps(self.page(mock('tcs-full', wrong=3))).lower()
        for word in ('chance', 'likely', 'probability', 'cut-off', 'will pass', 'selected', 'ready'):
            self.assertNotIn(word, text)

    def test_route(self):
        fixture.MilestoneTests.setUp(self)
        found = self.client.get('/core/readiness/infosys-full', headers=AUTH).json()
        self.assertEqual(found['readiness']['name'], 'Infosys-style')
        self.assertEqual(found['companies'].keys(), COMPANIES.keys())
        self.assertEqual(self.client.get('/core/readiness/nope', headers=AUTH).status_code, 404)
        self.assertEqual(self.client.get('/core/readiness/tcs-full').status_code, 401)
