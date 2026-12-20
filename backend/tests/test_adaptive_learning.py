import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from uuid import uuid4

import test_milestone as fixture
from test_milestone import main, AUTH
from adaptive_learning import BANK, DAYS, plan, replay
from progress_insights import weekly

NOW = datetime(2026, 12, 20, 18, 0, tzinfo=timezone.utc)


def attempt(when, keys=('sql-1',), correct=True):
    return dict(completed_at=when.isoformat(), questions=list(keys),
                choices=[(BANK[key]['answer'] + int(not correct)) % 4 for key in keys])


def topic(report, key='sql'):
    return next(row for row in report['topics'] if row['topic'] == key)


class ScheduleTests(unittest.TestCase):
    def test_starter_and_daily_budget(self):
        for minutes, count in [(5, 3), (15, 5), (25, 8)]:
            report = plan({'daily_minutes':minutes}, NOW)
            self.assertEqual(len(report['recommended']), count)
            self.assertEqual(len({BANK[k]['topic'] for k in report['recommended']}),count)
            self.assertTrue(all(BANK[k]['difficulty']=='Foundation' for k in report['recommended']))
            self.assertIsNone(topic(report)['mastery'])
            self.assertEqual(report, plan({'daily_minutes':minutes}, NOW))

    def test_early_repeat_cannot_inflate_or_postpone(self):
        settings = {'core_history':[attempt(NOW)]}
        first = plan(settings,NOW)
        settings['core_history'].insert(0,attempt(NOW+timedelta(hours=23)))
        later = plan(settings,NOW+timedelta(hours=23))
        self.assertEqual(topic(first)['mastery'],5)
        self.assertEqual(topic(first), topic(later))
        self.assertEqual(first['next_due'],later['next_due'])
        self.assertEqual(plan(settings,NOW+timedelta(days=1))['due'],['sql-1'])

    def test_intervals_and_lapse(self):
        state={}
        when=NOW
        for days in [*DAYS[1:],60]:
            state=replay(state,[attempt(when)])
            when+=timedelta(days=days)
            self.assertEqual(state['sql-1']['due'],when.isoformat())
        state=replay(state,[attempt(when,correct=False)])
        self.assertEqual(state['sql-1']['stage'],0)
        self.assertEqual(state['sql-1']['due'],when.isoformat())
        state=replay(state,[attempt(when)])
        self.assertEqual(state['sql-1']['stage'],1)

    def test_difficulty_progression_and_recovery(self):
        keys=['sql-'+str(i) for i in (1,2,3)]
        state=replay({},[attempt(NOW, keys)])
        mid=topic(plan({'core_checkpoint':state},NOW))
        self.assertEqual(mid['level'],'Intermediate')
        self.assertEqual(BANK[mid['practice'][0]]['difficulty'],'Intermediate')
        state=replay(state,[attempt(NOW,['sql-5','sql-6','sql-7'])])
        high=topic(plan({'core_checkpoint':state},NOW))
        self.assertEqual(high['level'],'Challenge')
        state=replay(state,[attempt(NOW,['sql-9','sql-10'],False)])
        self.assertEqual(topic(plan({'core_checkpoint':state},NOW))['level'],'Intermediate')

    def test_queue_order_diversity_and_repeated_misses(self):
        old=NOW-timedelta(days=5)
        settings={'core_history':[attempt(NOW, ['sql-7'],False),attempt(old,['sql-1','sql-2','sql-3','sql-4','sql-5','sql-7'],False)]}
        result=plan(settings,NOW)
        self.assertEqual(result['repeated'],['sql-7'])
        self.assertEqual(result['recommended'][:4],result['due'][:4])
        self.assertNotIn(result['recommended'][4], result['due'])
        self.assertEqual(len(set(result['recommended'])),5)
        settings['core_history'].insert(0,attempt(NOW,['sql-7']))
        self.assertEqual(plan(settings,NOW)['repeated'],[])

    def test_whole_bank_has_a_rest_state_and_full_due_queue(self):
        data={'core_history':[attempt(NOW,list(BANK))]}
        now=plan(data,NOW)
        self.assertEqual(now['recommended'],[])
        self.assertEqual(len(now['upcoming']),len(BANK))
        self.assertEqual(len(plan(data,NOW+timedelta(days=1))['recommended']),5)
        self.assertEqual(topic(now)['mastery'],50)

    def test_weekly_counts_are_separate(self):
        weeks=weekly([],NOW,[attempt(NOW),attempt(NOW-timedelta(days=7)),attempt(NOW-timedelta(days=56))])
        self.assertEqual(sum(w['total'] for w in weeks),2)
        self.assertEqual(weeks[-1]['core_completed'],1)
        self.assertEqual(weeks[-2]['interview_completed'],0)


class LearningApiTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def test_rollover_survives_saves_without_exposing_private_state(self):
        with patch('core_practice.HISTORY_LIMIT',2),patch.object(main,'gemini_client',None):
            for i,key in enumerate(['sql-1','sql-2','sql-3']):
                payload={'id':str(uuid4()),'version':1,'questions':[key],'choices':[(BANK[key]['answer']+1)%4]}
                for _ in range(2):
                    r=self.client.post('/core/attempts',headers=AUTH,json=payload)
                    self.assertEqual(r.json()['learning']['seen'],i+1)
            self.assertEqual(self.client.get('/core/learning').status_code,401)
            self.assertEqual(self.client.get('/core/learning',headers={'Authorization':'Bearer bob'}).json()['learning']['seen'],0)
            saved=self.client.put('/preparation-settings',headers=AUTH,json={'expected_version':3,'target_role':'Developer','daily_minutes':5})
            self.assertNotIn('core_checkpoint',saved.json()['settings'])
            self.assertTrue(self.client.put('/placement-research',headers=AUTH,json={
                'action':'respond','expected_version':4,'response':{'plan':'free','company':'general'}}).is_success)
            summary=self.client.get('/dashboard-summary',headers=AUTH).json()
            self.assertNotIn('core_checkpoint',summary['settings'])
            self.assertEqual(summary['core_learning']['due'],3)
            result=self.client.get('/core',headers=AUTH).json()
            self.assertEqual(len(result['history']),2)
            self.assertEqual(result['learning']['items']['sql-1']['attempts'],1)
            self.assertEqual(len(result['learning']['recommended']),3)
            self.assertFalse(self.db.rows.get('ai_calls'))
