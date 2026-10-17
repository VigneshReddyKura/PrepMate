"""Opt-in Auth Admin API cascade check after applying migration 003.

Creates two disposable accounts with synthetic rows, deletes one using Auth Admin,
and checks the other account's complete rows are unchanged. No emails are sent.
Cleanup is restricted to accounts successfully created by this invocation.
"""
import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from supabase import ClientOptions, create_client


TABLES = ['profiles', 'resumes', 'roadmaps', 'interview_sessions', 'roadmap_task_progress']


def run(report_path):
    load_dotenv(Path(__file__).resolve().parents[1] / '.env')
    service = create_client(os.environ['SUPABASE_URL'], os.environ['SUPABASE_SECRET_KEY'],
                            options=ClientOptions(auto_refresh_token=False, persist_session=False))
    created = []
    deleted = set()
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'cases': [], 'cleanup': []}

    def record(name, passed):
        report['cases'].append({'name': name, 'passed': bool(passed)})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)

    def rows(table, user):
        key = 'id' if table == 'profiles' else 'user_id'
        return sorted(service.table(table).select('*').eq(key, user).execute().data,
                      key=lambda row: json.dumps(row, sort_keys=True))

    try:
        for _ in range(2):
            user = service.auth.admin.create_user({
                'email': f'prepmate-deletion-{uuid4().hex}@example.com',
                'email_confirm': True}).user.id
            created.append(user)
            service.table('profiles').upsert({'id': user, 'full_name': 'Synthetic deletion test'}).execute()
            resume = service.table('resumes').insert({'user_id': user, 'raw_text': 'Synthetic fixture',
                'parsed_data': {'name': 'Synthetic deletion test'}}).execute().data[0]
            plan = service.table('roadmaps').insert({'user_id': user, 'resume_id': resume['id'],
                                                    'roadmap_data': {'weeks': []}}).execute().data[0]
            service.table('interview_sessions').insert({'user_id': user, 'transcript': [],
                                                        'completed': True, 'score': 70}).execute()
            service.table('roadmap_task_progress').insert({'user_id': user, 'roadmap_id': plan['id'],
                                                          'task_key': '0:0', 'completed': True}).execute()

        first, second = created
        survivor_before = {table: rows(table, second) for table in TABLES}
        record('Both accounts have fixtures in every table',
               all(len(rows(table, first)) == len(survivor_before[table]) == 1 for table in TABLES))
        service.auth.admin.delete_user(first)
        deleted.add(first)
        # The Admin API must confirm this identity no longer exists.
        from supabase_auth.errors import AuthApiError
        try:
            result = service.auth.admin.get_user_by_id(first)
            record('Auth Admin removed the first account', result.user is None)
        except AuthApiError as error:
            record('Auth Admin removed the first account', error.status == 404)
        for table in TABLES:
            record('No orphan records: ' + table, rows(table, first) == [])
            record('Other account unchanged: ' + table, rows(table, second) == survivor_before[table])
        service.auth.admin.delete_user(second)
        deleted.add(second)
        record('Second account also deletes through Auth Admin', all(rows(table, second) == [] for table in TABLES))
    except Exception as error:
        report['execution_error'] = type(error).__name__
        record('Verification completed', False)
    finally:
        for user in reversed(created):
            try:
                # Fallback cleanup also works if a cascade check fails.
                for table in reversed(TABLES):
                    key = 'id' if table == 'profiles' else 'user_id'
                    service.table(table).delete().eq(key, user).execute()
                if user not in deleted:
                    service.auth.admin.delete_user(user)
                report['cleanup'].append(True)
            except Exception as error:
                report['cleanup'].append(False)
                report['cleanup_error'] = type(error).__name__
        report['temporary_accounts_removed'] = len(created) == 2 and len(report['cleanup']) == 2 and all(report['cleanup'])
        report['passed'] = sum(case['passed'] for case in report['cases'])
        report['failed'] = [case['name'] for case in report['cases'] if not case['passed']]
        Path(report_path).write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
        print(f"RESULT: {report['passed']}/{len(report['cases'])}; cleanup={report['temporary_accounts_removed']}")
    return 0 if not report['failed'] and report['temporary_accounts_removed'] else 1


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', action='store_true')
    parser.add_argument('--report', default='../docs/account-deletion-live-2026-10-17.json')
    args = parser.parse_args()
    if not args.run:
        parser.error('Use --run only after applying migration 003; creates and removes disposable live accounts.')
    raise SystemExit(run(args.report))
