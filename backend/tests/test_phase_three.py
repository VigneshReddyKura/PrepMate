from datetime import datetime, timedelta, timezone
import unittest
from unittest.mock import patch
import test_milestone as fixture
from test_communication import generator, wav_bytes, TEXT
import main
from progress_insights import summarize, weekly
from interview_learning import RUBRIC_VERSION


class PhaseThreeTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def test_application_is_scoped_versioned_and_preserves_evidence(self):
        job = {'id':fixture.PLAN, 'title':'QA','company':'Example',
               'description':'Write automated tests and review evidence.'}
        original = self.client.post('/target-jobs', headers=fixture.AUTH,json=job).json()['job']
        path = '/target-jobs/'+job['id']+'/application'
        update = dict(expected_version=0, status='interview', due='2028-02-29',next_step='Rehearse')
        self.assertEqual(self.client.patch(path,headers={'Authorization':'Bearer bob'},json=update).status_code,404)
        for _ in range(2):
            saved = self.client.patch(path,headers=fixture.AUTH,json=update).json()['job']
            self.assertEqual(saved['version'],1)
            self.assertEqual(saved['document']['application']['status'],'interview')
            self.assertEqual(saved['document']['excerpts'],original['document']['excerpts'])
        for change,status in [({'due':'2027-02-29'},422),({'due':0},422),({'status':'typo'},422),
                              ({'next_step':'x'*301},422),({'status':'applied'},409)]:
            self.assertEqual(self.client.patch(path,headers=fixture.AUTH,json={**update,**change}).status_code,status)

    def test_repeated_gaps_and_latest_retry_preserve_original_score(self):
        def session(sid):
            data=fixture.assessment_data()
            data.update(rubric_version=RUBRIC_VERSION,score=68)
            data['reviews'][0]['rubric']['examples']=4
            return dict(id=sid,feedback=data,created_at='2026-12-18')
        rows=[session('a'),session('b')]
        result=summarize(rows,[])
        self.assertEqual(result['skills'][0]['name'],'Concrete examples')
        self.assertEqual(result['skills'][0]['below'],2)
        self.assertEqual(len(result['suggestions']),2)
        review=rows[0]['feedback']['reviews'][0]
        review['retries']=[{'status':'completed','assessment':{'rubric':{**review['rubric'],'examples':20}}}]
        rows[1]['feedback']['reviews'][0]['practice_task']['selected']=True
        updated=summarize(rows,[])
        self.assertEqual(updated['suggestions'],[])
        self.assertEqual(updated['scores']['interview'][-1]['score'],68)
        skill=next(s for s in updated['skills'] if s['name']=='Concrete examples')
        self.assertEqual(skill['recent'],[20,100])
        self.assertEqual(skill['below'],1)

    def test_speaking_scores_are_separate_and_keep_actionable_coaching(self):
        attempt = dict(id='voice',created_at='2026-12-15',assessment=dict(
            rubric_version='communication-v1',score=62,categories=[
                dict(label='Structure',maximum=25,points=10,improvement='Give a clear conclusion.')]))
        result=summarize([], [attempt])
        self.assertEqual(result['scores']['speaking'][0]['score'],62)
        self.assertEqual(result['skills'][0]['average'],40)
        self.assertEqual(result['skills'][0]['tip'],'Give a clear conclusion.')
        self.assertEqual(result['suggestions'],[])

    def test_empty_and_legacy_reports_are_not_zero_scores(self):
        result=summarize([{'id':'old','feedback':{'score':77}}],[{'assessment':None}])
        self.assertFalse(result['scores']['interview'])
        self.assertFalse(result['skills'])
        self.assertEqual(self.client.get('/progress-insights').status_code,401)

    def test_rolling_weeks_ignore_views_and_out_of_range_events(self):
        now=datetime.now(timezone.utc)
        events=[{'occurred_at':(now-timedelta(days=d)).isoformat(),'kind':'answer_retried'} for d in [-1,0,7,55,56]]
        events.append(dict(occurred_at=now.isoformat(),kind='page_view'))
        weeks=weekly(events,now)
        self.assertEqual([w['total'] for w in weeks],[1,0,0,0,0,0,1,1])

    def test_transcription_never_submits_an_answer(self):
        fixture.MilestoneTests.seed_interview(self,answers=0)
        path='/interviews/'+fixture.SESSION+'/transcribe'
        audio=wav_bytes()
        def send(headers=fixture.AUTH,version=0):
            return self.client.post(path,headers=headers,data={'expected_version':version},files={'audio':('test.wav',audio,'audio/wav')})
        with patch('communication_routes.transcribe_audio',return_value=(TEXT, [], {}, 22)) as transcribe:
            self.assertEqual(send({'Authorization':'Bearer bob'}).status_code,404)
            self.assertEqual(send(version=2).status_code,409)
            transcribe.assert_not_called()
            self.assertEqual(send().json()['text'],TEXT)
            row=self.db.rows['interview_sessions'][0]
            self.assertEqual(len(row['transcript']),1)
            row['completed']=True
            self.assertEqual(send().status_code,409)
            transcribe.assert_called_once()

    def test_transcription_only_uses_one_model_call(self):
        from communication_assessment import transcribe_audio
        generate=generator()
        self.assertEqual(transcribe_audio(wav_bytes(),generate,limit=15000)[0],TEXT)
        generate.assert_called_once()
