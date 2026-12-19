"""Voluntary placement research, with no entitlement or payment changes."""
import os
import secrets
from collections import Counter
from datetime import datetime, timezone
from typing import Literal

from fastapi import Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from preparation_journey import read_settings, write_settings
from student_pilot import student_pilot


class Response(BaseModel):
    model_config = ConfigDict(extra='forbid')
    plan: Literal['free', 'week49', 'month149', 'season299', 'unsure']
    company: Literal['general', 'tcs', 'infosys', 'accenture', 'wipro', 'other', 'unsure']
    source: Literal['guide', 'college', 'friend', 'search', 'other', 'skip'] = 'skip'


class Change(BaseModel):
    model_config = ConfigDict(extra='forbid')
    expected_version: int = Field(strict=True, ge=0)
    action: Literal['respond', 'remove', 'join', 'leave']
    response: Response | None = None
    code: str = Field(default='', max_length=100)


def partner():
    name = os.getenv('PREPMATE_COLLEGE_NAME', '').strip()
    code = os.getenv('PREPMATE_COLLEGE_CODE', '').strip()
    return (name, code) if name and len(code) >= 12 else (None, None)


def view(settings):
    return dict(success=True, version=settings['version'], response=settings.get('research'),
                enrolled=settings.get('college'), available=partner()[0])


def change_settings(current, request, now):
    data = {k: v for k, v in current.items() if k != 'version'}
    if request.action == 'respond':
        if request.response is None:
            raise HTTPException(422, 'Choose a response first.')
        data['research'] = request.response.model_dump()
    elif request.action == 'remove':
        data.pop('research', None)
    elif request.action == 'join':
        name, code = partner()
        if not name or not secrets.compare_digest(code.encode(), request.code.strip().encode()):
            raise HTTPException(400, 'Check the invitation code with your coordinator.')
        if data.get('college') and data['college'] != name:
            raise HTTPException(409, 'Leave your current group before joining another.')
        data.update(college=name, college_since=data.get('college_since') or now.isoformat())
    else:
        data.pop('college', None)
        data.pop('college_since', None)
    return data


def aggregate(responses):
    counts = {key: dict(Counter(row[key] for row in responses)) for key in Response.model_fields}
    votes = counts['company']
    specific = sum(votes.get(k, 0) for k in ('tcs', 'infosys', 'accenture', 'wipro', 'other'))
    lead = max(('tcs', 'infosys', 'accenture', 'wipro'), key=lambda k: votes.get(k, 0))
    n = len(responses)
    recommendation = 'Collect more responses'
    if n >= 20:
        recommendation = 'Prioritize general practice'
        if specific * 2 >= n:
            recommendation = 'Interview students about employer needs'
            if votes.get(lead, 0) >= 5:
                recommendation = 'Test a small ' + lead.upper() + ' practice set'
    paid = sum(counts['plan'].get(k, 0) for k in ('week49', 'month149', 'season299'))
    return dict(total=n, paid=paid, specific=specific, recommendation=recommendation, **counts)


def register_validation(app, db, current_user, owner, control, operation_error):
    @app.get('/placement-research')
    def read(authorization: str = Header(None)):
        return view(read_settings(db, current_user(authorization)))

    @app.put('/placement-research')
    def save(request: Change, authorization: str = Header(None)):
        user = current_user(authorization)
        try:
            if request.action == 'join':
                control.security_slot('college-join', user, 10, 3600)
            current = read_settings(db, user)
            data = change_settings(current, request, datetime.now(timezone.utc))
            saved = write_settings(db, user, current, data, request.expected_version)
            return view(saved['settings'])
        except Exception as error:
            return operation_error(error)

    @app.get('/admin/placement-research')
    def results(authorization: str = Header(None)):
        owner(authorization)
        rows = db.table('preparation_settings').select('user_id,research:settings->research').not_.is_(
            'settings->research', 'null').limit(101).execute().data
        if len(rows) > 100:
            raise HTTPException(503, 'Expand the research reporting limit before interpreting results.')
        responses = [row['research'] for row in rows if db.rpc(
            'pilot_excluded', {'uid': row['user_id']}).execute().data is False]
        name, _ = partner()
        cohort = student_pilot(db, name) if name else None
        return dict(success=True, survey=aggregate(responses), partner=name,
                    cohort=cohort if cohort and cohort['enrolled'] >= 5 else None)
