"""Opt-in real Auth/Postgres/Gemini checks using disposable, marked identities only."""
import argparse
import json
import os
from pathlib import Path
import secrets
import sys
from unittest.mock import patch
from datetime import datetime, timezone
from uuid import uuid4

import httpx
from dotenv import load_dotenv
from fastapi.testclient import TestClient
from supabase import create_client, ClientOptions

ROOT = Path(__file__).resolve().parents[1]
LEDGER = ROOT / '.test-audio/resume-builder-accounts.json'


def service():
    load_dotenv(ROOT / '.env')
    return create_client(os.environ['SUPABASE_URL'], os.environ['SUPABASE_SECRET_KEY'], options=ClientOptions(auto_refresh_token=False, persist_session=False))


def cleanup(db, ledger):
    for account in ledger['accounts']:
        try: user = db.auth.admin.get_user_by_id(account['id']).user
        except Exception as error:
            if getattr(error, 'status', None) == 404: continue
            raise
        if user.user_metadata.get('resume_builder_verification') != ledger['marker']:
            raise RuntimeError('Cleanup refused: marker mismatch')
        db.auth.admin.delete_user(account['id'])
        for table in ('resume_builders', 'resume_preferences', 'resumes'):
            if db.table(table).select('user_id').eq('user_id', account['id']).execute().data:
                raise RuntimeError('Account cascade failed: ' + table)
    return True


def run(report_path, keep):
    if LEDGER.exists(): raise RuntimeError('An earlier verification identity requires --cleanup.')
    db = service()
    sys.path.insert(0, str(ROOT))
    import main
    from resume_builder import ResumeContent, Entry
    ledger = {'marker': 'prepmate-resume-builder-' + uuid4().hex, 'accounts': []}
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'cases': []}
    LEDGER.parent.mkdir(exist_ok=True)
    success = False
    def check(name, passed):
        report['cases'].append({'name': name, 'passed': bool(passed)})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)
        if not passed: raise RuntimeError('Live check failed: ' + name)
    try:
        for index in range(2):
            email = f'{ledger["marker"]}-{index}@example.com'; password = secrets.token_urlsafe(30)
            user = db.auth.admin.create_user({'email': email, 'password': password, 'email_confirm': True, 'user_metadata': {'resume_builder_verification': ledger['marker']}}).user
            ledger['accounts'].append({'id': user.id, 'email': email, 'password': password})
            LEDGER.write_text(json.dumps(ledger), encoding='utf-8')
            db.table('profiles').upsert({'id': user.id, 'full_name': 'Synthetic Resume Builder Check'}).execute()
        with TestClient(main.app, raise_server_exceptions=False) as api:
            tokens = [api.post('/login', json={'email': a['email'], 'password': a['password']}).json()['access_token'] for a in ledger['accounts']]
            owner, other = [{'Authorization': 'Bearer ' + token} for token in tokens]
            identifier = str(uuid4()); path = '/resume-builders/' + identifier
            check('Draft history requires authentication', api.get('/resume-builders').status_code == 401)
            row = api.post('/resume-builders', headers=owner, json={'builder_id': identifier}).json()['builder']
            check('Empty draft is durable without creating a preparation resume', not db.table('resumes').select('id').eq('user_id', ledger['accounts'][0]['id']).execute().data)
            check('Creation retry returns the same draft', api.post('/resume-builders', headers=owner, json={'builder_id': identifier}).json()['builder']['id'] == identifier)
            check('Other account cannot read the draft', api.get(path, headers=other).status_code == 404)
            check('Other account sees no draft history', api.get('/resume-builders', headers=other).json()['builders'] == [])
            def saved(): return api.get(path, headers=owner).json()['builder']
            def mutation(**extra): return {'request_id': str(uuid4()), 'expected_version': saved()['version'], **extra}
            c = ResumeContent().model_dump(mode='json')
            c.update(title='Backend resume', target_role='Backend Developer', skills='Python, FastAPI, PostgreSQL')
            c['contact'].update(name='Synthetic Candidate', email='candidate@example.com', location='Hyderabad', github='https://github.com/example')
            c['projects'] = [Entry(id=uuid4(), title='Task API', technology='Python, FastAPI, PostgreSQL', dates='2026', link='https://example.com/task-api',
                notes='I built a task API using Python, FastAPI and PostgreSQL. I implemented owner-scoped queries so users could only access their own tasks. I wrote automated tests for invalid input and cross-account access. This was a local college project, not a deployed production service.',
                bullets='Built a task API using Python, FastAPI and PostgreSQL.\nImplemented owner-scoped queries and tested cross-account access.').model_dump(mode='json')]
            c['education'] = [Entry(id=uuid4(), title='BTech Computer Science (in progress)', organization='Example Institute', dates='2023–2027').model_dump(mode='json')]
            body = mutation(content=c)
            result = api.patch(path, headers=owner, json=body)
            check('All editable details persist to the database', result.status_code == 200 and saved()['document']['content'] == c)
            check('Save retries do not duplicate versions', api.patch(path, headers=owner, json=body).json()['builder']['version'] == 1)
            check('Stale edits are rejected', api.patch(path, headers=owner, json={**body, 'request_id': str(uuid4()), 'expected_version': 0}).status_code == 409)
            before = saved()
            generate = main.generate_with_retry
            def capture_synthetic(*args, **kwargs):
                response = generate(*args, **kwargs)
                # This opt-in script uses synthetic data only. Never enable payload logging in app routes.
                (ROOT / '.test-audio/resume-builder-model-debug.json').write_text(response.text, encoding='utf-8')
                return response
            with patch.object(main, 'generate_with_retry', side_effect=capture_synthetic):
                ai = api.post(path + '/improve', headers=owner, json=mutation(section='projects', entry_id=c['projects'][0]['id']))
            if ai.status_code != 200:
                print('AI check status:', ai.status_code, 'safe message:', ai.json().get('error'), flush=True)
            check('Real AI returns saved bullet suggestions', ai.status_code == 200 and bool(ai.json().get('builder', {}).get('document', {}).get('suggestion')))
            suggestion = saved()['document']['suggestion']
            check('AI does not overwrite the current resume', saved()['document']['content'] == before['document']['content'])
            check('Suggestion includes source quotes, reasons and follow-up', all(b['evidence_quote'] and b['reason'] for b in suggestion['bullets']) and 'follow_up' in suggestion)
            check('Review is required before publication', api.post(path + '/publish', headers=owner, json=mutation(confirmed=False)).status_code == 422)
            published = api.post(path + '/publish', headers=owner, json=mutation(confirmed=True))
            check('Reviewed resume can be selected for preparation', published.status_code == 200)
            rid = published.json()['resume_id']
            check('Publish retry reuses the immutable resume', api.post(path + '/publish', headers=owner, json=mutation(confirmed=True)).json()['resume_id'] == rid)
            check('Preparation choice persists', api.get('/preparation-resume', headers=owner).json()['resume_id'] == rid)
            check('Dashboard uses the selected resume', api.get('/dashboard-summary', headers=owner).status_code == 200)
            check('Other account cannot select the published resume', api.post('/preparation-resume', headers=other, json={'resume_id': rid}).status_code == 404)
            rows = db.table('resumes').select('*').eq('id', rid).execute().data
            check('Published text contains education, contact and projects but no private notes', all(s in rows[0]['raw_text'] for s in ('candidate@example.com', 'Example Institute', 'Task API')) and 'This was a local college project' not in rows[0]['raw_text'])
            check('Published schema preserves dates and role aliases', rows[0]['parsed_data']['education'][0]['dates'] == '2023–2027' and rows[0]['parsed_data']['education'][0]['degree'].startswith('BTech'))
            clone = api.post('/resume-builders', headers=owner, json={'builder_id': str(uuid4()), 'resume_id': rid})
            check('Published resume can be reopened as an editable copy', clone.status_code == 200 and clone.json()['builder']['document']['content'] == c)
            c['summary'] = 'A revised draft introduction.'
            api.patch(path, headers=owner, json=mutation(content=c))
            check('Editing a draft leaves the preparation resume unchanged', db.table('resumes').select('parsed_data').eq('id', rid).execute().data[0]['parsed_data']['summary'] == '')
            restored = api.post(path + '/restore', headers=owner, json=mutation(version_id=before['document']['versions'][-1]['id']))
            check('Previous saved versions restore successfully', restored.status_code == 200 and saved()['document']['content']['summary'] == '')
            for table in ('resume_builders', 'resume_preferences'):
                endpoint = os.environ['SUPABASE_URL'] + '/rest/v1/' + table
                anon = {'apikey': os.environ['SUPABASE_PUBLISHABLE_KEY']}
                auth = {**anon, **owner}; foreign = {**anon, **other}
                check(table + ': anonymous reads denied', httpx.get(endpoint, headers=anon).status_code in (401, 403))
                check(table + ': owner reads permitted', bool(httpx.get(endpoint, headers=auth).json()))
                check(table + ': other account reads isolated', httpx.get(endpoint, headers=foreign).json() == [])
                check(table + ': direct client writes denied', httpx.post(endpoint, headers=auth, json={}).status_code in (401, 403))
            ledger['builder_id'] = identifier
            LEDGER.write_text(json.dumps(ledger), encoding='utf-8')
            report['suggested_bullets'] = len(suggestion['bullets'])
            success = True
    finally:
        if not keep or not success:
            report['cleanup_verified'] = cleanup(db, ledger)
            LEDGER.unlink(missing_ok=True)
        else:
            report['browser_account_retained_temporarily'] = True
        Path(report_path).write_text(json.dumps(report, indent=2), encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--report', default=str(ROOT.parent / 'docs/resume-builder-live-2026-10-23.json'))
    parser.add_argument('--keep-browser-account', action='store_true')
    parser.add_argument('--cleanup', action='store_true')
    args = parser.parse_args()
    if args.cleanup:
        ledger = json.loads(LEDGER.read_text(encoding='utf-8'))
        cleanup(service(), ledger); LEDGER.unlink()
        report_path = Path(args.report)
        if report_path.exists():
            report = json.loads(report_path.read_text(encoding='utf-8'))
            report.pop('browser_account_retained_temporarily', None)
            report['cleanup_verified'] = True
            report['cases'].append({'name': 'Marker-verified account cleanup removes drafts, preferences and resumes', 'passed': True})
            report_path.write_text(json.dumps(report, indent=2), encoding='utf-8')
        print('Synthetic resume builder accounts removed; deletion cascades verified.')
    else: run(args.report, args.keep_browser_account)
