"""Opt-in approved checks: two disposable accounts, recovery, quotas and one AI comparison."""
import concurrent.futures
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import secrets
import sys
from unittest.mock import patch
from uuid import uuid4
import httpx
from dotenv import load_dotenv
from fastapi.testclient import TestClient
from supabase import create_client, ClientOptions

ROOT=Path(__file__).resolve().parents[1]
LEDGER=ROOT/'.test-audio/pilot-accounts.json'
REPORT=ROOT.parent/'docs/pilot-live-2026-11-09.json'

def run():
    load_dotenv(ROOT/'.env')
    db=create_client(os.environ['SUPABASE_URL'],os.environ['SUPABASE_SECRET_KEY'],options=ClientOptions(auto_refresh_token=False,persist_session=False))
    if LEDGER.exists():raise RuntimeError('An earlier marked verification needs cleanup first.')
    sys.path.insert(0,str(ROOT));import main
    ledger={'marker':'pilot-'+uuid4().hex,'accounts':[]};report={'checked_at':datetime.now(timezone.utc).isoformat(),'cases':[],'provider_comparisons':0}
    LEDGER.parent.mkdir(exist_ok=True)
    def check(name,passed):
        report['cases'].append({'name':name,'passed':bool(passed)});print(('PASS ' if passed else 'FAIL ')+name,flush=True)
        if not passed:raise RuntimeError(name)
    try:
        # The dedicated owner and shared demo are internal accounts, not pilot traction.
        owner= json.loads((ROOT/'.test-audio/pilot-owner.json').read_text())
        for key in ('owner_id','demo_id'):
            if owner.get(key):db.table('account_flags').upsert({'user_id':owner[key],'excluded':True},on_conflict='user_id').execute()
        before=db.rpc('pilot_summary',{'p_days':30}).execute().data
        for i in range(2):
            email=f'{ledger["marker"]}-{i}@example.com';password=secrets.token_urlsafe(30)
            user=db.auth.admin.create_user({'email':email,'password':password,'email_confirm':True,'user_metadata':{'pilot_verification':ledger['marker']}}).user
            ledger['accounts'].append({'id':user.id,'email':email,'password':password});LEDGER.write_text(json.dumps(ledger))
            db.table('profiles').upsert({'id':user.id,'full_name':'Synthetic Pilot Check'}).execute()
        with TestClient(main.app,raise_server_exceptions=False) as api:
            headers=[]
            for a in ledger['accounts']:
                r=api.post('/login',json={'email':a['email'],'password':a['password']})
                check('Disposable account signs in',r.status_code==200 and r.json().get('access_token'))
                headers.append({'Authorization':'Bearer '+r.json()['access_token']})
            first,other=headers;uid=ledger['accounts'][0]['id'];rid=str(uuid4())
            db.table('resumes').insert({'id':rid,'user_id':uid,'raw_text':'Synthetic Python task API with owner checks.','parsed_data':{'name':'Synthetic Candidate','skills':['Python','SQL'],'projects':[{'title':'Task API','description':'Built an API with ownership checks and cross-account tests.'}],'experience':[],'education':[]}}).execute()
            body={'id':str(uuid4()),'title':'Backend Developer','company':'Synthetic Company','description':'Build Python APIs. Write SQL queries. Test authentication and ownership checks.'}
            check('Job saves without AI',api.post('/target-jobs',headers=first,json=body).status_code==200)
            check('Saved job survives reopening',api.get('/target-jobs/'+body['id'],headers=first).json()['job']['description']==body['description'])
            check('Other account cannot access saved job',api.get('/target-jobs/'+body['id'],headers=other).status_code==404)
            comparison={'request_id':str(uuid4()),'resume_id':rid,'expected_version':0}
            result=api.post('/target-jobs/'+body['id']+'/compare',headers=first,json=comparison);report['provider_comparisons']=1
            check('Real AI comparison saves source-linked practice',result.status_code==200 and bool(result.json().get('job',{}).get('document',{}).get('mapping')))
            calls_before=len(db.table('ai_calls').select('id').eq('user_id',uid).execute().data)
            again=api.post('/target-jobs/'+body['id']+'/compare',headers=first,json=comparison)
            check('Comparison retry reuses saved result without AI',again.status_code==200 and len(db.table('ai_calls').select('id').eq('user_id',uid).execute().data)==calls_before)
            feedback={'id':str(uuid4()),'feature':'jobs','category':'useful','message':'Synthetic verification report.'}
            check('Feedback saves once across retries',all(api.post('/feedback',headers=first,json=feedback).status_code==200 for _ in range(2)) and len(db.table('user_reports').select('id').eq('user_id',uid).execute().data)==1)
            check('Student cannot read owner analytics',api.get('/admin/analytics',headers=first).status_code==403)
            with patch.dict(os.environ,{'PREPMATE_ADMIN_USER_IDS':uid}):
                check('Server-designated fixture owner can read aggregate console',api.get('/admin/analytics',headers=first).status_code==200)
            check('Temporary owner designation is not persistent',api.get('/admin/analytics',headers=first).status_code==403)
            # Direct PostgREST checks exercise real database grants and RLS, not the API mock.
            anon={'apikey':os.environ['SUPABASE_PUBLISHABLE_KEY']};base=os.environ['SUPABASE_URL']+'/rest/v1/'
            with httpx.Client(timeout=30) as transport:
                check('Anonymous saved-job read denied',transport.get(base+'target_jobs',headers=anon).status_code in (401,403))
                check('Owner can read own saved job through RLS',len(transport.get(base+'target_jobs',headers={**anon,**first}).json())==1)
                check('Other account sees no saved jobs through RLS',transport.get(base+'target_jobs',headers={**anon,**other}).json()==[])
                for table in ('ai_calls','pilot_events','app_requests','account_flags','security_buckets','pilot_first_practice','pilot_config'):
                    check('Client telemetry read denied: '+table,transport.get(base+table,headers={**anon,**first}).status_code in (401,403))
                check('Client cannot forge AI usage',transport.post(base+'ai_calls',headers={**anon,**first},json={}).status_code in (401,403))
                check('Client cannot invoke aggregate RPC',transport.post(base+'rpc/pilot_summary',headers={**anon,**first},json={'p_days':30}).status_code in (401,403))
                check('Client cannot write saved jobs directly',transport.post(base+'target_jobs',headers={**anon,**first},json=body).status_code in (401,403))
            # Race actual quota reservations across requests. No model calls are made here.
            otherid=ledger['accounts'][1]['id']
            def reserve(_):return db.rpc('reserve_ai_call',{'p_id':str(uuid4()),'p_request':str(uuid4()),'p_user':otherid,'p_feature':'jobs','p_model':'synthetic-no-provider','p_daily':3,'p_global':100000,'p_per_request':8,'p_budget':0}).execute().data
            with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:allowed=list(pool.map(reserve,range(10)))
            check('Concurrent reservations stop exactly at daily allowance',sum(v is True for v in allowed)==3)
            with patch.dict(os.environ,{'AI_DAILY_CALL_LIMIT':'3'}):
                with patch.object(main.gemini_client.models,'generate_content') as provider:
                    result=api.post('/generate-pitch',headers=other,json={})
                    # No resume means this endpoint exits before AI. Direct wrapper verifies reservation gate.
                    from pilot import context,RequestContext
                    from fastapi import HTTPException
                    token=context.set(RequestContext(str(uuid4()),'pitch',user_id=otherid))
                    blocked=False
                    try:main.pilot.generate(provider,'synthetic-no-provider','Synthetic prompt',{})
                    except HTTPException as e:blocked=e.status_code==429
                    finally:context.reset(token)
                    check('Reached quota prevents provider invocation',blocked and not provider.called)
            check('Saved work remains readable after quota reached',api.get('/target-jobs/'+body['id'],headers=first).status_code==200)
            # Generated recovery links do not send mail or change any real student's password.
            grant=db.auth.admin.generate_link({'type':'recovery','email':ledger['accounts'][0]['email']}).properties.hashed_token
            new_password=secrets.token_urlsafe(30)
            reset=api.post('/reset-password',json={'token_hash':grant,'password':new_password})
            check('Generated recovery link updates disposable password',reset.status_code==200)
            check('Old password rejected',api.post('/login',json={'email':ledger['accounts'][0]['email'],'password':ledger['accounts'][0]['password']}).status_code!=200)
            check('New password works',api.post('/login',json={'email':ledger['accounts'][0]['email'],'password':new_password}).json().get('access_token'))
            check('Consumed recovery link cannot be reused',api.post('/reset-password',json={'token_hash':grant,'password':secrets.token_urlsafe(30)}).status_code==400)
            after=db.rpc('pilot_summary',{'p_days':30}).execute().data
            check('Synthetic accounts and sessions do not inflate traction',all(before[k]==after[k] for k in ('verified_registrations','completed_practice','ai_calls','weekly_active_users')))
    finally:
        for a in ledger['accounts']:
            user=db.auth.admin.get_user_by_id(a['id']).user
            if user.user_metadata.get('pilot_verification')!=ledger['marker']:raise RuntimeError('Cleanup marker mismatch')
            db.auth.admin.delete_user(a['id'])
            for table in ('target_jobs','user_reports','ai_calls','app_requests','resumes','pilot_events','pilot_first_practice'):
                if db.table(table).select('user_id').eq('user_id',a['id']).execute().data:raise RuntimeError('Cleanup cascade failed: '+table)
        LEDGER.unlink(missing_ok=True);report['cleanup_verified']=True
        REPORT.write_text(json.dumps(report,indent=2))
if __name__=='__main__':run()
