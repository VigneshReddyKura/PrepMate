"""Server-timed practice sets. One active mock per student, independent of quiz drafts."""
from datetime import datetime, timedelta, timezone
from random import SystemRandom
from uuid import UUID, uuid4

from fastapi import Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from typing import Annotated

from core_pilot import record as record_pilot
from adaptive_learning import BANK, TOPICS, replay, stamp
import company_mocks as company
import pace
from mistakes import keep, traps
from preparation_journey import read_settings, write_settings

TRACKS = {
    'general': ('General placement', ['rates','reason','charts','arrays','sql']),
    'mixed': ('Mixed skills', ['verbal','percent','dbms','complexity','tracing']),
    'tcs': ('TCS', ['aptitude','reason','counting','tracing','arrays']),
    'infosys': ('Infosys', ['sets','reason','rates','structures','python']),
    'accenture': ('Accenture', ['charts','bits','network','web','tracing']),
    'wipro': ('Wipro', ['counting','rates','charts','oop','testing']),
}
DURATION = 600
LIMIT = 20
REVIEW_LIMIT = 100
rng = SystemRandom()


def clock():
    return datetime.now(timezone.utc)


def build(track, history, now):
    previous = next((row['questions'] for row in history if row['track']==track), [])
    questions = []
    for index, topic in enumerate(TRACKS[track][1]):
        for level in ('Foundation', 'Challenge' if index >= 3 else 'Intermediate'):
            pool = [q['id'] for q in TOPICS[topic]['items']
                    if q['difficulty']==level and q['id'] not in previous]
            questions.append(rng.choice(pool))
    rng.shuffle(questions)
    return dict(id=str(uuid4()), track=track, questions=questions, choices=[None]*len(questions),
                started=now.isoformat(), deadline=(now+timedelta(seconds=DURATION)).isoformat())


def summary(row):
    out = {k: row[k] for k in ('id','track','score','elapsed','answered','completed','expired')}
    out['total'] = len(row['questions'])
    if 'sections' in row:
        out.update(mode=row['mode'], sections=row['sections'])
    return out


def catalog(settings):
    now = clock()
    active = settings.get('mock_active')
    if active and 'sections' in active:
        active = company.advance(active, now)
    return dict(companies=company.catalog(), tracks={k:dict(name=name,topics=topics) for k,(name,topics) in TRACKS.items()},
                duration=DURATION, limit=LIMIT, timing=True, active=active,
                history=[summary(row) for row in settings.get('mock_history',[])], now=now.isoformat())


def seen_questions(settings):
    seen = set(replay(settings.get('core_checkpoint',{}), settings.get('core_history',[])))
    return seen | {k for row in settings.get('mock_history',[]) for k in row['questions']}


def report(row):
    return dict(**row, pace=paces(row), solutions=[{**{k:BANK[q][k] for k in ('answer','explanation','reasons') if k in BANK[q]}, 'traps':traps(q)} for q in row['questions']])


def paces(row):
    """Timing for each section, or None where the browser sent no times."""
    if 'seconds' not in row:
        return None
    sections = row.get('sections') or [dict(key=row['track'], count=len(row['questions']), seconds=DURATION, elapsed=row['elapsed'])]
    out, start = [], 0
    for sec in sections:
        span = slice(start, start+sec['count'])
        found = pace.section(row['questions'][span], row['choices'][span], row['seconds'][span], sec['seconds'], sec['elapsed'], BANK)
        out.append(dict(key=sec['key'], **found, advice=pace.advice(found)) if found else None)
        start += sec['count']
    return out if any(out) else None


Spent = Annotated[dict[Annotated[int, Field(ge=0, le=99)], Annotated[StrictInt, Field(ge=0, le=7200)]], Field(max_length=100)]


class Times(BaseModel):
    model_config = ConfigDict(extra='forbid')
    spent: Spent | None = None


class Answer(Times):
    index: StrictInt = Field(ge=0, le=99)
    choice: StrictInt = Field(ge=0, le=3)


def update(db, user, *, track=None, section=None, identifier=None, answer=None, finish_section=None, spent=None):
    for _ in range(3):
        settings = read_settings(db, user)
        now = clock()
        data = {k:v for k,v in settings.items() if k != 'version'}
        history = data.get('mock_history', [])
        active = data.get('mock_active')
        result = None
        if track is not None:
            sections = [s['key'] for s in company.COMPANIES[track]['sections']] if track in company.COMPANIES else []
            if (track not in TRACKS and not sections) or (section is not None and section not in sections):
                raise HTTPException(404, 'Unknown practice track.')
            if active:
                return dict(success=True, mocks=catalog(settings))
            data['mock_active'] = build(track, history, now) if not sections else dict(
                id=str(uuid4()), **company.build(track, section, BANK, TOPICS, seen_questions(settings), now, rng))
        elif not active or active['id'] != str(identifier):
            existing = next((r for r in history if r['id']==str(identifier)), None)
            if existing:
                return dict(success=True, mocks=catalog(settings), result=report(existing))
            raise HTTPException(404, 'Mock not found. Reload to see your current progress.')
        elif answer is not None and answer.index >= len(active['questions']):
            raise HTTPException(422, 'Unknown question.')
        elif 'sections' in active:
            active = timed(active, spent)
            current = company.advance(active, now, finish_section)
            over = current['current'] == len(current['sections'])
            if answer is not None and not over:
                start, end = company.bounds(current, current['current'])
                if not start <= answer.index < end:
                    # The section closed first. Show the student where they are now.
                    return dict(success=True, mocks=catalog(settings), late=True)
                choices = current['choices'].copy()
                choices[answer.index] = answer.choice
                current['choices'] = choices
            if not over and (answer is not None or finish_section is not None):
                data['mock_active'] = current
            else:
                result = company_result(current, now, over)
                if result['answered']:
                    record_pilot(data,'mocks',stamp(result['completed']),result)
                missed = {k:result['completed'] for k,c in zip(result['questions'],result['choices']) if c is not None and c != BANK[k]['answer']}
                right = {k for k,c in zip(result['questions'],result['choices']) if c == BANK[k]['answer']}
                older = {k:v for k,v in data.get('mock_review',{}).items() if k not in missed and k not in right}
                data['mock_review'] = dict(list({**missed,**older}.items())[:REVIEW_LIMIT])
                data.pop('mock_active')
                retire(data, [result,*history])
        elif answer is not None and now < stamp(active['deadline']):
            active = timed(active, spent)
            choices = active['choices'].copy()
            choices[answer.index] = answer.choice
            data['mock_active'] = {**active, 'choices':choices}
        else:
            active = timed(active, spent)
            end = min(now, stamp(active['deadline']))
            result = dict(**active, completed=end.isoformat(), expired=now>=stamp(active['deadline']),
                          elapsed=max(0,int((end-stamp(active['started'])).total_seconds())),
                          answered=sum(c is not None for c in active['choices']),
                          score=sum(BANK[k]['answer']==c for k,c in zip(active['questions'],active['choices'])))
            if result['answered']:
                record_pilot(data,'mocks',end,result)
            data.pop('mock_active')
            retire(data, [result,*history])
        try:
            write_settings(db,user,settings,data,settings['version'])
            return dict(success=True, mocks=catalog(data), result=report(result) if result else None)
        except HTTPException as error:
            if error.status_code != 409:
                raise
    raise HTTPException(409, 'Progress changed in another tab. Reload and try again.')


def timed(active, spent):
    if not spent:
        return active
    limit = max((s['seconds'] for s in active.get('sections', [])), default=DURATION)
    return {**active, 'seconds': pace.clean(active.get('seconds') or [None]*len(active['questions']), spent, limit)}


def retire(data, rows):
    data['mock_history'] = rows[:LIMIT]
    if rows[LIMIT:]:
        data['mistake_log'] = keep(data, rows[LIMIT:], 'completed')


def company_result(current, now, over):
    """Score each section. Ending early closes the open section now and skips the rest."""
    if not over:
        current = company.advance(current, now, current['current'])
        # Sections never opened keep no end time, so they report no time spent.
    rows = company.results(current, BANK)
    end = min(now, stamp(current['deadline'])) if over else now
    return dict(id=current['id'], track=current['track'], mode=current['mode'], questions=current['questions'], choices=current['choices'],
                started=current['started'], deadline=current['deadline'], completed=end.isoformat(), sections=rows, **({'seconds': current['seconds']} if 'seconds' in current else {}),
                expired=over and now >= stamp(current['deadline']) and rows[-1]['elapsed'] >= rows[-1]['seconds'],
                elapsed=sum(r['elapsed'] for r in rows), answered=sum(r['answered'] for r in rows), score=sum(r['score'] for r in rows))


def register_mocks(app, db, current_user):
    @app.get('/core/mocks')
    def status(authorization: str = Header(None)):
        return dict(success=True, mocks=catalog(read_settings(db,current_user(authorization))))

    @app.post('/core/mocks/start/{track}')
    def start(track: str, section: str | None = None, authorization: str = Header(None)):
        return update(db,current_user(authorization),track=track,section=section)

    @app.put('/core/mocks/{identifier}/answer')
    def choose(identifier: UUID, answer: Answer, authorization: str = Header(None)):
        return update(db,current_user(authorization),identifier=identifier,answer=answer,spent=answer.spent)

    @app.post('/core/mocks/{identifier}/sections/{number}/finish')
    def finish_section(identifier: UUID, number: int, times: Times | None = None, authorization: str = Header(None)):
        # Naming the section makes a repeated click harmless.
        return update(db,current_user(authorization),identifier=identifier,finish_section=number,spent=times and times.spent)

    @app.post('/core/mocks/{identifier}/finish')
    def finish(identifier: UUID, times: Times | None = None, authorization: str = Header(None)):
        return update(db,current_user(authorization),identifier=identifier,spent=times and times.spent)

    @app.get('/core/mocks/{identifier}')
    def review(identifier: UUID, authorization: str = Header(None)):
        settings = read_settings(db,current_user(authorization))
        for row in settings.get('mock_history',[]):
            if row['id']==str(identifier):
                return dict(success=True, result=report(row), mocks=catalog(settings))
        raise HTTPException(404, 'Mock report not found.')
