import unittest
from unittest.mock import Mock, patch
from monitor_release import probe, collect


class MonitorTests(unittest.TestCase):
    def setUp(self):
        output = patch('builtins.print')
        output.start()
        self.addCleanup(output.stop)

    def test_failed_start_does_not_repeat_wake(self):
        def check(label):
            self.assertNotEqual(label, 'Database readiness')
            return label, label!='API liveness', 1, 1, 200
        rows = collect(check)
        self.assertEqual(rows[1][-1], 'blocked')
        self.assertIn('Guest practice', [r[0] for r in rows])

    def test_slow_down_and_recover(self):
        fetch = Mock(side_effect=[(429, {'Retry-After':'91'}, b''), (200, {}, b'{"ready":true}')])
        sleep = Mock()
        self.assertTrue(probe('Database readiness',fetch,sleep)[1])
        sleep.assert_called_once_with(91)

    def test_no_retry_beyond_budget_or_bad_shape(self):
        for reply in [(429,{'Retry-After':'650'},b''),(200,{},b'{}'),(200,{},b'bad json'),(403,{},b'')]:
            sleep = Mock()
            self.assertFalse(probe('Database readiness',Mock(return_value=reply),sleep)[1])
            sleep.assert_not_called()
