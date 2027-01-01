"""Objective practice. Versioned answer keys, no model or provider calls."""
from datetime import datetime, timezone
from uuid import UUID

from fastapi import Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from typing import Annotated

from core_pilot import record as record_pilot
from placement_mocks import register_mocks, catalog as mock_catalog
import company_mocks
from company_readiness import readiness
from code_round import register_code
from coding_lab import PATHS, Solution, assess, curriculum
from adaptive_learning import AREAS, BANK, TOPICS, plan, replay
from mistakes import diagnose, keep, traps
from preparation_journey import read_settings, write_settings

VERSION = 1
HISTORY_LIMIT = 100
PUBLIC = [{k: row[k] for k in ('id','topic','concept','difficulty','prompt','options')} for row in BANK.values()]


class Attempt(BaseModel):
    model_config = ConfigDict(extra='forbid')
    id: UUID
    version: StrictInt
    questions: list[Annotated[str, Field(max_length=40)]] = Field(min_length=1, max_length=10)
    choices: list[Annotated[StrictInt, Field(ge=0, le=3)]] = Field(min_length=1, max_length=10)
    seconds: list[Annotated[StrictInt, Field(ge=0, le=3600)]] | None = Field(default=None, max_length=10)


def validate(attempt):
    if attempt.version != VERSION:
        raise HTTPException(409, 'The question bank has changed. Reload to start a new set.')
    ids = attempt.questions
    if len(ids) != len(attempt.choices) or len(set(ids)) != len(ids) or not set(ids) <= BANK.keys():
        raise HTTPException(422, 'Answer each question exactly once.')
    if attempt.seconds is not None and len(attempt.seconds) != len(ids):
        raise HTTPException(422, 'Send one time for each question.')


def grade(row):
    return sum(BANK[key]['answer'] == choice for key, choice in zip(row['questions'], row['choices']))


def reference(key):
    return {**{name: BANK[key][name] for name in ('id', 'answer', 'explanation', 'reasons') if name in BANK[key]}, 'traps': traps(key)}


def review(row):
    return {**row, 'correct': grade(row), 'solutions': [reference(key) for key in row['questions']]}


def summary(row):
    return {k: row[k] for k in ('id', 'completed_at', 'questions', 'correct')}


def save_attempt(db, user, attempt):
    validate(attempt)
    payload = attempt.model_dump(mode='json', exclude_none=True)
    # Compare-and-swap protects simultaneous goal, research and quiz updates.
    for _ in range(3):
        current = read_settings(db, user)
        history = current.get('core_history', [])
        existing = next((r for r in history if r['id'] == payload['id']), None)
        if existing:
            # Time may have moved on between two tries at sending the same answers.
            if any(existing[k] != v for k, v in payload.items() if k != 'seconds'):
                raise HTTPException(409, 'This quiz has already been submitted. Reopen its saved result.')
            return existing, current
        data = {k: v for k, v in current.items() if k != 'version'}
        record = {**payload, 'correct': grade(payload), 'completed_at': datetime.now(timezone.utc).isoformat()}
        record_pilot(data,'quizzes',datetime.fromisoformat(record['completed_at']))
        all_rows = [record, *history]
        data['core_history'] = all_rows[:HISTORY_LIMIT]
        if data.get('mock_review'):
            data['mock_review'] = {k: v for k, v in data['mock_review'].items() if k not in payload['questions']}
        if len(all_rows) > HISTORY_LIMIT:
            data['core_checkpoint'] = replay(current.get('core_checkpoint', {}), all_rows[HISTORY_LIMIT:])
            data['mistake_log'] = keep(current, all_rows[HISTORY_LIMIT:], 'completed_at')
        try:
            write_settings(db, user, current, data, current['version'])
            return record, data
        except HTTPException as error:
            if error.status_code != 409:
                raise
    raise HTTPException(409, 'Another tab is updating your work. Try submitting again.')


def save_progress(db, user, *, path=None, passed=None):
    for _ in range(3):
        current = read_settings(db, user)
        data = {k: v for k, v in current.items() if k != 'version'}
        if path:
            data['core_path'] = path
        if passed:
            if passed not in data.get('core_passed', []):
                now = datetime.now(timezone.utc)
                record_pilot(data,'labs',now)
                data['lab_completions'] = {**data.get('lab_completions', {}), passed:now.isoformat()}
            data['core_passed'] = sorted(set(data.get('core_passed', [])) | {passed})
        try:
            write_settings(db, user, current, data, current['version'])
            return curriculum(data)
        except HTTPException as error:
            if error.status_code != 409:
                raise
    raise HTTPException(409, 'Your progress changed elsewhere. Please try again.')


def found(settings):
    return diagnose(settings, datetime.now(timezone.utc))


def register_core(app, db, current_user):
    register_mocks(app, db, current_user)
    register_code(app, db, current_user)

    @app.put('/core/path/{key}')
    def choose_path(key: str, authorization: str = Header(None)):
        user = current_user(authorization)
        if key not in PATHS:
            raise HTTPException(404, 'Unknown career path.')
        return {'success': True, 'curriculum': save_progress(db, user, path=key)}

    @app.post('/core/labs/{key}')
    def run_lab(key: str, solution: Solution, authorization: str = Header(None)):
        user = current_user(authorization)
        result = assess(key, solution)
        if result['passed']:
            result['curriculum'] = save_progress(db, user, passed=key)
        return {'success': True, **result}

    @app.get('/core')
    def catalog(authorization: str = Header(None)):
        settings = read_settings(db, current_user(authorization))
        history = settings.get('core_history', [])
        return {'success': True, 'version': VERSION, 'questions': PUBLIC, 'mocks': mock_catalog(settings), 'timing': True, 'code_active': bool(settings.get('code_active')), 'mistakes': found(settings), 'curriculum': curriculum(settings), 'learning': plan(settings),
                'topics': {key: value['label'] for key, value in TOPICS.items()}, 'areas': AREAS,
                'history': [summary(row) for row in history], 'limit': HISTORY_LIMIT}

    @app.get('/core/readiness/{track}')
    def company_page(track: str, authorization: str = Header(None)):
        settings = read_settings(db, current_user(authorization))
        if track not in company_mocks.COMPANIES:
            raise HTTPException(404, 'Unknown company style.')
        return {'success': True, 'readiness': readiness(settings, track, datetime.now(timezone.utc)),
                'companies': {key: c['name'] for key, c in company_mocks.COMPANIES.items()},
                'topics': {key: t['label'] for key, t in TOPICS.items()}}

    @app.get('/core/learning')
    def learning(authorization: str = Header(None)):
        return {'success': True, 'learning': plan(read_settings(db, current_user(authorization)))}

    @app.get('/core/reference/{key}')
    def study(key: str, authorization: str = Header(None)):
        current_user(authorization)
        if key not in BANK:
            raise HTTPException(404, 'Question not found.')
        return {'success': True, **reference(key)}

    @app.post('/core/attempts')
    def submit(attempt: Attempt, authorization: str = Header(None)):
        row, settings = save_attempt(db, current_user(authorization), attempt)
        return {'success': True, 'result': review(row), 'learning': plan(settings), 'mistakes': found(settings)}

    @app.get('/core/attempts/{identifier}')
    def result(identifier: UUID, authorization: str = Header(None)):
        settings = read_settings(db, current_user(authorization))
        history = settings.get('core_history', [])
        for row in history:
            if row['id'] == str(identifier):
                return {'success': True, 'result': review(row), 'learning': plan(settings), 'mistakes': found(settings)}
        raise HTTPException(404, 'Quiz result not found.')
