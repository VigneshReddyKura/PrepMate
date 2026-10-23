"""Opt-in, no-AI setup/dashboard checks using two disposable marked users."""
import argparse
import json
import os
from pathlib import Path
import secrets
import sys
from uuid import uuid4
from datetime import datetime, timezone
import httpx
from dotenv import load_dotenv
from fastapi.testclient import TestClient
from supabase import create_client, ClientOptions

ROOT = Path(__file__).resolve().parents[1]
LEDGER = ROOT / '.test-audio/journey-accounts.json'
REPORT = ROOT.parent / 'docs/journey-live-2026-10-24.json'

def service():
    load_dotenv(ROOT / '.env')
    return create_client(os.environ['SUPABASE_URL'], os.environ['SUPABASE_SECRET_KEY'], options=ClientOptions(auto_refresh_token=False, persist_session=False))

def cleanup(db, ledger):
    for account in ledger['accounts']:
        try: user = db.auth.admin.get_user_by_id(account['id']).user
        except Exception as error:
            if getattr(error, 'status', None) == 404: continue
            raise
        if user.user_metadata.get('journey_verification') != ledger['marker']: raise RuntimeError('Cleanup marker mismatch')
        db.auth.admin.delete_user(account['id'])
        for table in ('preparation_settings', 'resume_builders', 'cover_letters', 'interview_sessions', 'resumes'):
            if db.table(table).select('user_id').eq('user_id', account['id']).execute().data: raise RuntimeError('Cascade failed: ' + table)

def run(keep):
    if LEDGER.exists(): raise RuntimeError('An earlier verification identity needs --cleanup')
    db = service(); sys.path.insert(0, str(ROOT)); import main
    ledger = {'marker': 'prepmate-journey-' + uuid4().hex, 'accounts': []}
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'cases': [], 'ai_requests': 0}
    success = False
    LEDGER.parent.mkdir(exist_ok=True)
    def check(name, passed):
        report['cases'].append({'name': name, 'passed': bool(passed)}); print(('PASS ' if passed else 'FAIL ') + name, flush=True)
        if not passed: raise RuntimeError('Live verification failed: ' + name)
    try:
        for index in range(2):
            email = f'{ledger["marker"]}-{index}@example.com'; password = secrets.token_urlsafe(30)
            user = db.auth.admin.create_user({'email': email, 'password': password, 'email_confirm': True, 'user_metadata': {'journey_verification': ledger['marker']}}).user
            ledger['accounts'].append({'id': user.id, 'email': email, 'password': password}); LEDGER.write_text(json.dumps(ledger), encoding='utf-8')
            db.table('profiles').upsert({'id': user.id, 'full_name': 'Synthetic Journey Check'}).execute()
        with TestClient(main.app, raise_server_exceptions=False) as api:
            tokens = [api.post('/login', json={'email': a['email'], 'password': a['password']}).json()['access_token'] for a in ledger['accounts']]
            owner, other = [{'Authorization': 'Bearer ' + token} for token in tokens]
            check('Setup requires authentication', api.get('/preparation-settings').status_code == 401)
            check('Fresh account receives optional first-time setup', api.get('/dashboard-summary', headers=owner).json()['settings']['status'] == 'new')
            body = {'expected_version': 0, 'target_role': '', 'stage': 'starting', 'resume_status': 'have', 'status': 'skipped'}
            check('Skip persists', api.put('/preparation-settings', headers=owner, json=body).json()['settings']['status'] == 'skipped')
            check('Skip survives reopening dashboard', api.get('/dashboard-summary', headers=owner).json()['settings']['status'] == 'skipped')
            body.update(expected_version=1, target_role='Backend Developer', resume_status='build', status='complete')
            check('Completed setup saves a goal', api.put('/preparation-settings', headers=owner, json=body).status_code == 200)
            check('Retry does not create another settings version', api.put('/preparation-settings', headers=owner, json=body).json()['settings']['version'] == 2)
            check('Other account cannot read saved goal', api.get('/preparation-settings', headers=other).json()['settings']['status'] == 'new')
            check('Stale goal writes are rejected', api.put('/preparation-settings', headers=owner, json={**body, 'target_role': 'Data Analyst'}).status_code == 409)
            check('Build-resume preference creates a usable first action', api.get('/dashboard-summary', headers=owner).json()['next_action']['to'] == '/resume/build')
            rid = str(uuid4())
            db.table('resumes').insert({'id': rid, 'user_id': ledger['accounts'][0]['id'], 'raw_text': 'Synthetic Candidate: Python API project.', 'parsed_data': {'name': 'Synthetic Candidate', 'email': 'candidate@example.com', 'skills': ['Python'], 'projects': [{'title': 'Task API', 'description': 'Built owner checks.'}], 'experience': [], 'education': [{'degree': 'BTech (in progress)', 'institution': 'Example Institute'}]}}).execute()
            bid = str(uuid4())
            check('Saved resume workspace can be resumed from dashboard', api.post('/resume-builders', headers=owner, json={'builder_id': bid, 'resume_id': rid}).status_code == 200 and any(w['kind'] == 'resume' for w in api.get('/dashboard-summary', headers=owner).json()['continue_work']))
            sid = str(uuid4())
            transcript = [{'role': 'interviewer', 'content': 'How do you protect task ownership?', 'context': {'target_role': 'Backend Developer', 'interview_type': 'technical'}}, {'role': 'candidate', 'content': 'I check each task owner.'}, {'role': 'interviewer', 'content': 'Thank you.'}]
            db.table('interview_sessions').insert({'id': sid, 'user_id': ledger['accounts'][0]['id'], 'transcript': transcript, 'completed': False, 'version': 0}).execute()
            check('Unfinished interview takes priority', api.get('/dashboard-summary', headers=owner).json()['next_action']['to'] == '/interview?session=' + sid)
            feedback = {'score': 60, 'overall_feedback': 'Relevant answer. Explain how you test access controls.', 'strengths': ['Ownership check'], 'areas_to_improve': ['Explain the tests'], 'reviews': [{'question_number': 1, 'question': 'How do you protect task ownership?', 'answer': 'I check each task owner.', 'score': 60, 'rubric_version': 'interview-v1', 'rubric': {'relevance': 25, 'reasoning': 15, 'examples': 10, 'structure': 10, 'explanation': 'Relevant owner check; missing test evidence.'}, 'evidence_quote': 'check each task owner', 'strengths': ['Relevant access control'], 'gaps': ['Explain how you would test cross-account access.'], 'improved_outline': ['Explain owner checks', 'Describe cross-account tests'], 'practice_task': {'title': 'Explain cross-account testing', 'instructions': 'Describe an owner and non-owner test.', 'success_criteria': 'Explain both expected results.', 'selected': False, 'completed': False}, 'retries': []}]}
            db.table('interview_sessions').update({'completed': True, 'feedback': feedback, 'score': 60}).eq('id', sid).eq('user_id', ledger['accounts'][0]['id']).execute()
            summary = api.get('/dashboard-summary', headers=owner).json()
            check('Feedback leads to the exact saved question', summary['next_action']['to'].endswith('#question-1'))
            check('Dashboard excludes full transcript and feedback bodies', 'transcript' not in summary['interviews'][0] and 'feedback' not in summary['interviews'][0])
            check('Second account has no access to first account work', not api.get('/dashboard-summary', headers=other).json()['continue_work'])
            endpoint = os.environ['SUPABASE_URL'] + '/rest/v1/preparation_settings'; anon = {'apikey': os.environ['SUPABASE_PUBLISHABLE_KEY']}
            check('Anonymous table reads denied', httpx.get(endpoint, headers=anon).status_code in (401, 403))
            check('Owner table reads allowed', bool(httpx.get(endpoint, headers={**anon, **owner}).json()))
            check('Other account table reads isolated', httpx.get(endpoint, headers={**anon, **other}).json() == [])
            check('Direct client table writes denied', httpx.post(endpoint, headers={**anon, **owner}, json={}).status_code in (401, 403))
            ledger['session_id'] = sid; LEDGER.write_text(json.dumps(ledger), encoding='utf-8'); success = True
    finally:
        if not keep or not success:
            cleanup(db, ledger); LEDGER.unlink(missing_ok=True); report['cleanup_verified'] = True
        else: report['browser_accounts_retained_temporarily'] = True
        REPORT.write_text(json.dumps(report, indent=2), encoding='utf-8')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(); parser.add_argument('--keep-browser-accounts', action='store_true'); parser.add_argument('--cleanup', action='store_true'); args = parser.parse_args()
    if args.cleanup:
        cleanup(service(), json.loads(LEDGER.read_text(encoding='utf-8'))); LEDGER.unlink()
        report = json.loads(REPORT.read_text(encoding='utf-8')); report.pop('browser_accounts_retained_temporarily', None); report['cleanup_verified'] = True; report['cases'].append({'name': 'Marked account deletion cascades verified', 'passed': True}); REPORT.write_text(json.dumps(report, indent=2), encoding='utf-8'); print('Temporary accounts and records removed.')
    else: run(args.keep_browser_accounts)
