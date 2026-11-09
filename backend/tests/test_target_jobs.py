"""Saved-job evidence, retry and ownership regression checks; no external calls."""
import json
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4
import unittest
import test_milestone as fixture
import main
from target_jobs import excerpts, interview_job_context

class TargetJobTests(unittest.TestCase):
 def setUp(self):
  fixture.MilestoneTests.setUp(self)
  self.body={'id':str(uuid4()),'title':'Backend Developer','company':'Example','description':'Build Python APIs. Test ownership and database access.'}
  self.db.rows['resumes']=[{'id':fixture.PLAN,'user_id':fixture.USER,'parsed_data':{'name':'Synthetic','skills':['Python'],'projects':[{'title':'Task API','description':'Checked task ownership.'}]}}]
 def create(self):
  r=self.client.post('/target-jobs',headers=fixture.AUTH,json=self.body);self.assertEqual(r.status_code,200,r.text);return r.json()['job']
 def compare(self,**changes):
  body={'request_id':str(uuid4()),'expected_version':0,'resume_id':fixture.PLAN,**changes}
  return body,self.client.post('/target-jobs/'+self.body['id']+'/compare',headers=fixture.AUTH,json=body)
 def test_create_retry_ownership_and_changed_payload(self):
  self.create();self.create();self.assertEqual(len(self.db.rows['target_jobs']),1)
  self.assertEqual(self.client.get('/target-jobs/'+self.body['id'],headers={'Authorization':'Bearer bob'}).status_code,404)
  self.assertEqual(self.client.get('/target-jobs',headers={'Authorization':'Bearer bob'}).json()['jobs'],[])
  self.assertEqual(self.client.post('/target-jobs',headers=fixture.AUTH,json={**self.body,'title':'Changed'}).status_code,409)
 def test_comparison_uses_original_sources_and_retry_makes_no_second_call(self):
  self.create();proposal={'items':[{'excerpt_id':'j1','evidence_ids':['f1'],'explanation':'Python is listed.','practice_question':'Explain your API.'}]}
  with patch.object(main.gemini_client.models,'generate_content',return_value=SimpleNamespace(text=json.dumps(proposal))) as provider:
   body,result=self.compare();self.assertEqual(result.status_code,200,result.text)
   retried=self.client.post('/target-jobs/'+self.body['id']+'/compare',headers=fixture.AUTH,json=body)
  self.assertEqual(provider.call_count,1);self.assertEqual(retried.json()['job']['version'],1)
  item=result.json()['job']['document']['mapping'][0];self.assertEqual(item['source'],'Build Python APIs.');self.assertEqual(item['evidence'][0]['text'],'Python')
  self.assertNotIn('preparation_resume',self.db.rows)
  context=interview_job_context(self.db,self.body['id'],'j1',fixture.USER);self.assertEqual(context['resume_id'],fixture.PLAN)
 def test_hallucinated_reference_preserves_saved_job(self):
  self.create();proposal={'items':[{'excerpt_id':'j1','evidence_ids':['invented'],'explanation':'Invalid','practice_question':'Explain.'}]}
  with patch.object(main.gemini_client.models,'generate_content',return_value=SimpleNamespace(text=json.dumps(proposal))):_,r=self.compare()
  self.assertEqual(r.status_code,502,r.text);self.assertEqual(self.db.rows['target_jobs'][0]['version'],0);self.assertEqual(self.db.rows['target_jobs'][0]['document']['mapping'],[])
 def test_stale_comparison_and_other_resume_rejected_before_provider(self):
  self.create()
  with patch.object(main.gemini_client.models,'generate_content') as provider:
   self.assertEqual(self.compare(expected_version=9)[1].status_code,409)
   self.assertEqual(self.compare(resume_id=str(uuid4()))[1].status_code,404)
  provider.assert_not_called()
 def test_large_description_has_disclosed_excerpt_cap(self):
  parts,total=excerpts(' '.join('Requirement '+str(i)+'.' for i in range(60)))
  self.assertEqual(len(parts),40);self.assertEqual(total,60)
