import unittest
from datetime import datetime, timezone, timedelta
from math import comb, factorial, lcm
from unittest.mock import patch

import test_milestone as fixture
from test_milestone import AUTH
from placement_mocks import TRACKS, BANK, build

NOW = datetime(2026,12,20,tzinfo=timezone.utc)


class MockTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)
        self.root='/core/mocks'
        self.start=self.root+'/start/tcs'

    def test_keys(self):
        expected={
            'rates':[84/7,48*45/60,90/6*10,5*8/10,1/(1/6+1/3),90/(12+18),144/(15-3),
                     120/(60/30+60/60),6*(10-4)/4,8*.5/(10-8)*60],
            'reason':[['Isha','Mira','Dev'].index('Mira')+1,7+5*4,len(range(2,12,3)),
                      abs(6+4j-6),4+7*3,18-6+1,next(x for x in range(30) if 3*x+10==2*(x+10)),
                      3*2**4-1,abs(20*6-3*30-20*.5),100//lcm(12,18)],
            'sets':[len(set([4,4,8,2,8,9])),len({1,2,4,7}&{2,3,4}),50-17,len({1,3,5,7,9}-{3,7,8}),
                    24+18-9,15+17-12,60-35-28+14,sum(i%3==0 and i%5!=0 for i in range(1,31)),
                    20+18+16-5-6-4+2,10+8+6-3*3],
            'charts':[31-19,9000/360,500-85-110-90-95,48/12,55-3200/80,300/1.2,
                      45/180*360,80+30+45-25-39+5,500*1.2*.8,800*.6*.25*.15],
            'bits':[0b1011,2**6,2**8-1,bin(22).count('1'),13&7,18|9,14^11,77>>3,(179<<2)&255,
                    int.from_bytes(bytes([234]),'big',signed=True)],
            'counting':[4*3,3**2,len(range(4,7)),comb(5,2),comb(6,3),8*7,comb(4,2),
                        (1-.5**3)*100,factorial(5)/4,comb(7,3)],
        }
        for topic,answers in expected.items():
            for i, answer in enumerate(answers,1):
                q=BANK[f'{topic}-{i}']
                self.assertAlmostEqual(float(q['options'][q['answer']]),answer,msg=q['id'])

    def test_blueprints(self):
        for track in TRACKS:
            first=build(track,[],NOW)
            second=build(track,[first],NOW)
            self.assertFalse(set(first['questions']) & set(second['questions']))
            self.assertEqual(len(set(first['questions'])),10)
            self.assertCountEqual([BANK[k]['difficulty'] for k in first['questions']],
                                  ['Foundation']*5+['Intermediate']*3+['Challenge']*2)

    def test_resume_isolation_and_expiry(self):
        self.assertEqual(self.client.post(self.start).status_code,401)
        with patch('placement_mocks.clock',return_value=NOW):
            active=self.client.post(self.start,headers=AUTH).json()['mocks']['active']
            self.assertEqual(self.client.post(self.start,headers=AUTH).json()['mocks']['active'],active)
            self.assertNotIn('solutions',active)
            path=self.root+'/'+active['id']
            correct=BANK[active['questions'][0]]['answer']
            payload={'index':0,'choice':correct}
            bob={'Authorization':'Bearer bob'}
            self.assertEqual(self.client.put(path+'/answer',headers=bob,json=payload).status_code,404)
            self.assertEqual(self.client.get(path,headers=AUTH).status_code,404)
            self.assertEqual(self.client.put(path+'/answer',headers=AUTH,json={'index':10,'choice':0}).status_code,422)
            self.assertTrue(self.client.put(path+'/answer',headers=AUTH,json=payload).is_success)
            saved=self.client.put('/preparation-settings',headers=AUTH,json={'expected_version':2,'target_role':'QA'})
            self.assertNotIn('mock_active',saved.json()['settings'])
            self.assertEqual(self.client.get('/core',headers=AUTH).json()['mocks']['active']['choices'][0],correct)
        with patch('placement_mocks.clock',return_value=NOW+timedelta(seconds=600)):
            late=self.client.put(path+'/answer',headers=AUTH,json={'index':0,'choice':(correct+1)%4}).json()['result']
            self.assertEqual((late['score'],late['elapsed'],late['answered'],late['expired']),(1,600,1,True))
            self.assertEqual(self.client.post(path+'/finish',headers=AUTH).json()['result'],late)
            self.assertEqual(self.client.get(path,headers=bob).status_code,404)
            self.assertEqual(len(self.client.get(self.root,headers=AUTH).json()['mocks']['history']),1)
            self.assertFalse(self.db.rows.get('ai_calls'))

    def test_history_bound_and_review(self):
        with patch('placement_mocks.LIMIT',1):
            for _ in range(2):
                active=self.client.post(self.start,headers=AUTH).json()['mocks']['active']
                path=self.root+'/'+active['id']
                result=self.client.post(path+'/finish',headers=AUTH).json()
                self.assertEqual(len(result['mocks']['history']),1)
                self.assertEqual(result['result']['score'],0)
                self.assertEqual(self.client.get(path,headers=AUTH).json()['result'],result['result'])
            self.assertNotIn('mock_history',self.client.get('/preparation-settings',headers=AUTH).json()['settings'])
