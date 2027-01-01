import unittest
from datetime import datetime, timedelta, timezone

from adaptive_learning import BANK, plan
from mistakes import TAGS, TRAPS, diagnose
from progress_insights import fixes

NOW = datetime(2026, 12, 30, 12, tzinfo=timezone.utc)


def quiz(answers, days):
    return dict(questions=[k for k, _ in answers], choices=[c for _, c in answers],
                completed_at=(NOW - timedelta(days=days)).isoformat())


def slips():
    """Two wrong answers that share a mistake type, on different questions."""
    for kind in sorted({t for traps in TRAPS.values() for t in traps}):
        found = [(k, i) for k in TAGS for i, tags in enumerate(TAGS[k]) if kind in tags]
        if len({k for k, _ in found}) >= 2:
            first = found[0]
            return kind, [first, next(x for x in found if x[0] != first[0])]


class WeakAreas(unittest.TestCase):
    def run_for(self, settings):
        return fixes(settings, plan(settings, NOW), NOW)

    def test_new_student(self):
        self.assertEqual(self.run_for({}), dict(mistake=None, open=0, fixed=0, topic=None,
                                                week=dict(quizzes=0, answers=0, correct=0)))

    def test_counts_agree_with_my_mistakes(self):
        kind, answers = slips()
        settings = {'core_history': [quiz(answers, 1)]}
        out, page = self.run_for(settings), diagnose(settings, NOW)['items']
        self.assertEqual(out['open'], len(page))
        self.assertGreaterEqual(out['open'], 1)
        self.assertEqual(out['mistake']['key'], page[0]['key'])
        self.assertIn(kind, [m['key'] for m in page])

    def test_week_covers_seven_days(self):
        keys = list(BANK)[:3]
        right = [(k, BANK[k]['answer']) for k in keys]
        wrong = [(keys[0], (BANK[keys[0]]['answer'] + 1) % 4)]
        out = self.run_for({'core_history': [quiz(right, 1), quiz(wrong, 6), quiz(right, 8)]})
        self.assertEqual(out['week'], dict(quizzes=2, answers=4, correct=3))

    def test_one_question_is_not_a_weak_topic(self):
        topic = BANK[next(iter(BANK))]['topic']
        keys = [k for k in BANK if BANK[k]['topic'] == topic][:2]
        miss = [(k, (BANK[k]['answer'] + 1) % 4) for k in keys]
        self.assertIsNone(self.run_for({'core_history': [quiz(miss[:1], 1)]})['topic'])
        found = self.run_for({'core_history': [quiz(miss, 1)]})['topic']
        self.assertEqual((found['topic'], found['accuracy'], found['seen']), (topic, 0, 2))


if __name__ == '__main__':
    unittest.main()
