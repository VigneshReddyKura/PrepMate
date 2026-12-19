"""Objective practice. Versioned answer keys, no model or provider calls."""
import json
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from fastapi import Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from typing import Annotated

from preparation_journey import read_settings, write_settings

VERSION = 1
HISTORY_LIMIT = 100
TOPICS = json.loads(Path(__file__).with_name('core_bank_v1.json').read_text(encoding='utf8'))
BANK = {q['id']: dict(q, topic=topic) for topic, data in TOPICS.items() for q in data['items']}
PUBLIC = [{k: v for k, v in row.items() if k not in ('answer', 'explanation')} for row in BANK.values()]


class Attempt(BaseModel):
    model_config = ConfigDict(extra='forbid')
    id: UUID
    version: StrictInt
    questions: list[Annotated[str, Field(max_length=40)]] = Field(min_length=1, max_length=10)
    choices: list[Annotated[StrictInt, Field(ge=0, le=3)]] = Field(min_length=1, max_length=10)


def validate(attempt):
    if attempt.version != VERSION:
        raise HTTPException(409, 'The question bank has changed. Reload to start a new set.')
    ids = attempt.questions
    if len(ids) != len(attempt.choices) or len(set(ids)) != len(ids) or not set(ids) <= BANK.keys():
        raise HTTPException(422, 'Answer each question exactly once.')


def grade(row):
    return sum(BANK[key]['answer'] == choice for key, choice in zip(row['questions'], row['choices']))


def reference(key):
    return {name: BANK[key][name] for name in ('id', 'answer', 'explanation')}


def review(row):
    return {**row, 'correct': grade(row), 'solutions': [reference(key) for key in row['questions']]}


def summary(row):
    return {k: row[k] for k in ('id', 'completed_at', 'questions', 'correct')}


def save_attempt(db, user, attempt):
    validate(attempt)
    payload = attempt.model_dump(mode='json')
    record = {**payload, 'correct': grade(payload), 'completed_at': datetime.now(timezone.utc).isoformat()}
    # Compare-and-swap protects simultaneous goal, research and quiz updates.
    for _ in range(3):
        current = read_settings(db, user)
        history = current.get('core_history', [])
        existing = next((r for r in history if r['id'] == payload['id']), None)
        if existing:
            if any(existing[k] != v for k, v in payload.items()):
                raise HTTPException(409, 'This quiz has already been submitted. Reopen its saved result.')
            return existing
        data = {k: v for k, v in current.items() if k != 'version'}
        data['core_history'] = [record, *history[:HISTORY_LIMIT-1]]
        try:
            write_settings(db, user, current, data, current['version'])
            return record
        except HTTPException as error:
            if error.status_code != 409:
                raise
    raise HTTPException(409, 'Another tab is updating your work. Try submitting again.')


def register_core(app, db, current_user):
    @app.get('/core')
    def catalog(authorization: str = Header(None)):
        history = read_settings(db, current_user(authorization)).get('core_history', [])
        return {'success': True, 'version': VERSION, 'questions': PUBLIC,
                'topics': {key: value['label'] for key, value in TOPICS.items()},
                'history': [summary(row) for row in history], 'limit': HISTORY_LIMIT}

    @app.get('/core/reference/{key}')
    def study(key: str, authorization: str = Header(None)):
        current_user(authorization)
        if key not in BANK:
            raise HTTPException(404, 'Question not found.')
        return {'success': True, **reference(key)}

    @app.post('/core/attempts')
    def submit(attempt: Attempt, authorization: str = Header(None)):
        row = save_attempt(db, current_user(authorization), attempt)
        return {'success': True, 'result': review(row)}

    @app.get('/core/attempts/{identifier}')
    def result(identifier: UUID, authorization: str = Header(None)):
        history = read_settings(db, current_user(authorization)).get('core_history', [])
        for row in history:
            if row['id'] == str(identifier):
                return {'success': True, 'result': review(row)}
        raise HTTPException(404, 'Quiz result not found.')
