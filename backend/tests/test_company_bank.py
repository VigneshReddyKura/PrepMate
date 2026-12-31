"""Checks on the built company question bank."""
import json
import subprocess
import sys
import unittest
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

from adaptive_learning import AREAS, BANK, TOPICS, plan

ROOT = Path(__file__).parents[1]
COMPANY = json.loads((ROOT/'core_company.json').read_text(encoding='utf8'))
ITEMS = [q for topic in COMPANY.values() for q in topic['items']]


class CompanyBank(unittest.TestCase):
    @unittest.skipIf(sys.version_info < (3, 12), 'The authoring kit needs Python 3.12')
    def test_every_answer_still_passes_its_independent_check(self):
        # The build recalculates each answer and stops at the first mismatch.
        code = ("import sys; sys.path.insert(0, 'question_source'); import build; "
                "sys.stdout.reconfigure(encoding='utf8'); sys.stdout.write(build.render(build.collect()))")
        done = subprocess.run([sys.executable, '-c', code], cwd=ROOT, capture_output=True, timeout=120)
        self.assertEqual(done.returncode, 0, done.stderr.decode('utf8', 'replace')[-2000:])
        self.assertEqual(json.loads(done.stdout.decode('utf8')), COMPANY, 'Run python question_source/build.py')

    def test_content_contract(self):
        self.assertGreaterEqual(len(BANK), 1000)
        self.assertEqual(len({q['prompt'] for q in BANK.values()}), len(BANK))
        for q in ITEMS:
            self.assertEqual(len(set(q['options'])), 4, q['id'])
            self.assertIsNone(q['reasons'][q['answer']], q['id'])
            self.assertEqual(sum(bool(r) and len(r) >= 8 for r in q['reasons']), 3, q['id'])
            self.assertGreater(len(q['explanation']), 30, q['id'])
            self.assertLessEqual(len(q['id']), 40)

    def test_answers_cannot_be_guessed_from_position_or_length(self):
        for count in Counter(q['answer'] for q in ITEMS).values():
            self.assertTrue(.2 < count/len(ITEMS) < .3)
        longest = sum(max(range(4), key=lambda i: len(q['options'][i])) == q['answer'] for q in ITEMS)
        self.assertLess(longest/len(ITEMS), .4)

    def test_ids_follow_topic_order(self):
        # Saved answers refer to these ids, so items may only be appended.
        for key, topic in COMPANY.items():
            self.assertEqual([q['id'] for q in topic['items']], [f'{key}-{i}' for i in range(1, len(topic['items'])+1)])

    def test_every_topic_has_an_area(self):
        self.assertEqual(AREAS.keys(), TOPICS.keys())
        self.assertEqual(set(AREAS.values()), {'Quantitative', 'Logical reasoning', 'Verbal ability', 'Technical'})
        per_area = Counter(AREAS[q['topic']] for q in BANK.values())
        self.assertTrue(all(n >= 180 for n in per_area.values()), per_area)

    def test_a_first_set_mixes_areas_on_any_day(self):
        for day in range(len(TOPICS)):
            first = plan({}, datetime(2026, 12, 31, tzinfo=timezone.utc)+timedelta(days=day))
            for key in ('diagnostic', 'recommended'):
                self.assertGreaterEqual(len({AREAS[BANK[i]['topic']] for i in first[key]}), 3, (day, first[key]))
