"""Private pilot telemetry, atomic AI reservations and explicit owner administration."""
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
import hashlib
import hmac
import json
import logging
import os
import re
import time
from typing import Literal
from uuid import UUID, uuid4

from fastapi import Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

log = logging.getLogger(__name__)
FEATURES = {'dashboard','resume','roadmap','interview','communication','pitch','job_match','cover_letter','jobs','account','core','other'}
AI_PATHS = {'parse-resume':'resume','generate-built-resume':'resume','build-resume-chat':'resume','generate-roadmap':'roadmap', 'generate-pitch':'pitch','match-jd':'job_match','start-interview':'interview','interview-message':'interview','end-interview':'interview','generate-cover-letter':'cover_letter'}

@dataclass
class RequestContext:
    id: str
    feature: str
    user_id: str | None = None
    bearer: str = ''
    ip: str = ''

context = ContextVar('prepmate_request', default=None)

def feature_for(path):
    first = path.strip('/').split('/')[0]
    if first in AI_PATHS: return AI_PATHS[first]
    return {'dashboard-summary':'dashboard','resume-builders':'resume','resumes':'resume','roadmaps':'roadmap','interviews':'interview','communication':'communication','cover-letters':'cover_letter','target-jobs':'jobs','preparation-settings':'account','preparation-resume':'resume','forgot-password':'account','reset-password':'account','refresh-session':'account','login':'account','signup':'account','confirm-email':'account','auth':'account'}.get(first,'other')

def is_admin(user):
    return user in {value.strip() for value in os.environ.get('PREPMATE_ADMIN_USER_IDS','').split(',') if value.strip()}

def bounded_env(name, default, low=1, high=100000):
    try: return min(max(int(os.environ.get(name,str(default))),low),high)
    except ValueError: return default

# Standard paid Gemini API estimates in USD. Explicit overrides, including {}, win.
DEFAULT_PRICES = '{"gemini-3.5-flash-lite":{"input_per_million":0.30,"output_per_million":2.50,"cached_input_per_million":0.03,"as_of":"2026-12-19"}}'


def token_value(meta, name):
    value = getattr(meta,name,None)
    return value if type(value) is int and value >= 0 else None

def estimate_usage(response, model):
    meta = getattr(response,'usage_metadata',None)
    usage = {'input_tokens':token_value(meta,'prompt_token_count'),'output_tokens':token_value(meta,'candidates_token_count'),
             'thought_tokens':token_value(meta,'thoughts_token_count'),'cached_tokens':token_value(meta,'cached_content_token_count')}
    cost, rates = None, None
    try:
        config = json.loads(os.environ.get('AI_MODEL_PRICES') or DEFAULT_PRICES).get(model)
        if config and usage['input_tokens'] is not None and usage['output_tokens'] is not None:
            input_rate = Decimal(str(config['input_per_million'])); output_rate = Decimal(str(config['output_per_million']))
            cached = usage['cached_tokens'] or 0
            cached_rate = Decimal(str(config['cached_input_per_million'])) if cached else Decimal(0)
            if all(rate.is_finite() and rate >= 0 for rate in (input_rate,output_rate,cached_rate)) and cached <= usage['input_tokens']:
                cost = float(((usage['input_tokens']-cached)*input_rate + cached*cached_rate + (usage['output_tokens']+(usage['thought_tokens'] or 0))*output_rate)/1000000)
                rates = {k:config[k] for k in ('input_per_million','output_per_million','cached_input_per_million','as_of') if k in config}
    except (KeyError, ValueError, TypeError, InvalidOperation): pass
    return {**usage,'estimated_usd':cost,'rates':rates}

# Separate operations so campus signups do not consume login or refresh slots.
AUTH_LANES = {
    '/signup': 'signup', '/login': 'login', '/refresh-session': 'refresh',
    '/forgot-password': 'mail', '/resend-confirmation': 'mail',
    '/reset-password': 'reset', '/confirm-email': 'confirm', '/auth/google': 'google',
}
# Requests allowed per network address in ten minutes. A campus shares one address,
# so these only bound volume. Failed passwords have their own lower limit below.
LANE_LIMITS = {'signup': 200, 'login': 600, 'refresh': 600, 'mail': 60, 'reset': 60,
               'confirm': 300, 'google': 600}
LOGIN_FAILURES = 60
LOGIN_FAILURE_WINDOW = 600


class PilotControl:
    def __init__(self,db): self.db = db

    async def middleware(self,request,call_next,verify):
        started = time.monotonic()
        ctx = RequestContext(str(uuid4()),feature_for(request.url.path),ip=request.client.host if request.client else 'unknown')
        token = context.set(ctx)
        response = None
        try:
            header = request.headers.get('authorization','')
            # Public auth endpoints use isolated auth clients and never inherit a student's session.
            lane = AUTH_LANES.get(request.url.path.rstrip('/'))
            if lane:
                await run_in_threadpool(self.security_slot, 'auth-ip-' + lane, ctx.ip, LANE_LIMITS[lane], 600)
            elif header:
                ctx.user_id = await run_in_threadpool(verify, header)
                ctx.bearer = header
            response = await call_next(request)
            response.headers['X-Request-ID'] = ctx.id
            return response
        except HTTPException as error:
            response = JSONResponse({'success':False,'error':error.detail},status_code=error.status_code,headers=error.headers)
            response.headers['X-Request-ID'] = ctx.id
            return response
        finally:
            status = response.status_code if response else 500
            if status >= 500 or status == 429:
                route = getattr(request.scope.get('route'), 'path', ctx.feature)
                log.warning('request_failed id=%s method=%s route=%s status=%d ms=%d',
                            ctx.id, request.method, lane or route, status, int((time.monotonic()-started)*1000))
            if ctx.user_id or ctx.feature == 'account':
                try:
                    await run_in_threadpool(lambda:self.db.table('app_requests').insert({'id':ctx.id,'user_id':ctx.user_id,'feature':ctx.feature,
                        'status':response.status_code if response else 500,'duration_ms':max(0,int((time.monotonic()-started)*1000))}).execute())
                except Exception as error: log.warning('Request measurement unavailable (%s)',type(error).__name__)
            context.reset(token)

    def security_key(self,kind,value):
        secret = os.environ.get('SECURITY_HASH_SECRET') or os.environ.get('SUPABASE_SECRET_KEY','')
        if not secret: raise HTTPException(503,'Security checks are temporarily unavailable. Please try again.')
        return kind + ':' + hmac.new(secret.encode(),str(value).strip().lower().encode(),hashlib.sha256).hexdigest()

    def check_login_failures(self):
        """Stop password guessing from one address without counting successful sign-ins."""
        ctx = context.get()
        key = self.security_key('login-failed-ip', ctx.ip if ctx else 'unknown')
        try:
            rows = self.db.table('security_buckets').select('hits,expires_at').eq('key',key).execute().data
            expires = rows[0]['expires_at'] if rows else None
            # PostgREST trims trailing zeros, which Python 3.10 cannot parse. Seconds are enough.
            if isinstance(expires,str): expires = datetime.fromisoformat(re.sub(r'\.\d+','',expires).replace('Z','+00:00'))
            left = (expires-datetime.now(timezone.utc)).total_seconds() if expires else 0
            blocked = left > 0 and rows[0]['hits'] >= LOGIN_FAILURES
        except Exception as error:
            log.error("Rate check unavailable (%s) id=%s", type(error).__name__, getattr(ctx, "id", None))
            raise HTTPException(503,'Security checks are temporarily unavailable. Please try again.')
        if blocked: raise HTTPException(429,'Too many requests. Please wait before trying again.',headers={'Retry-After':str(int(left)+1)})

    def record_login_failure(self):
        ctx = context.get()
        self.security_slot('login-failed-ip', ctx.ip if ctx else 'unknown', LOGIN_FAILURES, LOGIN_FAILURE_WINDOW)

    def security_slot(self,kind,value,limit,seconds):
        key = self.security_key(kind,value)
        try: allowed = self.db.rpc('take_security_slot',{'p_key':key,'p_limit':limit,'p_seconds':seconds}).execute().data
        except Exception as error:
            log.error("Rate check unavailable (%s) id=%s", type(error).__name__, getattr(context.get(), "id", None))
            raise HTTPException(503,'Security checks are temporarily unavailable. Please try again.')
        if allowed is not True: raise HTTPException(429,'Too many requests. Please wait before trying again.',headers={'Retry-After':str(seconds)})

    def generate(self,provider,model,contents,config):
        ctx = context.get()
        text_size = len(contents.encode('utf-8')) if isinstance(contents,str) else sum(len(getattr(part,'text','').encode('utf-8')) for part in contents if isinstance(getattr(part,'text',None),str))
        if text_size > 512000: raise HTTPException(413,'This preparation context is too long. Shorten it before trying again.')
        config = {**config,'max_output_tokens':bounded_env('AI_MAX_OUTPUT_TOKENS',8192,512,16384)}
        call_id = str(uuid4())
        if ctx and ctx.user_id:
            try:
                budget = float(os.environ.get('AI_DAILY_ESTIMATED_BUDGET_USD','0'))
                if not 0 <= budget < 1000000: budget = 0
                allowed = self.db.rpc('reserve_ai_call',{'p_id':call_id,'p_request':ctx.id,'p_user':ctx.user_id,'p_feature':ctx.feature,'p_model':model,
                    'p_daily':bounded_env('AI_DAILY_CALL_LIMIT',40),'p_global':bounded_env('AI_GLOBAL_DAILY_CALL_LIMIT',1000),
                    'p_per_request':bounded_env('AI_PER_REQUEST_CALL_LIMIT',8,1,20),'p_budget':budget}).execute().data
            except Exception: raise HTTPException(503,'AI usage checks are temporarily unavailable. Your saved work is safe; try again later.')
            if allowed is not True: raise HTTPException(429,'The AI usage allowance has been reached. Saved work is still available; try after the daily allowance resets.')
        started = time.monotonic()
        try:
            response = provider(model=model,contents=contents,config=config)
        except Exception:
            self.finish(call_id,ctx,{'status':'failed','duration_ms':int((time.monotonic()-started)*1000)})
            raise
        self.finish(call_id,ctx,{'status':'completed','duration_ms':int((time.monotonic()-started)*1000),**estimate_usage(response,model)})
        return response

    def finish(self,identifier,ctx,fields):
        if not ctx or not ctx.user_id: return
        try: self.db.table('ai_calls').update(fields).eq('id',identifier).eq('user_id',ctx.user_id).execute()
        except Exception as error: log.warning('AI usage measurement unavailable (%s)',type(error).__name__)

    def event(self,kind,resource,user=None,feature=None):
        ctx = context.get(); user = user or (ctx.user_id if ctx else None)
        if not user: return
        try:
            self.db.table('pilot_events').upsert({'id':str(uuid4()),'user_id':user,'kind':kind,'feature':feature or (ctx.feature if ctx else 'other'),
                'resource_key':str(resource)[:160]},on_conflict='user_id,kind,resource_key',ignore_duplicates=True).execute()
        except Exception as error: log.warning('Activity measurement unavailable (%s)',type(error).__name__)

class PageView(BaseModel):
    id: UUID
    feature: Literal['dashboard','resume','roadmap','interview','communication','pitch','job_match','cover_letter','jobs']

class UserReport(BaseModel):
    id: UUID
    feature: Literal['dashboard','resume','roadmap','interview','communication','pitch','job_match','cover_letter','jobs','account','core','other']
    category: Literal['problem','useful','not_useful','suggestion']
    message: str = Field(default='',max_length=2000)

class ReportStatus(BaseModel):
    status: Literal['new','reviewing','resolved']

class AccountFlag(BaseModel):
    excluded: bool


def register_pilot(app,control,current_user,operation_error):
    db = control.db
    def owner(authorization):
        user = current_user(authorization)
        if not is_admin(user): raise HTTPException(403,'This console is available only to the project owner.')
        return user

    from core_pilot import register_controlled
    register_controlled(app, db, current_user, owner, control)
    from validation_pilot import register_validation
    register_validation(app, db, current_user, owner, control, operation_error)

    @app.post('/activity/view')
    def page_view(request:PageView,authorization:str=Header(None)):
        user=current_user(authorization)
        control.event('page_view',request.id,user,request.feature)
        return {'success':True}

    @app.post('/feedback')
    def feedback(request:UserReport,authorization:str=Header(None)):
        user=current_user(authorization)
        try:
            previous=db.table('user_reports').select('*').eq('id',str(request.id)).eq('user_id',user).execute().data
            if previous:
                if any(previous[0].get(k,'') != getattr(request,k) for k in ('feature','category','message')):raise HTTPException(409,'This report was already submitted with different details. Start a new report.')
                return {'success':True,'report_id':str(request.id)}
            control.security_slot('feedback-user',user,10,86400)
            db.table('user_reports').insert({**request.model_dump(mode='json'),'user_id':user}).execute()
            return {'success':True,'report_id':str(request.id)}
        except Exception as error:return operation_error(error)

    @app.get('/feedback')
    def my_feedback(authorization:str=Header(None)):
        user=current_user(authorization)
        return {'success':True,'reports':db.table('user_reports').select('id,feature,category,status,created_at').eq('user_id',user).order('created_at',desc=True).limit(20).execute().data}

    @app.get('/account/capabilities')
    def capabilities(authorization:str=Header(None)):
        user=current_user(authorization)
        return {'success':True,'is_admin':is_admin(user)}

    @app.get('/account/usage')
    def usage(authorization:str=Header(None)):
        user=current_user(authorization)
        # UTC daily boundaries match the database reservation function.
        now=datetime.now(timezone.utc); since=now.replace(hour=0,minute=0,second=0,microsecond=0)
        rows=db.table('ai_calls').select('id').eq('user_id',user).gte('created_at',since.isoformat()).execute().data
        limit=bounded_env('AI_DAILY_CALL_LIMIT',40)
        return {'success':True,'calls_today':len(rows),'daily_limit':limit,'remaining':max(0,limit-len(rows)),
                'resets_at':(since+timedelta(days=1)).isoformat(),'note':'One assessment can need multiple AI calls, including retries. Saved work remains available.'}

    @app.get('/admin/analytics')
    def analytics(days:int=30,authorization:str=Header(None)):
        owner(authorization)
        if days not in (7,30,90):raise HTTPException(422,'Choose a 7, 30 or 90 day window.')
        try:
            result=db.rpc('pilot_summary',{'p_days':days}).execute().data
            return {'success':True,'analytics':result,'pricing_note':'Configured token-price estimates, not an invoice. Unpriced calls are unknown, not free.',
                    'coverage_note':'Practice events and authenticated page views start at tracking_started_at. Historical totals come from saved records. Test-labelled and explicitly excluded accounts are omitted.',
                    'limits':{'daily_calls':bounded_env('AI_DAILY_CALL_LIMIT',40),'global_daily_calls':bounded_env('AI_GLOBAL_DAILY_CALL_LIMIT',1000)}}
        except Exception as error:return operation_error(error)

    @app.get('/admin/student-pilot')
    def cohort(authorization: str = Header(None)):
        owner(authorization)
        from student_pilot import student_pilot
        return student_pilot(db)

    @app.get('/admin/feedback')
    def reports(authorization:str=Header(None)):
        owner(authorization)
        return {'success':True,'reports':db.table('user_reports').select('*').order('created_at',desc=True).limit(100).execute().data}

    @app.patch('/admin/feedback/{identifier}')
    def report_status(identifier:UUID,request:ReportStatus,authorization:str=Header(None)):
        owner(authorization)
        rows=db.table('user_reports').update({'status':request.status,'updated_at':datetime.now(timezone.utc).isoformat()}).eq('id',str(identifier)).execute().data
        if not rows:raise HTTPException(404,'Feedback report not found.')
        return {'success':True}

    @app.put('/admin/accounts/{identifier}/exclusion')
    def exclude(identifier:UUID,request:AccountFlag,authorization:str=Header(None)):
        owner(authorization)
        try:db.auth.admin.get_user_by_id(str(identifier))
        except Exception:raise HTTPException(404,'Account not found.')
        db.table('account_flags').upsert({'user_id':str(identifier),'excluded':request.excluded},on_conflict='user_id').execute()
        return {'success':True}
