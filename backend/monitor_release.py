"""Public read-only probes. Never print response bodies, links or credentials."""
import concurrent.futures
import datetime
import email.utils
import json
import os
import re
import time
import urllib.error
import urllib.request

API = 'https://prepmate-backend-wjn4.onrender.com'
SITE = 'https://prepmate-ruddy.vercel.app'
PROBES = {
    'API liveness': (SITE+'/status/health', lambda body: json.loads(body).get('resume_optional_quick') is True),
    'Database readiness': (API+'/ready', lambda body: json.loads(body).get('ready') is True),
    'Student entry': (SITE+'/interview?mode=quick', lambda body: b'assets/index-' in body),
    'Guest practice': (SITE+'/practice', lambda body: b'assets/index-' in body),
    'Public support': (SITE+'/help', lambda body: b'assets/index-' in body),
}


def retry_after(value, now):
    if not value:
        return 0
    try:
        if value.isdigit():
            return int(value)
        date = email.utils.parsedate_to_datetime(value)
        return max(0, (date-now).total_seconds())
    except (ValueError, TypeError, OverflowError):
        return 0


def read(url, timeout):
    try:
        with urllib.request.urlopen(url, timeout=timeout) as response:
            return response.status, response.headers, response.read(256000)
    except urllib.error.HTTPError as error:
        error.close()
        return error.code, error.headers, b''
    except (OSError, TimeoutError):
        return 0, {}, b''


def probe(label, fetch=read, sleep=time.sleep):
    url, valid = PROBES[label]
    started = time.monotonic()
    first = None
    deadline = started + 310
    for attempt in range(1, 4):
        remaining = deadline-time.monotonic()
        if remaining < 1:
            break
        before = time.monotonic()
        status, headers, body = fetch(url, min(85, remaining))
        duration = time.monotonic()-before
        if first is None:
            first = duration
        request_id = headers.get('X-Request-ID','')
        source = 'app' if re.fullmatch('[a-fA-F0-9-]{36}', request_id) else 'unattributed'
        if headers.get('X-Render-Routing') == 'hibernate-rate-limited':
            source = 'render-hibernate-limit'
        print(f'{label} attempt={attempt} status={status} duration={duration:.2f}s source={source}',flush=True)
        if status == 200:
            try:
                if valid(body):
                    if attempt > 1 or first > 10:
                        print(f'::warning::{label} slow or recovered after a retry')
                    return label, True, first, attempt, status
            except (ValueError, AttributeError):
                pass
            break
        if source == 'render-hibernate-limit' and not headers.get('Retry-After'):
            print('::warning::Render is limiting wake-ups. No immediate retry.')
            break
        if status not in (0, 408, 429, 500, 502, 503, 504) or attempt == 3:
            break
        hint = retry_after(headers.get('Retry-After'), datetime.datetime.now(datetime.timezone.utc))
        wait = max(hint, (60 if status == 429 else 8)*attempt)
        if time.monotonic()+wait >= deadline:
            print(f'{label} retry deferred beyond probe budget')
            break
        print(f'{label} retry in {wait:.1f}s',flush=True)
        sleep(wait)
    print(f'::error::{label} failed with status {status}. Check hosting and application logs.')
    return label, False, first, attempt, status


def collect(check=probe):
    # Only one wake request. A failed wake must not fan out into more traffic.
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        public = [pool.submit(check, label) for label in PROBES
                  if label not in ('API liveness', 'Database readiness')]
        health = check('API liveness')
        if health[1]:
            storage = check('Database readiness')
        else:
            storage = ('Database readiness', False, 0, 0, 'blocked')
        return [health, storage, *(future.result() for future in public)]


def main():
    rows = collect()
    summary = os.getenv('GITHUB_STEP_SUMMARY')
    if summary:
        with open(summary, 'a', encoding='utf8') as file:
            print('|Check|Result|First response|Attempts|Last HTTP status|\n|---|---|---|---|---|',file=file)
            for name, ok, seconds, attempts, status in rows:
                print(f'|{name}|{"Pass" if ok else "Fail"}|{seconds:.2f}s|{attempts}|{status}|',file=file)
    return int(not all(row[1] for row in rows))


if __name__ == '__main__':
    raise SystemExit(main())
