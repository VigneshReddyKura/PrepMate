import os
import unittest
from datetime import datetime, timezone, timedelta
from unittest.mock import patch, Mock
from types import SimpleNamespace
from uuid import uuid4

from fastapi import HTTPException
import test_milestone as fixture
from test_milestone import USER, OTHER, AUTH
from core_pilot import summarize, record, metric, view, aggregate

ADMIN={'Authorization':'Bearer bob'}
ROOT='/core-pilot'
OWNER='/admin'+ROOT
NOW=datetime(2026,12,20,tzinfo=timezone.utc)
DAY=timedelta(days=1)


class ControlledTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)
        env=patch.dict(os.environ,PREPMATE_ADMIN_USER_IDS=OTHER)
        env.start()
        self.addCleanup(env.stop)

    def command(self,action,revision='',capacity=30):
        return self.client.post(OWNER,json=dict(action=action,revision=revision,capacity=capacity),headers=ADMIN)

    def join(self,token,agree=True):
        return self.client.post(ROOT+'/join',headers=AUTH,json={'code':token,'agree':agree,'consent':'core-1'})

    def prepare(self,capacity=30):
        data=self.command('prepare',capacity=capacity).json()
        self.assertEqual(len(set(data['codes'])),capacity)
        status=self.command('open',data['status']['revision']).json()['status']
        return data['codes'],status

    def test_invitation_only(self):
        self.assertEqual(self.client.get(ROOT).status_code,401)
        self.assertEqual(self.client.get(OWNER,headers=AUTH).status_code,403)
        self.assertEqual(self.client.get(OWNER+'/results',headers=AUTH).status_code,403)
        for size in [29,51]:
            self.assertEqual(self.command('prepare',capacity=size).status_code,422)
        data=self.command('prepare').json()
        self.assertEqual(self.command('prepare').status_code,409)
        code=data['codes'][0]
        self.assertNotIn(code,str(self.db.rows))
        self.assertEqual(self.join(code).status_code,400)
        self.assertEqual(self.join(code,False).status_code,422)
        self.assertEqual(self.command('open','stale').status_code,409)
        status=self.command('open',data['status']['revision']).json()['status']
        self.assertEqual(self.command('replace',status['revision']).status_code,409)
        paused=self.command('pause',status['revision']).json()['status']
        self.assertEqual(self.join(code).status_code,400)
        replacement=self.command('replace',paused['revision']).json()
        self.command('open',replacement['status']['revision'])
        self.assertEqual(self.join(code).status_code,400)
        self.assertTrue(self.join(replacement['codes'][0]).is_success)
        self.assertNotIn('pilot_control',self.client.get('/preparation-settings',headers=ADMIN).json()['settings'])

    def test_preserve_work_and_withdraw(self):
        codes,status=self.prepare()
        token=codes[0]
        self.assertEqual(self.join(token).json()['member']['week'],1)
        self.assertTrue(self.join(token).is_success)
        payload={'id':str(uuid4()),'version':1,'questions':['sql-1'],'choices':[1]}
        for _ in range(2):
            self.assertTrue(self.client.post('/core/attempts',headers=AUTH,json=payload).is_success)
        for _ in range(2):
            res=self.client.post('/core/labs/even',headers=AUTH,json={'source':'s=0\nfor x in values:\n if x%2==0:s+=x\nreturn s','submit':True})
            self.assertTrue(res.json()['passed'])
        self.assertTrue(self.client.put(ROOT+'/rating',headers=AUTH,json={'useful':False}).is_success)
        saved=self.client.put('/preparation-settings',headers=AUTH,json={'target_role':'QA','expected_version':4})
        self.assertNotIn('core_pilot',saved.json()['settings'])
        student=self.client.get(ROOT,headers=AUTH).json()['member']
        self.assertFalse(student['useful'])
        self.assertEqual(student['weeks'][0],dict(quizzes=1,labs=1,mocks=0))
        self.assertNotIn('core_pilot',self.client.get('/dashboard-summary',headers=AUTH).json()['settings'])
        self.assertTrue(self.client.delete(ROOT,headers=AUTH).is_success)
        self.assertEqual(self.join(token).status_code,400)
        self.assertEqual(len(self.client.get('/core',headers=AUTH).json()['history']),1)
        self.assertFalse(self.db.rows.get('ai_calls'))

    def test_full_capacity_and_expiry(self):
        with patch('core_pilot.clock',return_value=NOW),patch.object(fixture.main.pilot,'security_slot'):
            codes,status=self.prepare(50)
            for code in codes:
                self.assertTrue(self.join(code).is_success)
                self.assertTrue(self.client.delete(ROOT,headers=AUTH).is_success)
            self.assertEqual(self.join(codes[0]).status_code,400)
            self.assertEqual(self.command('open',status['revision']).status_code,409)
        self.db.rows={}
        with patch('core_pilot.clock',return_value=NOW):
            codes,status=self.prepare()
        with patch('core_pilot.clock',return_value=NOW+7*DAY):
            self.assertEqual(self.join(codes[0]).status_code,400)
            self.assertEqual(self.command('open',status['revision']).status_code,409)

    def test_recheck_on_conflict(self):
        codes,_=self.prepare()
        import preparation_journey
        def concurrent(db,uid,current,data,version):
            db.rows['preparation_settings'][0]['settings']['pilot_control']['unused'].pop(0)
            raise HTTPException(409,'collision')
        with patch('core_pilot.write_settings',side_effect=concurrent):
            self.assertEqual(self.join(codes[0]).status_code,400)
        self.assertNotIn('core_pilot',preparation_journey.read_settings(self.db,USER))

    def test_fifty_student_report(self):
        db=Mock()
        rows=[dict(user_id=str(i),member=dict(joined=(NOW-DAY*(90 if i==49 else 28)).isoformat(),
              weeks=[dict(quizzes=int(i<30)) for _ in range(4)],
              activated=i<25,baseline=3,followup=5,useful=i<40)) for i in range(50)]
        db.table.return_value.select.return_value.eq.return_value.limit.return_value.execute.return_value.data=rows
        db.rpc.side_effect=lambda _,p:SimpleNamespace(execute=lambda:SimpleNamespace(data=p['uid']=='48'))
        report=aggregate(db,{'id':'abc'},NOW)
        self.assertEqual(report['enrolled'],48)
        self.assertEqual(report['weeks'][1],dict(count=30,total=48))
        self.assertEqual(report['activation'],dict(count=25,total=48))
        self.assertEqual(report['change'],20)
        self.assertNotIn('user_id',str(report))

    def test_paired_and_mature_windows(self):
        data=dict(core_pilot=dict(joined=NOW.isoformat(),weeks=[dict(mocks=0,labs=0,quizzes=0) for _ in range(4)]))
        def submit(day,score,track='general',answered=10):
            when=NOW+day*DAY
            record(data,'mocks',when,dict(track=track,answered=answered,score=score,started=when.isoformat()))
        submit(-1,10)
        submit(0,7,'tcs')
        submit(1,6,answered=9)
        submit(2,4)
        submit(3,10)
        submit(21,7)
        submit(28,9)
        members=[data['core_pilot']]*10
        self.assertEqual(view(members[0],NOW+28*DAY)['week'],5)
        self.assertEqual(members[0]['weeks'][3]['mocks'],1)
        self.assertIsNone(summarize(members,NOW+13*DAY)['weeks'][1])
        report=summarize(members,NOW+28*DAY)
        self.assertEqual(report['change'],30)
        self.assertEqual(report['paired'],dict(count=10,total=10))
        self.assertIsNone(summarize(members[:4],NOW+28*DAY)['change'])
        self.assertIsNone(metric(3,40))
        self.assertIsNone(metric(38,40))
        self.assertEqual(metric(15,40),dict(count=15,total=40))
