from datetime import datetime, timedelta, timezone
import unittest

from readiness_history import evaluate, report

NOW = datetime(2026, 12, 21, 14, tzinfo=timezone.utc)


def run(hours, **changes):
    base = dict(created_at=(NOW-timedelta(hours=hours)).isoformat(), head_branch='main',
                event='schedule', conclusion='success', run_attempt=1)
    return {**base, **changes}


class HistoryTests(unittest.TestCase):
    def test_schedule_only(self):
        rows = [run(28), run(10), run(25), run(1), run(0, event='workflow_dispatch', conclusion='failure')]
        self.assertEqual(len(evaluate(rows, NOW)[0]), 4)
        self.assertIn('4/4', report(rows, NOW))

    def test_manual_and_branch_cannot_fill_gaps(self):
        rows = [run(0, event='workflow_dispatch'), run(1, head_branch='dev'), run(6), run(12), run(18)]
        self.assertIn('Hold invitations', report(rows, NOW))

    def test_stale_failed_pending_retried_and_missing(self):
        for bad in [run(7, conclusion=None), run(7, conclusion='failure'), run(7, run_attempt=2), run(18)]:
            self.assertEqual(len(evaluate([run(1), bad, run(20), run(35)], NOW)[0]), 1)
        self.assertEqual(evaluate([run(17)], NOW)[0], [])
        self.assertIn('Hold invitations', report([run(h) for h in (5,20,35,49)], NOW))
