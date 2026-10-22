"""Opt-in eight-answer interview assessment check; synthetic content, no database writes."""
import argparse
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run(report_path):
    from dotenv import load_dotenv
    load_dotenv(ROOT / '.env')
    sys.path.insert(0, str(ROOT))
    import main
    from interview_learning import assess_interview
    pairs = [
        ('How do you prevent users reading another user\'s tasks?', 'I validate the bearer token on the backend and derive the owner ID from it. Every read and update filters both task ID and owner ID. I do not trust a user ID supplied by the browser. Tests create two users and verify that cross-account reads and edits return not found, while the owner succeeds. Database row policies add another boundary.'),
        ('What are the tradeoffs of a database index?', 'An index speeds up lookups. I would add one on the user ID field. I have not measured the impact yet.'),
        ('How do you prevent lost updates from simultaneous requests?', 'My favourite colour is blue and I enjoy eating ice cream on sunny days. I cannot explain simultaneous requests.'),
        ('How do you choose HTTP status codes for validation, auth and missing resources?', 'I use 401 when authentication is missing or invalid, 403 when an authenticated caller is forbidden, 404 when the resource is not found, and 422 for invalid request fields. Responses use a consistent error object and avoid exposing database or provider details. I would test each failure path and check that errors include the normal CORS headers.'),
        ('How would you test a third-party AI integration?', 'I would mock the provider in unit tests and make sure the output is JSON. I would also try it manually.'),
        ('When should a database transaction be used?', 'A transaction groups writes that must succeed or fail together. For a transfer, debiting one balance and crediting another must be atomic, so I would wrap both writes in a transaction and enforce valid balances. I would test a failure after the first write and verify rollback. Isolation and locking matter when two transfers affect the same balance.'),
        ('What can go wrong with caching a user dashboard?', 'The data may get old. I would use a short expiration time.'),
        ('How would you make a slow synchronous AI request recoverable?', 'I would persist the submitted input and a request identifier before contacting the provider. A retry with the same identifier should return the stored result when available. A processing record makes unfinished work discoverable. Version checks prevent a late response overwriting a newer record. For longer jobs I would use a durable queue with bounded retries and expose a status endpoint. Tests should cover provider timeout, process interruption and a lost successful response.'),
    ]
    transcript = []
    for index, (question, answer) in enumerate(pairs):
        transcript.append({'role': 'interviewer', 'content': question, **({'context': {'target_role': 'Backend Developer', 'interview_type': 'technical'}} if index == 0 else {})})
        transcript.append({'role': 'candidate', 'content': answer})
    start = time.monotonic()
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'cases': []}
    def check(name, passed):
        report['cases'].append({'name': name, 'passed': bool(passed)})
        print(('PASS ' if passed else 'FAIL ') + name, flush=True)
    try:
        result = assess_interview({'transcript': transcript}, main.generate_with_retry, main.parse_json_response)
        check('All eight answers receive one correctly ordered review', [r['question_number'] for r in result['reviews']] == list(range(1, 9)))
        check('Every evidence quote is taken from its own answer', all(r['evidence_quote'] in pairs[i][1] for i, r in enumerate(result['reviews'])))
        check('All scores are bounded backend sums', all(r['score'] == sum(r['rubric'][k] for k in ['relevance', 'reasoning', 'examples', 'structure']) and 0 <= r['score'] <= 100 for r in result['reviews']))
        check('Unrelated answer receives fewer relevance points than detailed relevant answer', result['reviews'][2]['rubric']['relevance'] < result['reviews'][0]['rubric']['relevance'])
        check('Every answer has an actionable task and improved outline', all(r['practice_task']['instructions'] and r['practice_task']['success_criteria'] and r['improved_outline'] for r in result['reviews']))
        report['overall_score'] = result['score']
        report['answer_scores'] = [r['score'] for r in result['reviews']]
    except Exception as error:
        report['execution_error'] = type(error).__name__
        print('FAILED ' + type(error).__name__, flush=True)
    report['elapsed_seconds'] = round(time.monotonic() - start, 2)
    Path(report_path).write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
    return 1 if report.get('execution_error') or not all(item['passed'] for item in report['cases']) else 0


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', action='store_true')
    parser.add_argument('--report', default='../docs/interview-eight-answer-live-2026-10-23.json')
    args = parser.parse_args()
    if not args.run:
        parser.error('Use --run to call the real AI provider with synthetic answers.')
    raise SystemExit(run(args.report))
