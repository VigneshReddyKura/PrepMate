"""Offline recovery, owner-only analytics, quota and measurement contracts."""
import json
import os
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4
import unittest
import test_milestone as fixture
import main
from pilot import estimate_usage

class PilotTests(unittest.TestCase):
 def setUp(self):fixture.MilestoneTests.setUp(self)
 def seed_resume(self):self.db.rows['resumes']=[{'id':fixture.PLAN,'user_id':fixture.USER,'uploaded_at':'2026-11-09','parsed_data':{'name':'Private Candidate','skills':['Python']}}]
 def test_standard_price_and_explicit_disable(self):
  r=SimpleNamespace(usage_metadata=SimpleNamespace(prompt_token_count=1000,candidates_token_count=200,thoughts_token_count=100,cached_content_token_count=400))
  with patch.dict(os.environ,{'AI_MODEL_PRICES':''}):
   self.assertAlmostEqual(estimate_usage(r,'gemini-3.5-flash-lite')['estimated_usd'],.000942)
   self.assertIsNone(estimate_usage(r,'another-model')['estimated_usd'])
  with patch.dict(os.environ,{'AI_MODEL_PRICES':'{}'}):
   self.assertIsNone(estimate_usage(r,'gemini-3.5-flash-lite')['estimated_usd'])

 def test_pricing_counts_thinking_cache_and_unknown_cost(self):
  r=SimpleNamespace(usage_metadata=SimpleNamespace(prompt_token_count=1000,candidates_token_count=200,thoughts_token_count=100,cached_content_token_count=400))
  with patch.dict(os.environ,{'AI_MODEL_PRICES':json.dumps({'model':{'input_per_million':2,'output_per_million':8,'cached_input_per_million':.5}})}):self.assertAlmostEqual(estimate_usage(r,'model')['estimated_usd'],.0038)
  with patch.dict(os.environ,{'AI_MODEL_PRICES':'{}'}):self.assertIsNone(estimate_usage(r,'model')['estimated_usd'])
  self.assertIsNone(estimate_usage(SimpleNamespace(),'model')['input_tokens'])
 def test_pitch_role_can_be_omitted_or_explicitly_null(self):
  self.seed_resume()
  r=SimpleNamespace(text=json.dumps({'pitch':'An introduction','tips':['Speak clearly']}))
  with patch.object(main.gemini_client.models,'generate_content',return_value=r):
   for payload in ({},{'target_role':None},{'target_role':'Backend developer'}):
    result=self.client.post('/generate-pitch',headers=fixture.AUTH,json=payload)
    self.assertEqual(result.status_code,200)
    self.assertEqual(result.json()['pitch_data']['pitch'],'An introduction')

 def test_quota_blocks_before_provider_and_never_records_content(self):
  self.seed_resume();r=SimpleNamespace(text=json.dumps({'pitch':'A useful pitch','tips':['Example']}),usage_metadata=SimpleNamespace(prompt_token_count=100,candidates_token_count=50))
  with patch.dict(os.environ,{'AI_DAILY_CALL_LIMIT':'1'}),patch.object(main.gemini_client.models,'generate_content',return_value=r) as provider:
   self.assertEqual(self.client.post('/generate-pitch',headers=fixture.AUTH,json={}).status_code,200)
   self.assertEqual(self.client.post('/generate-pitch',headers=fixture.AUTH,json={}).status_code,429)
  self.assertEqual(provider.call_count,1);self.assertEqual(self.db.rows['ai_calls'][0]['input_tokens'],100)
  text=json.dumps({k:self.db.rows[k] for k in ('ai_calls','app_requests')});self.assertNotIn('Private Candidate',text);self.assertNotIn('A useful pitch',text);self.assertNotIn('Bearer',text)
 def test_provider_retries_are_counted_and_per_request_cap_applies(self):
  self.seed_resume()
  with patch.dict(os.environ,{'AI_PER_REQUEST_CALL_LIMIT':'1'}),patch.object(main.gemini_client.models,'generate_content',side_effect=RuntimeError('503 private detail')) as provider,patch.object(main.time,'sleep'):
   result=self.client.post('/generate-pitch',headers=fixture.AUTH,json={})
  self.assertEqual(result.status_code,429);self.assertEqual(provider.call_count,1);self.assertEqual(self.db.rows['ai_calls'][0]['status'],'failed');self.assertNotIn('private detail',result.text)
 def test_usage_store_failure_fails_closed(self):
  self.seed_resume()
  with patch.object(self.db,'rpc',side_effect=TimeoutError()),patch.object(main.gemini_client.models,'generate_content') as provider:r=self.client.post('/generate-pitch',headers=fixture.AUTH,json={})
  self.assertEqual(r.status_code,503);provider.assert_not_called()
 def test_forgot_response_does_not_reveal_account_or_provider_details(self):
  body={'email':'owner@example.com','redirect_to':'https://attacker.invalid/reset'}
  with patch.dict(os.environ,{'FRONTEND_BASE_URL':'http://localhost:5173'}):
   first=self.client.post('/forgot-password',json=body);self.auth.auth.reset_password_for_email.side_effect=RuntimeError('private SMTP detail');second=self.client.post('/forgot-password',json=body)
  self.assertEqual(first.json(),second.json());self.assertEqual(first.status_code,200);self.auth.auth.reset_password_for_email.assert_called_with(body['email'],{'redirect_to':'http://localhost:5173/reset-password'})
 def test_recovery_cooldown_hashes_email(self):
  for _ in range(3):self.assertEqual(self.client.post('/forgot-password',json={'email':'private@example.com'}).status_code,200)
  self.assertEqual(self.client.post('/forgot-password',json={'email':'private@example.com'}).status_code,429);self.assertNotIn('private@example.com',str(self.db.rows['security_buckets']))
 def test_reset_verifies_recovery_then_uses_user_scoped_update(self):
  self.auth.auth.verify_otp.return_value=SimpleNamespace(session=SimpleNamespace(),user=SimpleNamespace(id=fixture.USER));token='recovery-token-hash-'+'x'*30
  r=self.client.post('/reset-password',json={'token_hash':token,'password':'Synthetic-New-Password-123!'})
  self.assertEqual(r.status_code,200,r.text);self.auth.auth.verify_otp.assert_called_once_with({'token_hash':token,'type':'recovery'});self.auth.auth.update_user.assert_called_once_with({'password':'Synthetic-New-Password-123!'});self.db.auth.admin.update_user_by_id.assert_not_called();self.auth.auth.sign_out.assert_called_once_with({'scope':'global'});self.assertNotIn(token,r.text)
 def test_implicit_grant_supported_without_normal_login_fallback(self):
  self.auth.auth.set_session.return_value=SimpleNamespace(session=SimpleNamespace(),user=SimpleNamespace(id=fixture.USER))
  self.assertEqual(self.client.post('/reset-password',json={'access_token':'a'*30,'refresh_token':'b'*30,'password':'Synthetic-New-Password-123!'}).status_code,200)
  self.auth.auth.set_session.assert_called_once_with('a'*30,'b'*30)
  self.assertEqual(self.client.post('/reset-password',headers=fixture.AUTH,json={'password':'Synthetic-New-Password-123!'}).status_code,422)
 def test_expired_or_short_recovery_never_updates_password(self):
  self.assertEqual(self.client.post('/reset-password',json={'token_hash':'x'*30,'password':'short'}).status_code,422)
  self.auth.auth.verify_otp.side_effect=RuntimeError('secret token from provider');r=self.client.post('/reset-password',json={'token_hash':'x'*30,'password':'Long-Enough-Password-123'})
  self.assertEqual(r.status_code,400);self.assertNotIn('secret token',r.text);self.auth.auth.update_user.assert_not_called()
 def test_owner_access_is_server_controlled(self):
  self.assertEqual(self.client.get('/admin/analytics').status_code,401);self.assertEqual(self.client.get('/admin/analytics',headers={**fixture.AUTH,'X-Admin':'true'}).status_code,403)
  self.db.analytics_fixture={'window_days':30,'verified_registrations':0,'known_estimated_usd':None}
  with patch.dict(os.environ,{'PREPMATE_ADMIN_USER_IDS':fixture.USER}):
   self.assertEqual(self.client.get('/admin/analytics',headers=fixture.AUTH).json()['analytics']['verified_registrations'],0);self.assertEqual(self.client.get('/admin/analytics',headers={'Authorization':'Bearer bob'}).status_code,403)
 def test_feedback_retries_and_owner_isolation(self):
  body={'id':str(uuid4()),'feature':'interview','category':'not_useful','message':'Too general.'}
  for _ in range(2):self.assertEqual(self.client.post('/feedback',headers=fixture.AUTH,json=body).status_code,200)
  self.assertEqual(len(self.db.rows['user_reports']),1);self.assertEqual(self.client.post('/feedback',headers=fixture.AUTH,json={**body,'message':'Changed'}).status_code,409);self.assertEqual(self.client.get('/feedback',headers={'Authorization':'Bearer bob'}).json()['reports'],[])
 def test_views_cannot_forge_completion_or_owner(self):
  body={'id':str(uuid4()),'feature':'dashboard','kind':'interview_completed','user_id':fixture.OTHER}
  for _ in range(2):self.assertEqual(self.client.post('/activity/view',headers=fixture.AUTH,json=body).status_code,200)
  rows=self.db.rows['pilot_events'];self.assertEqual(len(rows),1);self.assertEqual(rows[0]['kind'],'page_view');self.assertEqual(rows[0]['user_id'],fixture.USER)
 def test_only_owner_can_resolve_reports(self):
  body={'id':str(uuid4()),'feature':'resume','category':'problem','message':'Save failed.'};self.client.post('/feedback',headers=fixture.AUTH,json=body);path='/admin/feedback/'+body['id']
  self.assertEqual(self.client.patch(path,headers=fixture.AUTH,json={'status':'resolved'}).status_code,403)
  with patch.dict(os.environ,{'PREPMATE_ADMIN_USER_IDS':fixture.USER}):self.assertEqual(self.client.patch(path,headers=fixture.AUTH,json={'status':'resolved'}).status_code,200)
  self.assertEqual(self.client.get('/feedback',headers=fixture.AUTH).json()['reports'][0]['status'],'resolved')
 def test_reset_explains_password_rules_without_provider_detail(self):
  self.auth.auth.verify_otp.return_value=SimpleNamespace(session=SimpleNamespace(),user=SimpleNamespace(id=fixture.USER))
  for error,text in ((fixture.AuthWeakPasswordError('private detail',422,['length']),'stronger password'),(fixture.AuthApiError('private detail',422,'same_password'),'must be different')):
   self.auth.auth.update_user.side_effect=error
   r=self.client.post('/reset-password',json={'token_hash':'x'*30,'password':'Long-Enough-Password-123'})
   self.assertEqual(r.status_code,400);self.assertIn(text,r.text);self.assertIn('new recovery link',r.text);self.assertNotIn('private',r.text)
