"""Opt-in cover letter workflow against real Auth/Postgres/Gemini with disposable users.
--keep-browser-account retains the first synthetic identity in an ignored ledger for UI checks.
Finish with --cleanup. Only IDs created by this run with its exact marker may be deleted.
"""
import argparse
import json
import os
import secrets
import sys
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import httpx
from dotenv import load_dotenv
from fastapi.testclient import TestClient
from supabase import ClientOptions, create_client

ROOT = Path(__file__).resolve().parents[1]
LEDGER = ROOT / '.test-audio/cover-letter-accounts.json'


def service_client():
    load_dotenv(ROOT / '.env')
    return create_client(os.environ['SUPABASE_URL'], os.environ['SUPABASE_SECRET_KEY'],
                         options=ClientOptions(auto_refresh_token=False, persist_session=False))


def cleanup(service, ledger):
    for account in ledger['accounts']:
        try:
            user = service.auth.admin.get_user_by_id(account['id']).user
        except Exception as error:
            if getattr(error, 'status', None) == 404:
                continue
            raise
        if user.user_metadata.get('cover_letter_verification') != ledger['marker']:
            raise RuntimeError('Refusing cleanup: marker mismatch')
        service.auth.admin.delete_user(account['id'])
        if service.table('cover_letters').select('id').eq('user_id', account['id']).execute().data:
            raise RuntimeError('Letter account-deletion cascade failed')
    return True


def run(report_path, keep):
    if LEDGER.exists():
        raise RuntimeError('An earlier test identity requires --cleanup.')
    service = service_client()
    sys.path.insert(0, str(ROOT))
    import main
    marker = 'prepmate-cover-letter-' + uuid4().hex
    ledger = {'marker': marker, 'accounts': []}
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'cases': []}
    LEDGER.parent.mkdir(exist_ok=True)
    def check(name, passed):
        report['cases'].append({'name': name, 'passed': bool(passed)})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)
        if not passed:
            raise RuntimeError('Live check failed: ' + name)
    try:
        for i in range(2):
            email, password = f'{marker}-{i}@example.com', secrets.token_urlsafe(30)
            user = service.auth.admin.create_user({'email': email, 'password': password, 'email_confirm': True,
                'user_metadata': {'cover_letter_verification': marker}}).user
            ledger['accounts'].append({'id': user.id, 'email': email, 'password': password})
            LEDGER.write_text(json.dumps(ledger), encoding='utf-8')
            service.table('profiles').upsert({'id': user.id, 'full_name': 'Synthetic Cover Letter Check'}).execute()
        owner, other = ledger['accounts']
        resume = service.table('resumes').insert({'user_id': owner['id'], 'raw_text': 'Synthetic candidate with a task API project.',
            'parsed_data': {'name': 'Synthetic Candidate', 'skills': ['Python', 'SQL', 'FastAPI'],
                'projects': [{'title': 'Task API', 'description': 'Built a Python REST API with FastAPI, PostgreSQL and owner-scoped task queries. Wrote tests for invalid input and cross-account access.'}],
                'education': [{'degree': 'BTech Computer Science', 'institution': 'Example Institute'}]}}).execute().data[0]
        with TestClient(main.app, raise_server_exceptions=False) as api:
            tokens = [api.post('/login', json={'email': a['email'], 'password': a['password']}).json()['access_token'] for a in ledger['accounts']]
            headers, foreign = [{'Authorization': 'Bearer ' + token} for token in tokens]
            check('Cover letter history requires authentication', api.get('/cover-letters').status_code == 401)
            identifier = str(uuid4())
            path = '/cover-letters/' + identifier
            body = {'letter_id': identifier, 'resume_id': resume['id'], 'target_role': 'Backend Developer', 'company_name': 'Example Company',
                'job_description': 'Build Python REST APIs, test access controls, and monitor production services.',
                'company_interest': 'I use your collaboration tools for small team projects and want to make them easier for other students to use.',
                'tone': 'natural', 'length': 'standard'}
            result = api.post('/cover-letters', headers=headers, json=body)
            check('Private application is saved before any AI request', result.status_code == 200)
            row = result.json()['letter']
            check('Chosen resume and user motivation are preserved', row['resume_id'] == resume['id'] and row['document']['inputs']['company_interest'] == body['company_interest'])
            check('Repeated creation reuses the same application', api.post('/cover-letters', headers=headers, json=body).json()['letter']['id'] == identifier)
            def saved():
                return api.get(path, headers=headers).json()['letter']
            def mutation(**extra):
                return {'request_id': str(uuid4()), 'expected_version': saved()['version'], **extra}
            map_body = mutation(kind='mapping')
            with patch.object(main, 'generate_with_retry', side_effect=TimeoutError()):
                failed = api.post(path + '/ai', headers=headers, json=map_body)
            check('AI timeout gives a readable failure', failed.status_code == 502 and bool(failed.json().get('error')))
            check('Failed action is durable and retryable', saved()['document']['pending']['id'] == map_body['request_id'])
            mapped = api.post(path + '/ai', headers=headers, json=map_body)
            check('Real AI maps requirements to actual resume facts', mapped.status_code == 200 and mapped.json()['letter']['document']['mapping_ready'])
            row = mapped.json()['letter']
            check('Requirement quotes come from the supplied job description', all(r['requirement_quote'] in body['job_description'] for r in row['document']['mapping']))
            ids = [f['id'] for f in row['document']['facts']]
            selected = api.patch(path, headers=headers, json=mutation(selected_ids=ids))
            check('User-selected evidence persists', selected.status_code == 200 and selected.json()['letter']['document']['selected_ids'] == ids)
            generation = mutation(kind='generate')
            generated = api.post(path + '/ai', headers=headers, json=generation)
            check('Real AI letter is generated and saved', generated.status_code == 200 and bool(generated.json().get('letter', {}).get('document', {}).get('paragraphs')))
            first = generated.json()['letter']
            paragraphs = first['document']['paragraphs']
            check('Generated paragraph citations use selected evidence only', all(set(p['evidence_ids']) <= set(ids) for p in paragraphs))
            check('Personalization is used with explicit source attribution', any(p['uses_personalization'] for p in paragraphs))
            check('Generation creates a recoverable version', len(first['document']['versions']) == 1)
            with patch.object(main, 'generate_with_retry', side_effect=AssertionError('Duplicate must reuse result')):
                duplicate = api.post(path + '/ai', headers=headers, json=generation)
            check('Repeated generation does not duplicate model calls or versions', duplicate.json()['letter'] == first)
            edits = [{'id': p['id'], 'text': p['text'] + (' I value clear, maintainable code.' if i == 0 else '')} for i, p in enumerate(paragraphs)]
            edited = api.patch(path, headers=headers, json=mutation(paragraphs=edits, checkpoint='Synthetic manual edits'))
            check('Edits are saved and marked for a source review', edited.status_code == 200 and paragraphs[0]['id'] in edited.json()['checks']['needs_review'])
            check('Previous version survives manual edits', edited.json()['letter']['document']['versions'][0]['paragraphs'] == paragraphs)
            reviewed = api.patch(path, headers=headers, json=mutation(reviewed_ids=[paragraphs[0]['id']]))
            check('User source review is recorded separately', reviewed.status_code == 200 and paragraphs[0]['id'] not in reviewed.json()['checks']['needs_review'])
            rewrite = api.post(path + '/ai', headers=headers, json=mutation(kind='rewrite', paragraph_id=paragraphs[0]['id'], instruction='shorten'))
            check('Targeted rewrite returns a saved proposal', rewrite.status_code == 200 and bool(rewrite.json()['letter']['document']['proposals']))
            before_apply = rewrite.json()['letter']
            check('Suggestion does not replace the edited draft', before_apply['document']['paragraphs'][0]['text'] == edits[0]['text'])
            proposal = before_apply['document']['proposals'][-1]
            applied = api.post(path + '/apply', headers=headers, json=mutation(proposal_id=proposal['id']))
            check('Explicit apply changes only the selected paragraph', applied.status_code == 200 and applied.json()['letter']['document']['paragraphs'][0]['text'] == proposal['paragraphs'][0]['text']
                  and applied.json()['letter']['document']['paragraphs'][1:] == before_apply['document']['paragraphs'][1:])
            restored = api.post(path + '/restore', headers=headers, json=mutation(version_id=first['document']['versions'][0]['id']))
            check('Restore reopens the original without removing history', restored.status_code == 200 and restored.json()['letter']['document']['paragraphs'] == paragraphs and len(restored.json()['letter']['document']['versions']) >= 3)
            check('Reopened letter preserves the restored text', saved()['document']['paragraphs'] == paragraphs)
            check('History makes the application discoverable', any(item['id'] == identifier for item in api.get('/cover-letters', headers=headers).json()['letters']))
            check('Other account cannot read application', api.get(path, headers=foreign).status_code == 404)
            check('Other account history is empty', api.get('/cover-letters', headers=foreign).json()['letters'] == [])
            check('Other account cannot edit or generate for application', api.patch(path, headers=foreign, json=mutation(selected_ids=[])).status_code == 404
                  and api.post(path + '/ai', headers=foreign, json=mutation(kind='generate')).status_code == 404)
            with httpx.Client(base_url=os.environ['SUPABASE_URL'] + '/rest/v1/', headers={'apikey': os.environ['SUPABASE_PUBLISHABLE_KEY']}, timeout=30) as rest:
                params = {'id': 'eq.' + identifier, 'select': 'id'}
                check('Anonymous database reads denied', rest.get('cover_letters', params=params).status_code in (401, 403))
                check('Own database read allowed', len(rest.get('cover_letters', params=params, headers=headers).json()) == 1)
                check('Foreign database read hidden by RLS', rest.get('cover_letters', params=params, headers=foreign).json() == [])
                for verb in ['post', 'patch', 'delete']:
                    kwargs = {'params': params, 'headers': headers}
                    if verb != 'delete':
                        kwargs['json'] = {'document': {}}
                    check('Direct client database write denied: ' + verb, getattr(rest, verb)('cover_letters', **kwargs).status_code in (401, 403))
            ledger['letter_id'] = identifier
            report['paragraph_count'] = len(paragraphs)
            report['word_count'] = generated.json()['checks']['word_count']
            report['browser_account_pending_cleanup'] = keep
    except Exception as error:
        report['execution_error'] = type(error).__name__
        print('FAILED ' + type(error).__name__, flush=True)
        keep = False
    finally:
        if keep:
            report['second_account_cleanup'] = cleanup(service, {'marker': marker, 'accounts': ledger['accounts'][1:]})
            ledger['accounts'] = ledger['accounts'][:1]
            LEDGER.write_text(json.dumps(ledger), encoding='utf-8')
        else:
            report['cleanup'] = cleanup(service, ledger)
            LEDGER.unlink(missing_ok=True)
        Path(report_path).write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    return 1 if report.get('execution_error') else 0


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', action='store_true'); parser.add_argument('--cleanup', action='store_true')
    parser.add_argument('--keep-browser-account', action='store_true')
    parser.add_argument('--report', default='../docs/cover-letter-live-2026-10-23.json')
    args = parser.parse_args()
    if args.cleanup:
        result = cleanup(service_client(), json.loads(LEDGER.read_text(encoding='utf-8')))
        LEDGER.unlink(missing_ok=True)
        report = json.loads(Path(args.report).read_text(encoding='utf-8'))
        report.update(cleanup=result, browser_account_pending_cleanup=False)
        Path(args.report).write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
        print('Synthetic account cleanup:', result)
    elif args.run:
        raise SystemExit(run(args.report, args.keep_browser_account))
    else:
        parser.error('Use --run for the real workflow, then --cleanup after retaining a browser account.')
