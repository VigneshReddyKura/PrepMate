"""A timed round of two coding problems with hidden tests and partial marks."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from random import SystemRandom
from threading import BoundedSemaphore
from time import monotonic
from uuid import UUID, uuid4

from fastapi import Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from adaptive_learning import stamp
from code_problems import EASY, MEDIUM, PROBLEMS
from code_runner import SOURCE, run, show
from preparation_journey import read_settings, write_settings

MINUTES = 45
MARKS = 50
LIMIT = 8
TOTAL_SECONDS = 8      # for all the tests of one submission
rng = SystemRandom()
slots = BoundedSemaphore(2)   # student code may use only part of a small server


def clock():
    return datetime.now(timezone.utc)


@lru_cache(maxsize=None)
def expected(key):
    """Answers from our own solution. Tests check each solution against a second method."""
    task = PROBLEMS[key]
    answers = []
    for arguments in [a for a, _ in task['examples']]+[a for _, a in task['hidden']]:
        found = run(task['solution'], 'solve', deepcopy(arguments))
        if found['error']:
            raise RuntimeError(f'{key}: {found["error"]}')
        answers.append(found['value'])
    count = len(task['examples'])
    return answers[:count], answers[count:]


def same(a, b):
    """Equal in value and kind, so True is not accepted for 1."""
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(map(same, a, b))
    if isinstance(a, bool) or isinstance(b, bool) or a is None or b is None:
        return type(a) is type(b) and a == b
    return a == b


def evaluate(source, tests):
    """Run tests in turn. tests: (arguments, answer)."""
    if not slots.acquire(timeout=10):
        raise HTTPException(503, 'The code runner is busy. Your code is saved. Try again in a few seconds.')
    try:
        end, out = monotonic()+TOTAL_SECONDS, []
        for arguments, answer in tests:
            left = end-monotonic()
            if left <= 0:
                out.append(dict(ok=False, value=None, error='The tests ran out of time. Look for a faster method.', line=None, output=''))
                continue
            found = run(source, 'solve', deepcopy(arguments), seconds=min(3, left))
            out.append(dict(ok=not found['error'] and same(found['value'], answer), **found))
        return out
    finally:
        slots.release()


def examples(key, source):
    task = PROBLEMS[key]
    rows = evaluate(source, zip([a for a, _ in task['examples']], expected(key)[0]))
    return [dict(ok=r['ok'], error=r['error'], line=r['line'], output=r['output'], returned=None if r['error'] else show(r['value'])[:400]) for r in rows]


def grade(key, source):
    """Counts by group only. The inputs and the answers of hidden tests stay here."""
    hidden = PROBLEMS[key]['hidden']
    rows = evaluate(source, zip([a for _, a in hidden], expected(key)[1]))
    groups = {}
    for (group, _), row in zip(hidden, rows):
        entry = groups.setdefault(group, dict(group=group, passed=0, total=0))
        entry['total'] += 1
        entry['passed'] += row['ok']
    passed = sum(r['ok'] for r in rows)
    # Say what kind of failure came first, but never which input caused it.
    first = next((r for r in rows if not r['ok']), None)
    return dict(passed=passed, total=len(rows), marks=MARKS*passed//len(rows), groups=list(groups.values()),
                problem=None if first is None else first['error'] or 'Your code ran, but at least one answer was different from the one expected.',
                line=first and first['line'])


def public(key):
    task = PROBLEMS[key]
    return dict(key=key, **{k: task[k] for k in ('title', 'level', 'topic', 'prompt', 'params', 'starter')},
                examples=[dict(call=f'solve({", ".join(show(v) for v in arguments)})', returns=show(answer), note=note)
                          for (arguments, note), answer in zip(task['examples'], expected(key)[0])],
                tests=len(task['hidden']))


def summary(row):
    return dict(id=row['id'], completed=row['completed'], marks=row['marks'], total=MARKS*len(row['problems']), elapsed=row['elapsed'],
                titles=[PROBLEMS[k]['title'] for k in row['problems'] if k in PROBLEMS])


def state(settings):
    active = settings.get('code_active')
    return dict(minutes=MINUTES, problems=2, limit=LIMIT, source=SOURCE, now=clock().isoformat(),
                active=dict(active, problems=[public(k) for k in active['problems']]) if active else None,
                history=[summary(r) for r in settings.get('code_history', [])])


def report(row):
    return dict(row, total=MARKS*len(row['problems']), problems=[dict(public(k), approach=PROBLEMS[k]['approach'], solution=PROBLEMS[k]['solution']) for k in row['problems']])


def choose(settings):
    """One easy and one medium problem, those seen least recently first."""
    used = {}
    for age, row in enumerate(settings.get('code_history', [])):
        for key in row['problems']:
            used.setdefault(key, age)
    out = []
    for level in (EASY, MEDIUM):
        pool = [k for k, p in PROBLEMS.items() if p['level'] == level]
        rng.shuffle(pool)
        out.append(max(pool, key=lambda k: used.get(k, LIMIT+1)))
    return out


def better(old, new):
    return new if old is None or new['passed'] >= old['passed'] else old


def score_saved(active):
    """Grade code the student saved but never submitted, or changed after submitting."""
    found = {}
    for key in active['problems']:
        source = active['codes'].get(key, '')
        if source.strip() and source != PROBLEMS[key]['starter'] and source != active['submitted'].get(key):
            found[key] = grade(key, source)
    return found


class Code(BaseModel):
    model_config = ConfigDict(extra='forbid')
    problem: str = Field(max_length=40)
    source: str = Field(max_length=SOURCE)


class Finish(BaseModel):
    model_config = ConfigDict(extra='forbid')
    codes: dict[str, str] = Field(default_factory=dict, max_length=2)


def register_code(app, db, current_user):
    def change(user, action):
        """Apply action(data, now) to the saved row, retrying if another tab wrote first."""
        for _ in range(3):
            settings = read_settings(db, user)
            data = {k: v for k, v in settings.items() if k != 'version'}
            result = action(data, clock())
            try:
                write_settings(db, user, settings, data, settings['version'])
                return data, result
            except HTTPException as error:
                if error.status_code != 409:
                    raise
        raise HTTPException(409, 'Your work changed in another tab. Reload and try again.')

    def find(settings, identifier):
        active = settings.get('code_active')
        return active if active and active['id'] == str(identifier) else None

    def finished(settings, identifier):
        row = next((r for r in settings.get('code_history', []) if r['id'] == str(identifier)), None)
        if row is None:
            raise HTTPException(404, 'Coding round not found. Reload to see your current progress.')
        return dict(success=True, code=state(settings), result=report(row))

    def close(user, identifier, codes=None):
        settings = read_settings(db, user)
        active = find(settings, identifier)
        if not active:
            return finished(settings, identifier)
        # Code sent with the finish request counts only while the clock is running.
        if codes and clock() < stamp(active['deadline']):
            active = {**active, 'codes': {**active['codes'], **{k: v for k, v in codes.items() if k in active['problems'] and len(v) <= SOURCE}}}
        graded = score_saved(active)

        def finish(data, now):
            current = find(data, identifier)
            if not current:
                return
            end = min(now, stamp(current['deadline']))
            best = {k: better(current['best'].get(k), graded[k]) if k in graded else current['best'].get(k) for k in current['problems']}
            row = dict(id=current['id'], problems=current['problems'], codes=active['codes'], best=best, started=current['started'], completed=end.isoformat(),
                       elapsed=max(0, int((end-stamp(current['started'])).total_seconds())), marks=sum(b['marks'] for b in best.values() if b))
            data.pop('code_active')
            data['code_history'] = [row, *data.get('code_history', [])][:LIMIT]
        data, _ = change(user, finish)
        return finished(data, identifier)

    def save(user, identifier, code):
        """Store code while the clock runs. Returns None when time is up."""
        if code.problem not in PROBLEMS:
            raise HTTPException(422, 'Unknown problem.')

        def write(data, now):
            active = find(data, identifier)
            if not active or now >= stamp(active['deadline']):
                return False
            if code.problem not in active['problems']:
                raise HTTPException(422, 'This problem is not in your round.')
            data['code_active'] = {**active, 'codes': {**active['codes'], code.problem: code.source}}
            return True
        data, saved = change(user, write)
        return data if saved else None

    @app.get('/core/code')
    def status(authorization: str = Header(None)):
        return dict(success=True, code=state(read_settings(db, current_user(authorization))))

    @app.post('/core/code/start')
    def start(authorization: str = Header(None)):
        def begin(data, now):
            if not data.get('code_active'):
                problems = choose(data)
                data['code_active'] = dict(id=str(uuid4()), problems=problems, codes={}, submitted={}, best={},
                                           started=now.isoformat(), deadline=(now+timedelta(minutes=MINUTES)).isoformat())
        data, _ = change(current_user(authorization), begin)
        return dict(success=True, code=state(data))

    @app.put('/core/code/{identifier}/save')
    def keep(identifier: UUID, code: Code, authorization: str = Header(None)):
        user = current_user(authorization)
        if save(user, identifier, code) is None:
            return close(user, identifier)
        return dict(success=True, saved=True)

    @app.post('/core/code/{identifier}/run')
    def try_examples(identifier: UUID, code: Code, authorization: str = Header(None)):
        user = current_user(authorization)
        if save(user, identifier, code) is None:
            return close(user, identifier)
        return dict(success=True, examples=examples(code.problem, code.source))

    @app.post('/core/code/{identifier}/submit')
    def submit(identifier: UUID, code: Code, authorization: str = Header(None)):
        user = current_user(authorization)
        if save(user, identifier, code) is None:
            return close(user, identifier)
        graded = grade(code.problem, code.source)

        def record(data, now):
            active = find(data, identifier)
            # The code was saved in time, so its marks count even if the clock ends during grading.
            if active:
                data['code_active'] = {**active, 'submitted': {**active['submitted'], code.problem: code.source},
                                       'best': {**active['best'], code.problem: better(active['best'].get(code.problem), graded)}}
        data, _ = change(user, record)
        if not find(data, identifier):
            return finished(data, identifier)
        return dict(success=True, graded=graded, code=state(data))

    @app.post('/core/code/{identifier}/finish')
    def finish_round(identifier: UUID, body: Finish | None = None, authorization: str = Header(None)):
        return close(current_user(authorization), identifier, body and body.codes)

    @app.get('/core/code/{identifier}')
    def result(identifier: UUID, authorization: str = Header(None)):
        return finished(read_settings(db, current_user(authorization)), identifier)
