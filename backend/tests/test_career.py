import unittest
from math import ceil
from statistics import median, mean
from unittest.mock import patch

from fastapi import HTTPException
import test_milestone as fixture
from test_milestone import AUTH, main
from adaptive_learning import BANK
from coding_lab import assess, Solution, TASKS, PATHS, EXTRA

SOLUTIONS = {
    'even':'s=0\nfor x in values:\n if x%2==0: s+=x\nreturn s',
    'balance':'s=0\ni=0\nfor x in values:\n i+=1\n s+=x\n if s<0: return i\nreturn 0',
    'spread':'seen=0\nlo=0\nhi=0\nfor x in values:\n if seen==0:\n  lo=x\n  hi=x\n seen=1\n if x>hi: hi=x\n if x<lo: lo=x\nreturn hi-lo',
    'latest':'n=-1\nfor x in values:\n if x>=0: n=x\nreturn n',
    'invalid':'n=0\nfor x in values:\n if x<100: n+=1\n elif x>599: n+=1\nreturn n',
    'switches':'n=0\nprev=-1\nfor x in values:\n if prev!=-1:\n  if x!=prev: n+=1\n prev=x\nreturn n',
    'tracing': 's=0\nfor x in values:\n if x>0: s+=x\nreturn s',
    'arrays': 's=0\ni=0\nfor x in values:\n if i:\n  if x>prev: s+=1\n prev=x\n i+=1\nreturn s',
    'capacity': 'q=0\nb=0\nfor x in values:\n q+=x\n if q<0: q=0\n if q>b: b=q\nreturn b',
    'metrics': 'n=0\nfor x in values:\n if 1<=x<=5: n+=1\nreturn n',
    'sql': 'n=0\ns=0\nfor x in values:\n if x>=0:\n  n+=1\n  s+=x\nif n: return s//n\nreturn 0',
    'python': 's=0\nn=0\nfor x in values: s+=x\nfor x in values:\n if x*len(values)>s: n+=1\nreturn n',
    'testing': 'n=0\nfor x in values:\n if x>=500: n+=1\nreturn n',
    'practice': 'n=0\nfor x in values:\n n+=1\n if x==0: return n\nreturn 0',
    'systems': 'n=0\nb=0\nfor x in values:\n if x==0: n+=1\n else: n=0\n if n>b: b=n\nreturn b',
}


class CareerTests(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def test_worked_keys(self):
        flag = False
        count = 0
        for x in [3,4,6,9,10]:
            if x%2 == 0:
                flag = not flag
            count += flag
        values = [3,-5,4,1]
        expected = {
            'tracing':[sum([3,0,4],2),1 if 8>5 else 2,sum(x>=0 for x in [2,-3,0,4,-1]),
                       sum(x%2 for x in [1,2,5,8,9]),max(0,-9,-2,-5),sum([4,2,0,7][:2]),
                       3*(2+3),sum(range(4)),count,sum(sum(values[:i+1]) for i in range(4))],
            'metrics':[mean([20,40,90]),median([2,50,4,8]),3600/240,mean([4,2,0]),
                       mean([80]*10+[60]*30),500/20,1200/16,mean([2,11,5]),2*ceil(.9*12),8+18],
            'testing':[sum(18<=x<=60 for x in [17,18,59,60,61]),3*2,1+3,4500/60,12+20-5,
                       (3*4-1)*2,sum(x>=500 for x in [498,499,500,501,600]),800/80,
                       round(100*(1-.8**2)),3600/45],
            'capacity':[450/15,12+25+8,max(12,25,8),128*32/1024,ceil(161/40),
                        (50-38)*10,ceil(90/(20*.75)),.8*5+.2*55,100-80+80/4,3+6*5],
        }
        for topic, answers in expected.items():
            for i,answer in enumerate(answers,1):
                q=BANK[f'{topic}-{i}']
                self.assertEqual(float(q['options'][q['answer']]),answer,q['id'])

    def test_all_paths_and_exercises(self):
        self.assertEqual(set(TASKS),set(SOLUTIONS))
        self.assertCountEqual([k for _,steps in PATHS.values() for k in steps]+sum(EXTRA.values(),[]),TASKS.keys())
        for key,source in SOLUTIONS.items():
            if key not in sum(EXTRA.values(),[]):
                self.assertIn(key+'-1',BANK)
            result=assess(key,Solution(source=source,submit=True))
            self.assertTrue(result['passed'],(key,result))
            self.assertEqual(len(result['results']),6)
            self.assertFalse(assess(key,Solution(source='return 0',submit=True))['passed'])

    def test_limits_and_feedback(self):
        for source in ['while True: pass','return values[0]', 'return len([])', 'return x',
                       'return 1//0','return 3**4', 'return', 'return "test"', 'values=1',
                       'if :', 'return 999999*999999*999999',
                       ''.join(' '*i+'for x in values:\n' for i in range(9))+'         a=1\nreturn 0']:
            with self.subTest(source=source), self.assertRaises(HTTPException) as error:
                assess('tracing',Solution(source=source,submit=True))
            self.assertEqual(error.exception.status_code,422)

    def test_progress_is_private_and_idempotent(self):
        path='/core/labs/metrics'
        payload=dict(source=SOLUTIONS['metrics'],submit=True)
        self.assertEqual(self.client.post(path,json=payload).status_code,401)
        self.assertEqual(self.client.put('/core/path/data').status_code,401)
        self.assertEqual(self.client.put('/core/path/unknown',headers=AUTH).status_code,404)
        self.assertEqual(self.client.post(path,json={**payload,'passed':True},headers=AUTH).status_code,422)
        run=self.client.post(path,json={**payload,'submit':False},headers=AUTH).json()
        self.assertFalse(run['passed'])
        self.assertEqual(len(run['results']),2)
        self.assertFalse(self.db.rows.get('preparation_settings'))
        self.assertTrue(self.client.put('/core/path/data',headers=AUTH).is_success)
        with patch.object(main,'gemini_client',None):
            for _ in range(2):
                self.assertTrue(self.client.post(path,json=payload,headers=AUTH).json()['passed'])
        self.assertNotIn(payload['source'],str(self.db.rows))
        goal=self.client.put('/preparation-settings',json={'expected_version':2,'target_role':'QA'},headers=AUTH)
        self.assertNotIn('core_passed',goal.json()['settings'])
        catalog=self.client.get('/core',headers=AUTH).json()['curriculum']
        self.assertEqual(catalog['passed'],['metrics'])
        self.assertEqual(catalog['selected'],'data')
        self.assertFalse(self.client.get('/core',headers={'Authorization':'Bearer bob'}).json()['curriculum']['passed'])
        self.assertFalse(self.db.rows.get('ai_calls'))
