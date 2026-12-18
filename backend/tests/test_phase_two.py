from datetime import datetime, timedelta, timezone
import unittest
import test_milestone as fixture
from student_pilot import summarize


class PhaseTwoTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def save(self, version=0, **fields):
        return self.client.put('/preparation-settings', headers=fixture.AUTH, json={
            'expected_version': version, 'target_role': 'Backend', **fields})

    def test_schedule_survives_old_client_and_voluntary_exit(self):
        first = self.save(interview_date='2028-02-29', daily_minutes=25, pilot=True).json()['settings']
        self.assertTrue(first['pilot_since'])
        self.assertEqual(self.save(0, pilot=False).status_code, 409)
        second = self.save(1, target_role='Data').json()['settings']
        self.assertEqual(second['pilot_since'], first['pilot_since'])
        self.assertEqual(second['daily_minutes'], 25)
        self.assertEqual(second['interview_date'], '2028-02-29')
        third = self.save(2, pilot=False, interview_date=None).json()['settings']
        self.assertNotIn('pilot_since', third)
        self.assertIsNone(third['interview_date'])

    def test_invalid_schedule_and_pilot_permission(self):
        for fields in [dict(interview_date='2027-02-29'),dict(interview_date=0),dict(daily_minutes=9),dict(pilot='true')]:
            self.assertEqual(self.save(**fields).status_code, 422)
        self.assertEqual(self.client.get('/admin/student-pilot', headers=fixture.AUTH).status_code, 403)

    def test_dashboard_limits_activity_to_current_owner(self):
        stamp = datetime.now(timezone.utc).isoformat()
        self.db.rows['pilot_events'] = [
            dict(user_id=user,kind=kind,occurred_at=stamp,resource_key='private')
            for user,kind in [(fixture.USER,'page_view'),(fixture.USER,'answer_retried'),(fixture.OTHER,'job_saved')]]
        result = self.client.get('/dashboard-summary',headers=fixture.AUTH).json()
        self.assertEqual(result['recent_activity'],[dict(kind='answer_retried',occurred_at=stamp)])

    def test_job_match_cannot_use_another_students_resume(self):
        self.db.rows['resumes'] = [dict(id=key,user_id=user,parsed_data={},uploaded_at='2026-12-01')
            for key,user in [(fixture.PLAN,fixture.USER),(fixture.SESSION,fixture.OTHER)]]
        result = self.client.post('/match-jd',headers=fixture.AUTH,json={
            'job_description':'Example','resume_id':fixture.SESSION})
        self.assertEqual(result.status_code,404)

    def test_pilot_window_counts_reports_and_repeat_use(self):
        now = datetime.now(timezone.utc)
        start = now - timedelta(days=29)
        def event(day,kind):
            return dict(user_id='a',feature='interview',kind=kind,occurred_at=(start+timedelta(days=day)).isoformat())
        sessions = [dict(user_id='a',created_at=start.isoformat(),completed=done,score=score)
                    for done,score in [(False,None),(True,None),(True,0)]]
        sessions.append(dict(user_id='b',created_at=now.isoformat(),completed=False,score=None))
        metrics = summarize({'a':start,'b':now},sessions,[
            event(-1,'interview_completed'),event(0,'page_view'),event(1,'interview_completed'),
            event(4,'answer_retried'),event(28,'answer_retried')],now)
        self.assertEqual([metrics[k] for k in ('started','eligible','open_after_day','awaiting_report','reports','retry_users')],
                         [4,3,1,1,1,1])
        self.assertEqual((metrics['day_eligible'],metrics['day_active']), (1,0))
        self.assertEqual((metrics['week_eligible'],metrics['week_active']), (1,0))
        self.assertEqual(metrics['features'],[dict(feature='interview',actions=2,students=1,repeat=1)])
