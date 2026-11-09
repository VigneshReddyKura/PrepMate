"""Retention boundaries and quality-report honesty."""
import copy
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
import unittest
from evaluate_feedback import evaluate
from pilot_maintenance import maintain

class Storage:
    def __init__(self,rows):self.rows=copy.deepcopy(rows)
    def table(self,table):return Query(self,table)
class Query:
    def __init__(self,db,table):self.db,self.table,self.removing=db,table,False
    def select(self,*args,**kwargs):return self
    def delete(self):self.removing=True;return self
    def lt(self,column,value):self.column,self.cutoff=column,value;return self
    def execute(self):
        old=[row for row in self.db.rows[self.table] if row[self.column]<self.cutoff]
        if self.removing:self.db.rows[self.table]=[row for row in self.db.rows[self.table] if row not in old]
        return SimpleNamespace(count=len(old))

class PilotOperationsTests(unittest.TestCase):
    def test_retention_preview_does_not_mutate_and_apply_keeps_boundary_and_saved_work(self):
        now=datetime(2026,11,9,tzinfo=timezone.utc);cutoff=now-timedelta(days=90)
        data={table:[{column:(cutoff-timedelta(seconds=1)).isoformat()},{column:cutoff.isoformat()},{column:now.isoformat()}]
              for table,column in [('pilot_events','occurred_at'),('ai_calls','created_at'),('app_requests','created_at')]}
        data['security_buckets']=[{'expires_at':(now-timedelta(seconds=1)).isoformat()},{'expires_at':now.isoformat()}]
        for table in ('resumes','target_jobs','user_reports','pilot_first_practice'):data[table]=[{'saved':'Must survive'}]
        db=Storage(data);preview=maintain(db,now=now)
        self.assertEqual(db.rows,data);self.assertFalse(preview['applied'])
        maintain(db,apply=True,now=now)
        self.assertEqual(len(db.rows['pilot_events']),2);self.assertEqual(db.rows['pilot_events'][0]['occurred_at'],cutoff.isoformat())
        self.assertEqual(len(db.rows['security_buckets']),1)
        for table in ('resumes','target_jobs','user_reports','pilot_first_practice'):self.assertEqual(db.rows[table],data[table])
    def test_unreviewed_benchmark_never_reports_accuracy_or_zero_disagreement(self):
        report=evaluate();self.assertEqual(report['human_reviewed_cases'],0);self.assertIsNone(report['score_mean_absolute_difference'])
        self.assertEqual(report['quality_status'],'Human review pending');self.assertTrue(all(r['model_output'] is None for r in report['cases']))
        self.assertTrue(all(probe['passed'] for probe in report['contract_probes']))
    def test_incomplete_or_model_only_labels_are_not_human_reviews(self):
        report=evaluate(labels={'specific_example':{'score':90},'injection':{'reviewer':'','score':100,'useful':True,'unsupported_claims':False}})
        self.assertEqual(report['human_reviewed_cases'],0)
