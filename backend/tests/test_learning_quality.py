import json
from pathlib import Path
from datetime import datetime, timezone
from unittest import TestCase
from uuid import uuid4

from adaptive_learning import BANK, TOPICS
from core_practice import reference, PUBLIC
from placement_mocks import build, report, TRACKS
import test_milestone as fixture


class LearningQuality(TestCase):
    def test_legacy_catalog_unchanged(self):
        for source in ('core_bank_v1','core_extension','core_placement'):
            original=json.loads((Path(__file__).parents[1]/(source+'.json')).read_text(encoding='utf8'))
            for topic,data in original.items():
                self.assertEqual(TOPICS[topic],data)
                for item in data['items']:
                    for field,value in item.items():
                        self.assertEqual(BANK[item['id']][field], value)

    def test_option_feedback_is_complete_and_private_until_review(self):
        topics=set(TRACKS['general'][1])|{'verbal','complexity','dbms','percent'}
        self.assertEqual(len(PUBLIC),len(BANK))
        for row in PUBLIC:
            self.assertEqual(set(row),{'id','concept','prompt','options','topic','difficulty'})
            if row['topic'] not in topics:
                continue
            answer=reference(row['id'])
            reasons=answer['reasons']
            self.assertEqual(len(reasons),4)
            self.assertIsNone(reasons[answer['answer']])
            self.assertEqual(len({s for s in reasons if s and len(s)>12}),3,row['id'])

    def test_numeric_and_concept_keys(self):
        expected={
            'complexity':[37,(64).bit_length()-1,8*5,'Θ(1)',sum(range(11)),sum(2**i for i in range(6)),
                          6+9-1,(31).bit_length(),16*5,sum(2**i for i in range(5))],
            'percent':[80//4,'25%','₹680','75%','₹600',30-20,'₹720','80%','25%',28-12],
            'verbal':['has','because','Check the report','Mitigate','90% of the tested phones passed',
                      'Mira told Nila that Nila had won.','Wednesday','However',
                      'Anyone permitted to book is verified','A team without a demo was not shortlisted'],
            'dbms':['Atomicity','Durability',70,'It is not minimal','Dirty read','A nonrepeatable read occurred',
                    10+5,'Deadlock','AD','A cycle, so no conflict-equivalent serial order']}
        for topic,values in expected.items():
            for i,value in enumerate(values,1):
                row=BANK[f'{topic}-{i}']
                self.assertEqual(row['options'][row['answer']],str(value),row['id'])

    def test_mixed_mock_does_not_change_general_blueprint(self):
        self.assertEqual(TRACKS['general'][1],['rates','reason','charts','arrays','sql'])
        mock=build('mixed',[],datetime.now(timezone.utc))
        self.assertNotIn('solutions',mock)
        solutions=report(mock)['solutions']
        self.assertEqual(sum('reasons' in row for row in solutions),8)

    def test_question_report_does_not_modify_progress(self):
        fixture.MilestoneTests.setUp(self)
        body=dict(id=str(uuid4()),feature='core',category='problem',message='[Core v1 · sql-1] Unclear wording')
        for _ in range(2):
            self.assertTrue(self.client.post('/feedback',headers=fixture.AUTH,json=body).json()['success'])
        self.assertEqual(len(self.db.rows['user_reports']),1)
        self.assertFalse(self.db.rows.get('preparation_settings'))
        self.assertEqual(self.client.get('/feedback',headers={'Authorization':'Bearer bob'}).json()['reports'],[])
