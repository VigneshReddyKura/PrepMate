"""Server-timed practice sets. One active mock per student, independent of quiz drafts."""
from datetime import datetime, timedelta, timezone
from random import SystemRandom
from uuid import UUID, uuid4

from fastapi import Header, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictInt

from core_pilot import record as record_pilot
from adaptive_learning import BANK, TOPICS, stamp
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
    return {k: row[k] for k in ('id','track','score','elapsed','answered','completed','expired')}


def catalog(settings):
    return dict(tracks={k:dict(name=name,topics=topics) for k,(name,topics) in TRACKS.items()},
                duration=DURATION, limit=LIMIT, active=settings.get('mock_active'),
                history=[summary(row) for row in settings.get('mock_history',[])], now=clock().isoformat())


def report(row):
    return dict(**row, solutions=[{k:BANK[q][k] for k in ('answer','explanation','reasons') if k in BANK[q]} for q in row['questions']])


class Answer(BaseModel):
    model_config = ConfigDict(extra='forbid')
    index: StrictInt = Field(ge=0, le=9)
    choice: StrictInt = Field(ge=0, le=3)


def update(db, user, *, track=None, identifier=None, answer=None):
    for _ in range(3):
        settings = read_settings(db, user)
        now = clock()
        data = {k:v for k,v in settings.items() if k != 'version'}
        history = data.get('mock_history', [])
        active = data.get('mock_active')
        result = None
        if track is not None:
            if track not in TRACKS:
                raise HTTPException(404, 'Unknown practice track.')
            if active:
                return dict(success=True, mocks=catalog(settings))
            data['mock_active'] = build(track, history, now)
        elif not active or active['id'] != str(identifier):
            existing = next((r for r in history if r['id']==str(identifier)), None)
            if existing:
                return dict(success=True, mocks=catalog(settings), result=report(existing))
            raise HTTPException(404, 'Mock not found. Reload to see your current progress.')
        elif answer is not None and now < stamp(active['deadline']):
            choices = active['choices'].copy()
            choices[answer.index] = answer.choice
            data['mock_active'] = {**active, 'choices':choices}
        else:
            end = min(now, stamp(active['deadline']))
            result = dict(**active, completed=end.isoformat(), expired=now>=stamp(active['deadline']),
                          elapsed=max(0,int((end-stamp(active['started'])).total_seconds())),
                          answered=sum(c is not None for c in active['choices']),
                          score=sum(BANK[k]['answer']==c for k,c in zip(active['questions'],active['choices'])))
            if result['answered']:
                record_pilot(data,'mocks',end,result)
            data.pop('mock_active')
            data['mock_history'] = [result,*history][:LIMIT]
        try:
            write_settings(db,user,settings,data,settings['version'])
            return dict(success=True, mocks=catalog(data), result=report(result) if result else None)
        except HTTPException as error:
            if error.status_code != 409:
                raise
    raise HTTPException(409, 'Progress changed in another tab. Reload and try again.')


def register_mocks(app, db, current_user):
    @app.get('/core/mocks')
    def status(authorization: str = Header(None)):
        return dict(success=True, mocks=catalog(read_settings(db,current_user(authorization))))

    @app.post('/core/mocks/start/{track}')
    def start(track: str, authorization: str = Header(None)):
        return update(db,current_user(authorization),track=track)

    @app.put('/core/mocks/{identifier}/answer')
    def choose(identifier: UUID, answer: Answer, authorization: str = Header(None)):
        return update(db,current_user(authorization),identifier=identifier,answer=answer)

    @app.post('/core/mocks/{identifier}/finish')
    def finish(identifier: UUID, authorization: str = Header(None)):
        return update(db,current_user(authorization),identifier=identifier)

    @app.get('/core/mocks/{identifier}')
    def review(identifier: UUID, authorization: str = Header(None)):
        settings = read_settings(db,current_user(authorization))
        for row in settings.get('mock_history',[]):
            if row['id']==str(identifier):
                return dict(success=True, result=report(row), mocks=catalog(settings))
        raise HTTPException(404, 'Mock report not found.')
