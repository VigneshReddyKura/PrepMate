"""Opt-in real Supabase/Auth + Gemini interview lifecycle check with synthetic users.

Run from backend: python tests/live_interview_smoke.py --run
Only run-created identities/records are removed. No existing account is modified.
A marker-checked ignored ledger allows cleanup after interruption via --cleanup.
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

from dotenv import load_dotenv
from fastapi.testclient import TestClient
from supabase import ClientOptions, create_client

ROOT = Path(__file__).resolve().parents[1]
LEDGER = ROOT / '.test-audio/interview-accounts.json'


def service_client():
    load_dotenv(ROOT / '.env')
    return create_client(os.environ['SUPABASE_URL'], os.environ['SUPABASE_SECRET_KEY'],
                         options=ClientOptions(auto_refresh_token=False, persist_session=False))


def cleanup(service, ledger):
    for user_id in ledger['accounts']:
        try:
            user = service.auth.admin.get_user_by_id(user_id).user
        except Exception as error:
            if getattr(error, 'status', None) == 404:
                continue
            raise
        if user.user_metadata.get('interview_verification') != ledger['marker']:
            raise RuntimeError('Refusing cleanup: verification marker mismatch')
        service.auth.admin.delete_user(user_id)
        if service.table('interview_sessions').select('id').eq('user_id', user_id).execute().data:
            raise RuntimeError('Interview cleanup did not cascade')
    LEDGER.unlink(missing_ok=True)
    return True


def run(report_path):
    if LEDGER.exists():
        raise RuntimeError('Clean up the previous synthetic run with --cleanup first.')
    service = service_client()
    sys.path.insert(0, str(ROOT))
    import main
    marker = 'prepmate-interview-' + uuid4().hex
    ledger = {'marker': marker, 'accounts': []}
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'cases': []}
    LEDGER.parent.mkdir(exist_ok=True)

    def check(name, passed):
        report['cases'].append({'name': name, 'passed': bool(passed)})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)
        if not passed:
            raise RuntimeError('Live check failed: ' + name)

    try:
        tokens = []
        for index in range(2):
            email, password = f'{marker}-{index}@example.com', secrets.token_urlsafe(30)
            user = service.auth.admin.create_user({'email': email, 'password': password, 'email_confirm': True,
                'user_metadata': {'interview_verification': marker}}).user
            ledger['accounts'].append(user.id)
            LEDGER.write_text(json.dumps(ledger), encoding='utf-8')
            # The real signup route creates profiles; this opt-in admin fixture does it explicitly.
            service.table('profiles').upsert({'id': user.id, 'full_name': 'Synthetic Interview Check'}).execute()
            auth_client = create_client(os.environ['SUPABASE_URL'], os.environ['SUPABASE_SECRET_KEY'],
                options=ClientOptions(auto_refresh_token=False, persist_session=False))
            tokens.append(auth_client.auth.sign_in_with_password({'email': email, 'password': password}).session.access_token)
        headers = {'Authorization': 'Bearer ' + tokens[0]}
        foreign = {'Authorization': 'Bearer ' + tokens[1]}
        service.table('resumes').insert({'user_id': ledger['accounts'][0],
            'raw_text': 'Synthetic candidate. Python, SQL, FastAPI. Built a task API.',
            'parsed_data': {'name': 'Synthetic Candidate', 'skills': ['Python', 'SQL', 'FastAPI'],
                'projects': [{'title': 'Task API', 'description': 'FastAPI and PostgreSQL API with authentication and ownership checks.'}]}}).execute()
        with TestClient(main.app, raise_server_exceptions=False) as api:
            check('History requires authentication', api.get('/interviews').status_code == 401)
            result = api.post('/start-interview', headers=headers,
                json={'target_role': 'Backend Developer', 'interview_type': 'mixed'})
            check('Real AI opening saved', result.status_code == 200 and result.json().get('success'))
            session_id = result.json()['session_id']
            path = '/interviews/' + session_id
            # Reproduce the old float-to-integer write failure on this disposable row.
            try:
                service.table('interview_sessions').update({'score': 72.0}).eq('id', session_id).execute()
                old_float_rejected = False
            except Exception as error:
                old_float_rejected = getattr(error, 'code', None) == '22P02'
            check('Legacy decimal score write reproduces the database type error', old_float_rejected)
            saved = api.get(path, headers=headers).json()['interview']
            check('Role and interview type survive reopening', saved['transcript'][0]['context'] == {
                'target_role': 'Backend Developer', 'interview_type': 'mixed'})
            body = {'session_id': session_id, 'request_id': str(uuid4()), 'expected_version': saved['version'],
                'answer': 'I built a task API with FastAPI and PostgreSQL. I check the authenticated user ID on each query so users can only read and edit their own tasks. Tests cover unauthorized reads and invalid input. I used indexes on user ID and task status; I would measure query plans before adding more indexes because indexes increase write cost.'}
            with patch.object(main, 'generate_with_retry', side_effect=TimeoutError()):
                failed = api.post('/interview-message', headers=headers, json=body)
            check('Failed interviewer reply is visible as a safe error', failed.status_code == 502 and bool(failed.json().get('error')))
            pending = api.get(path, headers=headers).json()['interview']
            check('Answer persists through provider failure and reopen', pending['transcript'][-1]['content'] == body['answer'])
            reply = api.post('/interview-message', headers=headers, json=body)
            check('Real AI reply recovers the pending answer', reply.status_code == 200 and reply.json().get('success'))
            with patch.object(main, 'generate_with_retry', side_effect=AssertionError('Duplicate must not call AI')):
                duplicate = api.post('/interview-message', headers=headers, json=body)
            check('Lost-response retry has no duplicate answer or AI call', duplicate.json() == reply.json())
            with patch.object(main, 'generate_with_retry', side_effect=TimeoutError()):
                failed = api.post('/end-interview', headers=headers, json={'session_id': session_id})
            check('Failed assessment returns a readable error', failed.status_code == 502 and bool(failed.json().get('error')))
            pending_report = api.get(path, headers=headers).json()['interview']
            check('Failed assessment remains ready for a report with all answers', pending_report['completed'] and not pending_report['feedback']
                  and pending_report['transcript'] == reply.json()['transcript'])
            evaluation = api.post('/end-interview', headers=headers, json={'session_id': session_id})
            check('Real AI report saved with valid score and feedback', evaluation.status_code == 200 and evaluation.json().get('success')
                  and 0 <= evaluation.json()['feedback']['score'] <= 100)
            feedback = evaluation.json()['feedback']
            reopened = api.get(path, headers=headers).json()['interview']
            check('Reopening returns identical score and full feedback', reopened['feedback'] == feedback and reopened['score'] == feedback['score'])
            with patch.object(main, 'generate_with_retry', side_effect=AssertionError('Report must be reused')):
                repeated = api.post('/end-interview', headers=headers, json={'session_id': session_id})
            check('Repeated assessment reuses the saved report', repeated.json() == evaluation.json())
            history = api.get('/interviews', headers=headers).json()['interviews']
            check('History makes the report discoverable', len(history) == 1 and history[0]['id'] == session_id
                  and history[0]['has_feedback'] and history[0]['score'] == feedback['score'])
            check('Other account history is empty', api.get('/interviews', headers=foreign).json()['interviews'] == [])
            check('Other account cannot reopen the interview', api.get(path, headers=foreign).status_code == 404)
            for endpoint, payload in [('/interview-message', {**body, 'request_id': str(uuid4())}),
                                      ('/end-interview', {'session_id': session_id})]:
                check('Other account cannot mutate ' + endpoint, not api.post(endpoint, headers=foreign, json=payload).json().get('success'))
            reviews = feedback.get('reviews', [])
            check('Every answer receives a grounded score breakdown', len(reviews) == 1 and reviews[0]['evidence_quote'] in body['answer']
                  and reviews[0]['score'] == feedback['score'])
            question_path = f'/interviews/{session_id}/questions/1'
            selected_task = api.patch(question_path + '/practice', headers=headers, json={'selected': True})
            check('Suggested task can be added to preparation', selected_task.status_code == 200)
            tasks = api.get('/interview-practice', headers=headers).json()['tasks']
            check('Selected task is visible in preparation with source question', len(tasks) == 1 and tasks[0]['session_id'] == session_id and tasks[0]['question_number'] == 1)
            check('Other account cannot read selected practice tasks', api.get('/interview-practice', headers=foreign).json()['tasks'] == [])
            check('Other account cannot change task completion', api.patch(question_path + '/practice', headers=foreign, json={'completed': True}).status_code == 404)
            finished = api.patch(question_path + '/practice', headers=headers, json={'completed': True})
            check('Task completion persists without changing original score', finished.status_code == 200
                  and finished.json()['interview']['feedback']['reviews'][0]['practice_task']['completed']
                  and finished.json()['interview']['score'] == feedback['score'])
            retry_body = {'request_id': str(uuid4()), 'answer': 'I would start by defining the problem, requirements and a measurable success criterion. In my task API project, FastAPI validated inputs, PostgreSQL stored each task with its owner ID, and every query filtered by that owner. I tested both valid access and cross-account denial. For performance, I would compare EXPLAIN ANALYZE results and p95 latency before and after an index on user ID and status, because indexes cost storage and slow writes. I have not measured a production improvement yet, so I would report benchmark evidence rather than claim an invented speedup.'}
            with patch.object(main, 'generate_with_retry', side_effect=TimeoutError()):
                failed_retry = api.post(question_path + '/retries', headers=headers, json=retry_body)
            check('Retry outage returns a safe error', failed_retry.status_code == 502)
            retry_pending = api.get(path, headers=headers).json()['interview']['feedback']['reviews'][0]['retries']
            check('Improved answer survives failed retry assessment', len(retry_pending) == 1 and retry_pending[0]['answer'] == retry_body['answer'] and retry_pending[0]['status'] == 'pending')
            retried = api.post(question_path + '/retries', headers=headers, json=retry_body)
            check('Real AI retry assessment saves successfully', retried.status_code == 200 and retried.json().get('success'))
            result = retried.json()['interview']
            retry_review = result['feedback']['reviews'][0]['retries'][0]['assessment']
            check('Retry comparison uses actual previous points and answers', retry_review['comparison']['previous_score'] == reviews[0]['score']
                  and retry_review['comparison']['score_delta'] == retry_review['score'] - reviews[0]['score']
                  and retry_review['comparison']['previous_answer'] == body['answer'] and retry_review['evidence_quote'] in retry_body['answer'])
            check('Retry leaves original interview report unchanged', result['score'] == feedback['score'] and result['feedback']['score'] == feedback['score'])
            with patch.object(main, 'generate_with_retry', side_effect=AssertionError('Retry must be reused')):
                reused = api.post(question_path + '/retries', headers=headers, json=retry_body)
            check('Repeated retry request returns identical saved comparison', reused.json()['interview'] == result)
            reopened_retry = api.get(path, headers=headers).json()['interview']
            check('Retry comparison survives reopening', reopened_retry['feedback']['reviews'][0]['retries'][0]['assessment'] == retry_review)
            check('Other account cannot retry this question', api.post(question_path + '/retries', headers=foreign, json=retry_body).status_code == 404)
            latest_tasks = api.get('/interview-practice', headers=headers).json()['tasks']
            check('Preparation task shows latest retry result and completion', latest_tasks[0]['latest_score'] == retry_review['score'] and latest_tasks[0]['completed'])
            report['retry_score'] = retry_review['score']
        report['score'] = feedback['score']
    except Exception as error:
        report['execution_error'] = type(error).__name__
        print('FAILED ' + type(error).__name__, flush=True)
    finally:
        report['cleanup'] = cleanup(service, ledger)
        Path(report_path).write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
        print('Synthetic account cleanup: ' + str(report['cleanup']), flush=True)
    return 1 if report.get('execution_error') else 0


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', action='store_true')
    parser.add_argument('--cleanup', action='store_true')
    parser.add_argument('--report', default='../docs/interview-live-2026-10-23.json')
    args = parser.parse_args()
    if args.cleanup:
        print('Synthetic account cleanup:', cleanup(service_client(), json.loads(LEDGER.read_text(encoding='utf-8'))))
    elif args.run:
        raise SystemExit(run(args.report))
    else:
        parser.error('Use --run to test real services with synthetic users, or --cleanup for an interrupted run.')
