import unittest
from datetime import datetime, timedelta, timezone

import test_milestone as fixture
from adaptive_learning import BANK
from mistakes import LOG_LIMIT, POOLS, TAGS, TRAPS, TYPES, diagnose, headline, keep, traps
from pace import advice, clean, section
from test_milestone import AUTH

NOW = datetime(2027, 1, 20, 9, tzinfo=timezone.utc)


def option(key, kind):
    return next(i for i, tags in enumerate(TAGS[key]) if kind in tags)


class Evidence:
    """Builds a quiz history one answer at a time."""
    def __init__(self):
        self.rows = []

    def add(self, day, key, choice):
        self.rows.insert(0, dict(id=str(len(self.rows)), questions=[key], choices=[choice], correct=0, completed_at=(NOW+timedelta(days=day)).isoformat()))

    def slip(self, day, key, kind='base'):
        self.add(day, key, option(key, kind))

    def right(self, day, key):
        self.add(day, key, BANK[key]['answer'])

    def found(self, day, kind='base'):
        report = diagnose({'core_history': self.rows}, NOW+timedelta(days=day))
        return next((m for m in report['items'] if m['key'] == kind), None), report


class MistakeTypes(unittest.TestCase):
    def test_labels_cover_the_bank_and_never_touch_the_right_answer(self):
        for key, q in BANK.items():
            self.assertEqual(len(TAGS[key]), len(q['options']))
            self.assertEqual(TAGS[key][q['answer']], ())
            self.assertLessEqual({k for tags in TAGS[key] for k in tags}, TYPES.keys())
        # A drill uses five questions, and a fix needs new ones on another day.
        for kind, pool in POOLS.items():
            self.assertGreaterEqual(len(pool), 12, kind)
        self.assertGreater(sum(bool(t) for t in TRAPS.values()), 650)

    def test_known_reasons_get_the_right_name(self):
        wanted = {
            'This divides the profit by the selling price. Profit percentage uses cost price.': ('base',),
            'The simple average is wrong because the bus spends longer at the lower speed.': ('average',),
            'The second discount applies to the reduced price, so the rates cannot simply be added.': ('compound',),
            'This includes one extra term.': ('count',),
            'The loop includes 5.': ('loops',),
            'This is the HCF. You need a time that all three intervals divide.': ('operation',),
            # Left without a name on purpose: a slip in arithmetic is not a habit we can describe.
            'Recheck the prime factorisation.': (),
            'In this code, “tree” means the road.': (),
        }
        found = {}
        for key, q in BANK.items():
            for i, reason in enumerate(q.get('reasons') or []):
                if reason in wanted and i != q['answer']:
                    found[reason] = TAGS[key][i]
        self.assertEqual(found, wanted)

    def test_lessons_are_complete(self):
        for kind, parts in TYPES.items():
            self.assertEqual(len(parts), 4, kind)
            for text in parts:
                self.assertGreater(len(text), 10)
            self.assertTrue(parts[3].endswith('?'), kind)


class Diagnosis(unittest.TestCase):
    def setUp(self):
        self.pool = POOLS['base']
        self.log = Evidence()

    def test_one_slip_is_not_a_habit_and_neither_is_repeating_one_question(self):
        self.log.slip(0, self.pool[0])
        item, report = self.log.found(0)
        self.assertIsNone(item)
        self.assertGreaterEqual(report['once'], 1)
        self.log.slip(0, self.pool[0])
        self.assertIsNone(self.log.found(0)[0])

    def test_counts_only_questions_where_the_trap_was_offered(self):
        other = next(k for k in BANK if 'base' not in TRAPS[k])
        for key in self.pool[4:6]:
            self.log.right(-1, key)
        for key in self.pool[:4]:
            self.log.slip(0, key)
        self.log.right(0, other)
        item, report = self.log.found(0)
        self.assertEqual((item['slips'], item['chances']), (4, 6))
        self.assertEqual(report['answers'], 7)
        self.assertEqual(headline(report)['key'], report['items'][0]['key'])

    def test_fixed_needs_new_questions_on_a_later_day(self):
        for key in self.pool[:2]:
            self.log.slip(0, key)
        self.assertEqual(self.log.found(0)[0]['status'], 'open')
        # Repeating the missed questions proves memory, not a fix.
        for key in self.pool[:2]*3:
            self.log.right(3, key)
        self.assertEqual(self.log.found(3)[0]['status'], 'open')
        # Three new ones on the same day show progress only.
        fresh = Evidence()
        for key in self.pool[:2]:
            fresh.slip(0, key)
        for key in self.pool[2:5]:
            fresh.right(0, key)
        item = fresh.found(0)[0]
        self.assertEqual((item['status'], item['passes'], item['checking']), ('improving', 3, False))
        self.assertIsNone(headline(dict(items=[item])))
        # One more new question, two days later, closes it.
        fresh.right(2, self.pool[5])
        self.assertEqual(fresh.found(2)[0]['status'], 'fixed')
        # A later slip opens it again and says that it came back.
        fresh.slip(5, self.pool[6])
        item = fresh.found(5)[0]
        self.assertEqual((item['status'], item['returned'], item['passes']), ('open', True, 0))

    def test_avoiding_the_trap_with_another_wrong_answer_is_not_a_pass(self):
        for key in self.pool[:2]:
            self.log.slip(0, key)
        key = next(k for k in self.pool[2:] if any(i != BANK[k]['answer'] and 'base' not in t for i, t in enumerate(TAGS[k])))
        self.log.add(3, key, next(i for i, t in enumerate(TAGS[key]) if i != BANK[key]['answer'] and 'base' not in t))
        self.assertEqual(self.log.found(3)[0]['status'], 'open')

    def test_drill_mixes_missed_and_new_then_checks_with_new_only(self):
        for key in self.pool[:3]:
            self.log.slip(0, key)
        today = self.log.found(0)[0]['drill']
        self.assertEqual(len(set(today)), 5)
        self.assertEqual(len(set(today) & set(self.pool[:3])), 2)
        later = self.log.found(2)[0]
        self.assertTrue(later['checking'])
        self.assertFalse(set(later['drill']) & set(self.pool[:3]))
        for kind, pool in POOLS.items():
            log = Evidence()
            for key in pool:
                log.slip(0, key, kind)
            item = log.found(0, kind)[0]
            self.assertEqual(len(set(item['drill'])), 5, kind)   # still full when every question was just used
            self.assertEqual(item['unseen'], 0)

    def test_old_answers_are_kept_when_history_rolls_over(self):
        for key in self.pool[:2]:
            self.log.slip(0, key)
        kept = keep({}, self.log.rows, 'completed_at')
        item = next(m for m in diagnose({'mistake_log': kept}, NOW)['items'] if m['key'] == 'base')
        self.assertEqual(item['slips'], 2)
        rows = [dict(questions=[self.pool[0]], choices=[0], completed_at=(NOW+timedelta(minutes=i)).isoformat()) for i in range(LOG_LIMIT+50)]
        kept = keep({'mistake_log': kept}, rows, 'completed_at')
        self.assertEqual(len(kept), LOG_LIMIT)
        self.assertEqual(kept[-1][0], rows[-1]['completed_at'])

    def test_skipped_mock_questions_are_not_mistakes(self):
        row = dict(questions=self.pool[:3], choices=[None]*3, completed=NOW.isoformat())
        self.assertEqual(diagnose({'mock_history': [row]}, NOW), dict(items=[], once=0, answers=0))


class Pace(unittest.TestCase):
    def setUp(self):
        self.ids = [k for k, q in BANK.items() if q['difficulty'] == 'Foundation'][:10]
        self.right = [BANK[k]['answer'] for k in self.ids]

    def made(self, choices, seconds, limit=600, elapsed=600):
        return section(self.ids, choices, seconds, limit, elapsed, BANK)

    def test_names_the_slow_question_and_the_easy_ones_left(self):
        choices = self.right[:7]+[None]*3
        choices[2] = (choices[2]+1) % 4
        found = self.made(choices, [40, 40, 245, 40, 40, 40, 40, 0, 0, 5])
        self.assertEqual((found['slow'][0]['number'], found['slow'][0]['seconds'], found['easy'], found['unopened']), (3, 245, [8, 9, 10], 2))
        text = advice(found)[0]
        self.assertIn('You spent 4 min 05 s on question 3 and got it wrong, and left 3 easy questions unanswered (Qs 8, 9 and 10).', text)

    def test_no_times_means_no_advice(self):
        self.assertIsNone(self.made(self.right, [None]*10))
        self.assertEqual(advice(None), [])

    def test_steady_work_gets_no_invented_problem(self):
        self.assertEqual(advice(self.made(self.right, [55]*10, elapsed=560)), [])

    def test_times_only_grow_and_never_exceed_the_clock(self):
        self.assertEqual(clean([None, 50], {0: 9999, 1: 20, 7: 5}, 600), [600, 50])
        found = self.made(self.right, [600]*10, elapsed=300)
        self.assertLessEqual(sum(found['seconds']), 300)

    def test_rushed_wrong_answers(self):
        wrong = [(c+1) % 4 for c in self.right]
        self.assertIn('10 seconds or less', advice(self.made(wrong, [5]*10, elapsed=55))[-1])


class Routes(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def submit(self, number, **extra):
        keys = POOLS['base'][:2]
        body = dict(id=f'00000000-0000-4000-8000-00000000000{number}', version=1, questions=keys, choices=[option(k, 'base') for k in keys], **extra)
        return self.client.post('/core/attempts', json=body, headers=AUTH)

    def test_quiz_reports_mistakes_and_times(self):
        first = self.submit(1, seconds=[30, 200]).json()
        self.assertEqual(first['result']['seconds'], [30, 200])
        self.assertIn('base', [m['key'] for m in first['mistakes']['items']])
        self.assertEqual(first['result']['solutions'][0]['traps'], traps(POOLS['base'][0]))
        # Sending the same answers again is harmless even if the clock moved on.
        self.assertEqual(self.submit(1, seconds=[30, 260]).json()['result'], first['result'])
        # Older pages send no times.
        self.assertNotIn('seconds', self.submit(2).json()['result'])
        self.assertEqual(self.submit(3, seconds=[1]).status_code, 422)
        self.assertEqual(self.submit(4, seconds=[1, 99999]).status_code, 422)
        page = self.client.get('/core', headers=AUTH).json()
        self.assertTrue(page['timing'])
        self.assertIn('base', [m['key'] for m in page['mistakes']['items']])
        self.assertNotIn('traps', page['questions'][0])

    def test_settings_form_never_sees_or_clears_practice_state(self):
        self.submit(1)
        row = fixture.main.supabase.rows['preparation_settings'][0]
        row['settings'].update(mistake_log=[['x', 'y', 1]], code_history=[{'id': 1}], code_active={'id': 2})
        shown = self.client.get('/preparation-settings', headers=AUTH).json()['settings']
        self.assertFalse({'mistake_log', 'code_history', 'code_active', 'core_history'} & shown.keys())
        saved = self.client.put('/preparation-settings', headers=AUTH, json={
            'expected_version': row['version'], 'status': 'complete', 'stage': 'practising', 'resume_status': 'have', 'target_role': 'Developer'})
        self.assertEqual(saved.status_code, 200, saved.text)
        kept = fixture.main.supabase.rows['preparation_settings'][0]['settings']
        self.assertEqual((kept['mistake_log'], kept['code_history'], kept['code_active']), ([['x', 'y', 1]], [{'id': 1}], {'id': 2}))
