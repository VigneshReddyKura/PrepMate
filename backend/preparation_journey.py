"""Saved preparation goals and deterministic, owner-scoped dashboard journeys. No AI calls."""
from datetime import date, datetime, timedelta, timezone
from typing import Literal
from urllib.parse import urlencode

from fastapi import Header, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator
from postgrest.exceptions import APIError
from adaptive_learning import BANK, TOPICS, overview, plan as learning_plan
from coding_lab import PATHS, EXTRA, TASKS, selected_path


class Setup(BaseModel):
    expected_version: int = Field(strict=True, ge=0)
    target_role: str = Field(default='', max_length=200)
    stage: Literal['exploring', 'starting', 'practising', 'applying'] = 'starting'
    resume_status: Literal['have', 'build', 'later'] = 'have'
    status: Literal['complete', 'skipped'] = 'complete'

    interview_date: date | None = None
    daily_minutes: Literal[5, 15, 25, 30, 60] = 15
    experience: Literal['auto', 'beginner', 'intermediate', 'advanced'] = 'auto'
    objective: Literal['placement', 'internship', 'first-job', 'interview', 'explore'] = 'placement'
    pilot: bool = Field(default=False, strict=True)

    @field_validator('interview_date', mode='before')
    @classmethod
    def calendar_date(cls, value):
        if value is not None and (not isinstance(value, str) or date.fromisoformat(value).isoformat() != value):
            raise ValueError('Choose a calendar date.')
        return value

    @field_validator('target_role')
    @classmethod
    def trim_role(cls, value):
        return value.strip()

    @model_validator(mode='after')
    def role_required(self):
        if self.status == 'complete' and self.stage != 'exploring' and not self.target_role:
            raise ValueError('Choose a role or select exploring')
        return self


def read_settings(db, user):
    rows = db.table('preparation_settings').select('*').eq('user_id', user).execute().data
    return {'version': rows[0]['version'], **rows[0]['settings']} if rows else {
        'version': 0, 'target_role': '', 'stage': 'starting', 'resume_status': 'have', 'status': 'new'}


def register_preparation_settings(app, db, current_user, operation_error):
    @app.get('/preparation-settings')
    def get_settings(authorization: str = Header(None)):
        settings = read_settings(db, current_user(authorization))
        settings.pop('core_history', None)
        settings.pop('core_checkpoint', None)
        settings.pop('core_path', None)
        settings.pop('core_passed', None)
        settings.pop('lab_completions', None)
        settings.pop('mock_active', None)
        settings.pop('mock_history', None)
        settings.pop('mock_review', None)
        settings.pop('core_pilot', None)
        settings.pop('pilot_control', None)
        return {'success': True, 'settings': settings}

    @app.put('/preparation-settings')
    def save_settings(request: Setup, authorization: str = Header(None)):
        user = current_user(authorization)
        try:
            current = read_settings(db, user)
            settings = request.model_dump(mode='json', exclude={'expected_version'})
            # Older clients omit the new fields. Preserve them on legacy saves.
            for key in ('interview_date', 'daily_minutes', 'pilot', 'experience', 'objective'):
                if key not in request.model_fields_set and key in current:
                    settings[key] = current[key]
            if settings['pilot']:
                settings['pilot_since'] = current.get('pilot_since') or datetime.now(timezone.utc).isoformat()
            for key in ('research', 'college', 'college_since', 'core_history', 'core_checkpoint', 'core_path', 'core_passed', 'lab_completions', 'mock_active', 'mock_history', 'mock_review', 'core_pilot', 'pilot_control'):
                if key in current:
                    settings[key] = current[key]
            result = write_settings(db, user, current, settings, request.expected_version)
            result['settings'].pop('core_history', None)
            result['settings'].pop('core_checkpoint', None)
            result['settings'].pop('core_path', None)
            result['settings'].pop('core_passed', None)
            result['settings'].pop('lab_completions', None)
            result['settings'].pop('mock_active', None)
            result['settings'].pop('mock_history', None)
            result['settings'].pop('mock_review', None)
            result['settings'].pop('core_pilot', None)
            result['settings'].pop('pilot_control', None)
            return result
        except Exception as error: return operation_error(error)


def write_settings(db, user, current, settings, expected_version):
    if {k: v for k, v in current.items() if k != 'version'} == settings:
        return {'success': True, 'settings': current}
    if expected_version != current['version']:
        raise HTTPException(409, 'Your preparation settings changed in another tab. Reload the saved settings before trying again.')
    row = {'user_id': user, 'settings': settings, 'version': current['version'] + 1,
           'updated_at': datetime.now(timezone.utc).isoformat()}
    if current['version']:
        rows = db.table('preparation_settings').update(row).eq('user_id', user).eq('version', current['version']).execute().data
        if not rows: raise HTTPException(409, 'Your preparation settings changed elsewhere. Reload before saving.')
    else:
        try:
            db.table('preparation_settings').insert(row).execute()
        except APIError as error:
            if error.code == '23505': raise HTTPException(409, 'Your preparation settings were saved elsewhere. Reload before saving.')
            raise
    return {'success': True, 'settings': {'version': row['version'], **settings}}


def role_link(path, role):
    return path + ('?' + urlencode({'role': role}) if role else '')


def practice_snapshot(settings, learning, now):
    # Bounded, owner-only projection. Omit questions, choices, solutions,
    # pilot codes and the full learning checkpoint.
    active = settings.get('mock_active')
    pilot = settings.get('core_pilot')
    mission = None
    if pilot:
        start = datetime.fromisoformat(pilot['joined'])
        week = 1 + (now-start).days//7
        if 1 <= week <= 4:
            mission = dict(week=week, deadline=(start+timedelta(days=week*7)).isoformat(),
                           baseline=pilot.get('baseline') is not None,
                           followup=pilot.get('followup') is not None,
                           counts=pilot['weeks'][week-1])
    path = selected_path(settings)
    labs = PATHS[path][1]+EXTRA[path]
    next_lab = next((k for k in labs if k not in settings.get('core_passed', [])), None)
    return dict(
        version=1, limit=100, mission=mission,
        next_lab=dict(id=next_lab,title=TASKS[next_lab][0]) if next_lab else None,
        labs=settings.get('lab_completions', {}),
        topics={k:t['label'] for k,t in TOPICS.items()},
        index={k:q['topic'] for k,q in BANK.items()},
        learning={k:learning[k] for k in ('seen','recommended','reason','diagnostic','next_due')},
        skills=[{k:v for k,v in item.items() if k!='practice'} for item in learning['topics'] if item['seen']],
        history=[dict(id=q['id'],completed_at=q['completed_at'],count=len(q['questions']),correct=q.get('correct'))
                 for q in settings.get('core_history', [])],
        active=dict(track=active['track'],deadline=active['deadline']) if active else None,
        mocks=[dict(track=m['track'],completed=m['completed'],answered=m['answered'],minutes=max(1,round(m['elapsed']/60)))
               for m in settings.get('mock_history', [])])


def dashboard_journey(db, user, resume, plan, interviews, default_action):
    settings = read_settings(db, user)
    now = datetime.now(timezone.utc)
    adaptive = learning_plan(settings, now)
    learning = overview(settings, learning=adaptive)
    practice = practice_snapshot(settings, adaptive, now)
    enrolled = bool(settings.get('core_pilot'))
    settings.pop('core_history', None)
    settings.pop('core_checkpoint', None)
    settings.pop('core_path', None)
    settings.pop('core_passed', None)
    settings.pop('lab_completions', None)
    settings.pop('mock_active', None)
    settings.pop('mock_history', None)
    settings.pop('mock_review', None)
    settings.pop('core_pilot', None)
    settings.pop('pilot_control', None)
    goal = settings['target_role'] or ((plan or {}).get('roadmap_data') or {}).get('target_role') or (resume or {}).get('parsed_data', {}).get('target_role') or ''
    work = []
    ongoing = db.table('interview_sessions').select('id,created_at,completed,feedback').eq('user_id', user).eq(
        'completed', False).order('created_at', desc=True).limit(1).execute().data
    for session in ongoing:
        if not session.get('feedback'):
            work.append({'kind': 'interview', 'title': 'Continue your interview', 'detail': 'Your saved answers are ready to continue.',
                         'to': f'/interview?session={session["id"]}', 'saved_at': session.get('created_at')})
    builders = db.table('resume_builders').select('*').eq('user_id', user).order('updated_at', desc=True).limit(1).execute().data
    if builders:
        b = builders[0]; content = b['document']['content']
        work.append({'kind': 'resume', 'title': content.get('title') or 'Resume draft', 'detail': 'Open your saved resume workspace.',
                     'to': f'/resume/build?draft={b["id"]}', 'saved_at': b.get('updated_at')})
    letters = db.table('cover_letters').select('*').eq('user_id', user).order('updated_at', desc=True).limit(1).execute().data
    if letters:
        letter = letters[0]; inputs = letter['document']['inputs']
        work.append({'kind': 'letter', 'title': inputs.get('company_name') or 'Cover letter', 'detail': inputs.get('target_role') or 'Continue your application.',
                     'to': f'/cover-letter?letter={letter["id"]}', 'saved_at': letter.get('updated_at')})
    communication = db.table('communication_attempts').select('id,created_at,status,topic,assessment').eq(
        'user_id', user).order('created_at', desc=True).limit(1).execute().data
    feedback_action = None
    weak_answer = None  # Only answers below the 70% coaching mark need another try.
    for session in interviews:
        if session.get('completed') and not session.get('feedback'):
            work.append({'kind': 'report', 'title': 'Finish your interview report', 'detail': 'Your interview is saved. Request or retry its assessment.',
                           'to': f'/interview?session={session["id"]}', 'saved_at': session.get('created_at')})
        for review in sorted((session.get('feedback') or {}).get('reviews') or [], key=lambda r: r.get('score', 100)):
            task = review.get('practice_task') or {}
            if not task.get('completed') and not any(r.get('status') == 'completed' for r in review.get('retries') or []):
                number = review.get('question_number')
                if not isinstance(number, int) or number < 1:
                    continue
                link = {'title': 'Turn your interview feedback into practice',
                        'description': (review.get('gaps') or ['Review your answer, then try it again.'])[0],
                        'to': f'/interview?session={session["id"]}#question-{number}', 'label': 'Review and retry', 'reason': 'Based on your saved interview feedback'}
                feedback_action = feedback_action or link
                if review.get('score', 100) < 70:
                    weak_answer = weak_answer or link
    public_interviews = []
    for session in interviews:
        transcript = session.get('transcript') or []
        context = transcript[0].get('context') or {} if transcript else {}
        public_interviews.append({'id': session['id'], 'created_at': session.get('created_at'), 'score': session.get('score'),
                                  'completed': bool(session.get('completed')), 'has_feedback': bool(session.get('feedback')),
                                  'target_role': context.get('target_role') or ''})
    first_interview = next((w for w in work if w['kind'] in ('interview', 'report')), None)
    action = {**default_action, 'label': 'Continue preparation', 'reason': 'Based on your saved preparation'}
    if first_interview:
        action = {'title': first_interview['title'], 'description': first_interview['detail'], 'to': first_interview['to'],
                  'label': 'Continue saved interview', 'reason': 'Pick up where you left off'}
    elif settings['status'] == 'complete' and settings['stage'] == 'exploring' and not settings['target_role']:
        action = {'title': 'Find a role that fits your interests', 'description': 'Explore a direction before choosing what to practise.',
                  'to': '/explore-roles', 'label': 'Explore roles', 'reason': 'You are exploring your next direction'}
    elif not resume:
        draft = next((w for w in work if w['kind'] == 'resume'), None)
        if draft:
            action = {'title': 'Finish your resume draft', 'description': 'Review your details and select a resume for preparation.',
                      'to': draft['to'], 'label': 'Open resume draft', 'reason': 'You already have a saved draft'}
        elif settings['status'] == 'complete' and settings['resume_status'] == 'build':
            action = {'title': 'Build your first resume', 'description': 'Start with your projects, skills and education.',
                      'to': '/resume/build', 'label': 'Build a resume', 'reason': 'You chose to build a resume'}
        elif settings['status'] == 'complete' and settings['resume_status'] == 'later':
            action = {'title': 'Start with one minute of speaking practice', 'description': 'Choose a topic and practise explaining your thoughts. You can add a resume later.',
                      'to': '/communication', 'label': 'Practise speaking', 'reason': 'You chose to work on your resume later'}
    elif feedback_action:
        action = feedback_action
    elif settings['status'] == 'complete' and settings['stage'] == 'applying':
        action = {'title': 'Check your fit for a real job', 'description': 'Compare your selected resume with the job requirements before applying.',
                  'to': '/jd-match', 'label': 'Match a job description', 'reason': 'You are preparing applications'}
    elif settings['status'] == 'complete' and settings['stage'] == 'practising':
        action = {'title': 'Practise for your next interview', 'description': 'Use your selected resume to practise an answer and receive feedback.',
                  'to': role_link('/interview', goal), 'label': 'Start interview practice', 'reason': 'You are focusing on interview practice'}
    elif goal and (not plan or (plan.get('roadmap_data', {}).get('target_role') or '').casefold() != goal.casefold()):
        action = {'title': f'Plan your preparation for {goal}', 'description': 'Create a plan for your current goal. Your older plans stay saved.',
                  'to': role_link('/roadmap', goal), 'label': 'Create preparation plan', 'reason': 'Based on your target role'}
    elif action['to'] == '/interview':
        action['to'] = role_link('/interview', goal)
    try:
        cutoff = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
        activity = db.table('pilot_events').select('kind,occurred_at').eq('user_id', user).gte(
            'occurred_at', cutoff).order('occurred_at', desc=True).limit(500).execute().data
        activity = [{'kind': a['kind'], 'occurred_at': a['occurred_at']} for a in activity if a['kind'] != 'page_view']
    except Exception:
        activity = None  # An analytics outage must not block access to saved work.
    return {'practice': practice, 'in_core_pilot': enrolled, 'core_learning': learning, 'recent_activity': activity, 'settings': settings, 'target_role': goal, 'weak_answer': weak_answer, 'continue_work': work[:4], 'next_action': action,
            'interviews': public_interviews, 'communication': [{k: r.get(k) for k in ('id', 'created_at', 'topic', 'status')} for r in communication]}
