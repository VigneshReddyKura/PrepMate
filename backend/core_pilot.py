"""A separate invitation-only, four-week Core pilot. All times are UTC."""
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import hashlib
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import UUID, uuid4

from fastapi import Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool

from preparation_journey import read_settings, write_settings

DAY = timedelta(days=1)
CONSENT = 'core-1'


def clock():
    return datetime.now(timezone.utc)


def coordinator():
    # One shared allocation across all API workers and admin logins.
    try:
        return str(UUID(os.environ.get('PREPMATE_ADMIN_USER_IDS','').split(',')[0].strip()))
    except ValueError:
        return None


def digest(code):
    return hashlib.sha256(code.strip().encode()).hexdigest()


def available(batch, now):
    return bool(batch and batch['open'] and batch['unused'] and
                now < datetime.fromisoformat(batch['closes']))


def public_status(batch, now):
    return dict(open=available(batch,now), consent=CONSENT,
                closes=batch.get('closes') if batch else None)


def admin_status(batch, now):
    if not batch:
        return dict(prepared=False, configured=bool(coordinator()))
    return dict(prepared=True, capacity=batch['capacity'], remaining=len(batch['unused']),
                revision=batch['revision'], expired=bool(batch['closes'] and
                now >= datetime.fromisoformat(batch['closes'])), **public_status(batch,now))


def view(member, now):
    if not member:
        return None
    start=datetime.fromisoformat(member['joined'])
    return dict(joined=member['joined'], ends=(start+28*DAY).isoformat(),
                week=min(5,1+(now-start).days//7), weeks=member['weeks'],
                baseline=member.get('baseline'), followup=member.get('followup'),
                useful=member.get('useful'))


def record(data, kind, now, mock=None):
    """Update bounded counts inside the same transaction as the completed action."""
    member=data.get('core_pilot')
    if not member:
        return
    start=datetime.fromisoformat(member['joined'])
    week=(now-start).days//7
    if not 0 <= week < 4:
        return
    if mock and datetime.fromisoformat(mock['started']) < start:
        return
    member={**member, 'weeks':[dict(w) for w in member['weeks']]}
    member['weeks'][week][kind]+=1
    if now < start+DAY:
        member['activated']=True
    if mock and mock['track']=='general' and mock['answered']==10 and week in (0,3):
        member.setdefault('baseline' if week==0 else 'followup',mock['score'])
    data['core_pilot']=member


def metric(count, total):
    # Never expose a small positive cell or a small non-zero complement.
    if total < 5 or 0 < count < 5 or 0 < total-count < 5:
        return None
    return dict(count=count,total=total)


def summarize(members, now):
    def eligible(days):
        return [m for m in members if datetime.fromisoformat(m['joined'])+DAY*days<=now]
    def rate(group, predicate):
        return metric(sum(bool(predicate(m)) for m in group),len(group))
    pairs=[m['followup']-m['baseline'] for m in members if 'baseline' in m and 'followup' in m]
    responses=[m for m in members if 'useful' in m]
    return dict(enrolled=len(members), activation=rate(eligible(1),lambda m:m.get('activated')),
                weeks=[rate(eligible((i+1)*7),lambda m:any(m['weeks'][i].values())) for i in range(4)],
                baseline=rate(eligible(7),lambda m:'baseline' in m),
                paired=rate(eligible(28),lambda m:'baseline' in m and 'followup' in m),
                change=round(10*sum(pairs)/len(pairs),1) if len(pairs)>=5 else None,
                helpful=rate(responses,lambda m:m['useful']))


def aggregate(db,batch,now):
    rows=db.table('preparation_settings').select('user_id,member:settings->core_pilot').eq(
        'settings->core_pilot->>batch',batch['id']).limit(51).execute().data
    if len(rows)>50:
        raise HTTPException(503,'Check cohort size before viewing results.')
    def eligible(row):
        if now-datetime.fromisoformat(row['member']['joined'])>=90*DAY:
            return None
        if db.rpc('pilot_excluded',{'uid':row['user_id']}).execute().data is False:
            return row['member']
        return None

    # Bound concurrent exclusion lookups and fail the report on any database error.
    with ThreadPoolExecutor(max_workers=4) as workers:
        members=[m for m in workers.map(eligible,rows) if m]
    return summarize(members,now)


def modify(db,uid,fn):
    # Always re-evaluate availability after a conflicting claim or an owner pause.
    for _ in range(5):
        current=read_settings(db,uid)
        data=deepcopy({k:v for k,v in current.items() if k!='version'})
        result=fn(data)
        try:
            write_settings(db,uid,current,data,current['version'])
            return result
        except HTTPException as exc:
            if exc.status_code!=409:
                raise
    raise HTTPException(409,'Another update is in progress. Reload and try again.')


class Command(BaseModel):
    model_config=ConfigDict(extra='forbid')
    action: Literal['prepare','open','pause','replace']
    capacity: int = Field(default=40,strict=True,ge=30,le=50)
    revision: str = Field(default='',max_length=40)


class Join(BaseModel):
    model_config=ConfigDict(extra='forbid')
    code: str = Field(min_length=1,max_length=80)
    agree: StrictBool
    consent: str = Field(max_length=20)


class Rating(BaseModel):
    model_config=ConfigDict(extra='forbid')
    useful: StrictBool | None


def manage(data,command):
    now=clock()
    batch=data.get('pilot_control')
    if not batch and command.action=='prepare':
        batch=dict(id=str(uuid4()),capacity=command.capacity,open=False,closes=None)
    elif not batch or command.action=='prepare' or command.revision!=batch['revision']:
        raise HTTPException(409,'Pilot settings changed. Refresh the controls.')
    elif batch['closes'] and now>=datetime.fromisoformat(batch['closes']):
        raise HTTPException(409,'Enrollment has ended.')
    codes=[]
    if command.action in ('prepare','replace'):
        if batch['open']:
            raise HTTPException(409,'Pause enrollment before replacing unused codes.')
        size=command.capacity if command.action=='prepare' else len(batch['unused'])
        codes=[secrets.token_hex(12) for _ in range(size)]
        batch['unused']=[digest(code) for code in codes]
    elif command.action=='open':
        if not batch['unused']:
            raise HTTPException(409,'All invitations have been used.')
        batch['closes']=batch['closes'] or (now+7*DAY).isoformat()
        batch['open']=True
    else:
        batch['open']=False
    batch['revision']=str(uuid4())
    data['pilot_control']=batch
    return dict(success=True,status=admin_status(batch,now),codes=codes)


def register_controlled(app, db, current_user, owner, control):
    def batch():
        uid=coordinator()
        if not uid:
            return None
        rows=db.table('preparation_settings').select('control:settings->pilot_control').eq(
            'user_id',uid).execute().data
        return rows[0].get('control') if rows else None

    @app.get('/admin/core-pilot')
    def overview(response:Response, authorization:str=Header(None)):
        owner(authorization)
        response.headers['Cache-Control']='no-store'
        return dict(success=True,status=admin_status(batch(),clock()))

    @app.get('/admin/core-pilot/results')
    def results(response:Response, authorization:str=Header(None)):
        owner(authorization)
        response.headers['Cache-Control']='no-store'
        config=batch()
        if not config:
            raise HTTPException(409,'Prepare invitations first.')
        return dict(success=True,results=aggregate(db,config,clock()))

    @app.post('/admin/core-pilot')
    def admin(request:Command,response:Response,authorization:str=Header(None)):
        owner(authorization)
        response.headers['Cache-Control']='no-store'
        if not coordinator():
            raise HTTPException(503,'Configure a primary owner first.')
        return modify(db,coordinator(),lambda data:manage(data,request))

    @app.get('/core-pilot')
    def read(response:Response, authorization:str=Header(None)):
        uid=current_user(authorization)
        response.headers['Cache-Control']='no-store'
        member=read_settings(db,uid).get('core_pilot')
        return dict(success=True,member=view(member,clock()),**public_status(None if member else batch(),clock()))

    @app.post('/core-pilot/join')
    def join(request:Join,authorization:str=Header(None)):
        uid=current_user(authorization)
        if not request.agree or request.consent!=CONSENT:
            raise HTTPException(422,'Read the current pilot terms and agree before joining.')
        control.security_slot('core-pilot-join',uid,10,3600)
        existing=read_settings(db,uid).get('core_pilot')
        if existing:
            return dict(success=True,member=view(existing,clock()))
        primary=coordinator()
        if not primary or primary==uid:
            raise HTTPException(409,'Enrollment is unavailable for this account.')
        token=digest(request.code)

        def claim(data):
            config=data.get('pilot_control')
            if not available(config,clock()) or token not in config['unused']:
                raise HTTPException(400,'Enrollment is closed or this invitation is invalid or already used.')
            config['unused'].remove(token)
            return config['id']

        # Reserve before enrolling. A failed second write must never reissue a possibly used seat.
        batch_id=modify(db,primary,claim)
        def enroll(data):
            member=data.setdefault('core_pilot',dict(batch=batch_id,consent=CONSENT,
                joined=clock().isoformat(),weeks=[dict(quizzes=0,labs=0,mocks=0) for _ in range(4)]))
            return dict(success=True,member=view(member,clock()))
        return modify(db,uid,enroll)

    @app.put('/core-pilot/rating')
    def rate(request:Rating,authorization:str=Header(None)):
        def save(data):
            member=data.get('core_pilot')
            if not member:
                raise HTTPException(409,'Join the pilot before giving feedback.')
            if request.useful is None:
                member.pop('useful',None)
            elif clock()>=datetime.fromisoformat(member['joined'])+28*DAY:
                raise HTTPException(409,'The feedback period has ended.')
            else:
                member['useful']=request.useful
            return dict(success=True,member=view(member,clock()))
        return modify(db,current_user(authorization),save)

    @app.delete('/core-pilot')
    def leave(authorization:str=Header(None)):
        def remove(data):
            data.pop('core_pilot',None)
            return dict(success=True,member=None,withdrawn=True)
        return modify(db,current_user(authorization),remove)
