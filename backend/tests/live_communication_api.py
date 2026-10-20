"""Opt-in live API/RLS checks with disposable users and synthetic audio only.

--keep-browser-account leaves the first synthetic account for subsequent UI checks.
Its short-lived credentials are stored only in ignored .test-audio/browser-account.json.
Always finish with --cleanup; that command verifies the unique metadata marker
before deleting any remaining test identity. No existing identity is selected.
"""
import argparse
import json
import math
import os
import secrets
import struct
import sys
import wave
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import httpx
from dotenv import load_dotenv
from supabase import ClientOptions, create_client

ROOT = Path(__file__).resolve().parents[1]
LEDGER = ROOT / '.test-audio/browser-account.json'


def service_client():
    load_dotenv(ROOT / '.env')
    return create_client(os.environ['SUPABASE_URL'], os.environ['SUPABASE_SECRET_KEY'],
                         options=ClientOptions(auto_refresh_token=False, persist_session=False))


def cleanup(service, ledger):
    cleaned = []
    for account in ledger['accounts']:
        user_id = account['id']
        try:
            result = service.auth.admin.get_user_by_id(user_id)
        except Exception as error:
            if getattr(error, 'status', None) == 404:
                cleaned.append(True); continue
            raise
        if result.user.user_metadata.get('communication_verification') != ledger['marker']:
            raise RuntimeError('Refusing cleanup: test marker mismatch')
        service.auth.admin.delete_user(user_id)
        remaining = service.table('communication_attempts').select('id').eq('user_id',user_id).execute().data
        cleaned.append(not remaining)
    return all(cleaned)


def run(api_url, report_path, keep):
    if LEDGER.exists():
        raise RuntimeError('An earlier test account needs --cleanup before starting another run.')
    service = service_client()
    marker = 'prepmate-communication-' + uuid4().hex
    ledger = {'marker': marker, 'accounts': []}
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'cases': []}
    def check(name, passed):
        report['cases'].append({'name':name,'passed':bool(passed)})
        print(('PASS ' if passed else 'FAIL ') + name,flush=True)
        if not passed: raise RuntimeError('Live check failed: ' + name)
    try:
        for index in range(2):
            email, password = f'{marker}-{index}@example.com', secrets.token_urlsafe(30)
            user = service.auth.admin.create_user({'email':email,'password':password,'email_confirm':True,
                'user_metadata':{'communication_verification':marker}}).user
            ledger['accounts'].append({'id':user.id,'email':email,'password':password})
            LEDGER.write_text(json.dumps(ledger),encoding='utf-8')
        first, second = ledger['accounts']
        with httpx.Client(base_url=api_url,timeout=240) as api:
            tokens = [api.post('/login',json={'email':a['email'],'password':a['password']}).json()['access_token'] for a in ledger['accounts']]
            headers = {'Authorization':'Bearer '+tokens[0]}
            foreign = {'Authorization':'Bearer '+tokens[1]}
            check('History requires authentication',api.get('/communication/attempts').status_code==401)
            base = {'topic':'Explain a project you built to someone without a technical background.',
                    'category':'interview','target_duration':'60','preparation_seconds':'0'}
            def submit(name,identifier=None,**extra):
                data=(ROOT / f'.test-audio/{name}.wav').read_bytes()
                return api.post('/communication/attempts',headers=headers,data={**base,'attempt_id':identifier or str(uuid4()),**extra},files={'audio':('test.wav',data,'audio/wav')})
            identifier=str(uuid4())
            first_response=submit('first',identifier)
            check('First speech assessment saved',first_response.is_success and first_response.json().get('attempt',{}).get('status')=='completed')
            saved=first_response.json()['attempt']
            duplicate=submit('first',identifier).json()['attempt']
            check('Duplicate upload returns identical saved assessment',duplicate['id']==saved['id'] and duplicate['assessment']==saved['assessment'])
            retry=submit('improved',previous_attempt_id=saved['id']).json()['attempt']
            check('Retry comparison saved',retry['status']=='completed' and retry['assessment']['comparison']['previous_attempt_id']==saved['id'])
            check('History reopens full feedback',api.get('/communication/attempts/'+retry['id'],headers=headers).json()['attempt']['assessment']==retry['assessment'])
            check('Other account cannot read detail',api.get('/communication/attempts/'+saved['id'],headers=foreign).status_code==404)
            check('Other account history is empty',api.get('/communication/attempts',headers=foreign).json()['attempts']==[])
            forged=api.post('/communication/attempts',headers=foreign,data={**base,'attempt_id':str(uuid4()),'previous_attempt_id':saved['id']},files={'audio':('test.wav',b'fixture','audio/wav')})
            check('Foreign comparison rejected before processing',forged.status_code==404)
            # A constant tone is audible but not speech: never produce a score.
            tone=ROOT / '.test-audio/tone.wav'
            with wave.open(str(tone),'wb') as output:
                output.setnchannels(1);output.setsampwidth(2);output.setframerate(16000)
                output.writeframes(b''.join(struct.pack('<h',int(math.sin(i*2*math.pi*440/16000)*5000)) for i in range(160000)))
            rejected=submit('tone').json()['attempt']
            check('Non-speech receives no score',rejected['status']=='failed' and rejected['assessment'] is None)
            with httpx.Client(base_url=os.environ['SUPABASE_URL']+'/rest/v1/',headers={'apikey':os.environ['SUPABASE_PUBLISHABLE_KEY']},timeout=20) as rest:
                params={'id':'eq.'+saved['id'],'select':'id'}
                check('Anonymous table reads denied',rest.get('communication_attempts',params=params).status_code in (401,403))
                check('Foreign direct database read hidden',rest.get('communication_attempts',params=params,headers=foreign).json()==[])
                check('Own direct database read allowed',len(rest.get('communication_attempts',params=params,headers=headers).json())==1)
                for verb in ['post','patch','delete']:
                    kwargs={'params':params,'headers':headers}
                    if verb!='delete':kwargs['json']={'assessment':{'score':100}}
                    response=getattr(rest,verb)('communication_attempts',**kwargs)
                    check('Client cannot forge or remove scores: '+verb,response.status_code in (401,403))
        report['saved_scores']={'first':saved['assessment']['score'],'retry':retry['assessment']['score']}
        report['browser_account_pending_cleanup']=keep
    except Exception as error:
        report['execution_error']=type(error).__name__
        print('FAILED '+type(error).__name__,flush=True)
        keep=False
    finally:
        if not keep:
            report['cleanup']=cleanup(service,ledger)
            if report['cleanup'] and LEDGER.exists():LEDGER.unlink()
        else:
            # Verify cascade cleanup on the second identity now; retain first only.
            second_only={'marker':marker,'accounts':ledger['accounts'][1:]}
            report['second_account_cleanup']=cleanup(service,second_only)
            ledger['accounts']=ledger['accounts'][:1]
            LEDGER.write_text(json.dumps(ledger),encoding='utf-8')
        Path(report_path).write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
    return 1 if report.get('execution_error') else 0


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run',action='store_true');parser.add_argument('--cleanup',action='store_true')
    parser.add_argument('--keep-browser-account',action='store_true')
    parser.add_argument('--api-url',default='http://localhost:8000')
    parser.add_argument('--report',default='../docs/communication-api-2026-10-20.json')
    args=parser.parse_args()
    if args.cleanup:
        service=service_client();ledger=json.loads(LEDGER.read_text(encoding='utf-8'))
        result=cleanup(service,ledger)
        report=json.loads(Path(args.report).read_text(encoding='utf-8'))
        report['cleanup']=result;report['browser_account_pending_cleanup']=False
        Path(args.report).write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
        if result:LEDGER.unlink()
        print('Temporary account cleanup:',result)
        sys.exit(0 if result else 1)
    if not args.run:parser.error('Use --run to create synthetic users and call live AI; finish with --cleanup if keeping a browser account.')
    sys.exit(run(args.api_url,args.report,args.keep_browser_account))
