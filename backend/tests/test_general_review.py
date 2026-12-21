"""Independent expected results for every General placement item."""
from math import gcd, lcm
import unittest

from adaptive_learning import BANK
from placement_mocks import TRACKS


class GeneralReview(unittest.TestCase):
    def test_general_answer_and_content_contract(self):
        expected = {
            'rates':[84//7,48*45//60,90*10//6,5*8//10,6*3//(6+3),90//30,144//12,
                     120//(60//30+60//60),6*(10-4)//4,8*30//(10-8)],
            'reason':[2,7+5*4,len(range(2,12,3)),4,4+7*3,18-6+1,10,3*2**4-1,
                      abs(20*6-(3*30+20//2)),100//lcm(12,18)],
            'charts':[31-19,90*100//360,500-sum([85,110,90,95]),48//gcd(48,36),55-32*100//80,
                      300*100//120,45*360//180,80+30+45-25-39+5,500*120*80//10000,800*60*15//40000],
            'arrays':[11,25,'Sorted order','Move the left pointer right','P[6] − P[2]',
                      'Θ(log n)','Subtract a[3] and add a[7]','Stability',max([-5,-2,-8]),4],
            'sql':['WHERE','Unique and non-null','mentor IS NULL','LEFT JOIN',2,
                   'HAVING COUNT(*) > 4','Atomicity','More storage and write work',2*3,'1, 1, 3']
        }
        self.assertEqual(set(expected),set(TRACKS['general'][1]))
        reviewed=set()
        for topic, answers in expected.items():
            for i, result in enumerate(answers,1):
                key=f'{topic}-{i}'
                row=BANK[key]
                reviewed.add(key)
                self.assertEqual(row['options'][row['answer']].replace('−','-'),str(result).replace('−','-'),key)
                self.assertEqual(len(set(row['options'])),4,key)
                self.assertTrue(row['explanation'].strip(),key)
        self.assertEqual(reviewed,{key for key,row in BANK.items() if row['topic'] in expected})
