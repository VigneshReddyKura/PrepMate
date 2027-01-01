"""Read-only student insights computed from saved evidence, never generated scores."""
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import Header
from adaptive_learning import BANK, TOPICS, overview, plan
from mistakes import diagnose, headline
from preparation_journey import read_settings
from interview_learning import RUBRIC_VERSION
from communication_assessment import RUBRIC_VERSION as SPEAKING_VERSION

DIMENSIONS = {'relevance': 40, 'reasoning': 30, 'examples': 20, 'structure': 10}
LABELS = {'relevance': 'Relevance and accuracy', 'reasoning': 'Reasoning',
          'examples': 'Concrete examples', 'structure': 'Answer structure'}
ACTIONS = ('interview_completed', 'communication_completed', 'answer_retried', 'task_completed')


def weekly(events, now, quizzes=()):
    counts = [Counter() for _ in range(8)]
    for event in events:
        kind = event['kind']
        if kind not in ACTIONS:
            continue
        stamp = datetime.fromisoformat(event['occurred_at'].replace('Z', '+00:00'))
        age = now - stamp
        if timedelta() <= age < timedelta(days=56):
            counts[age.days // 7][kind] += 1
    for quiz in quizzes:
        age = now - datetime.fromisoformat(quiz['completed_at'].replace('Z', '+00:00'))
        if timedelta() <= age < timedelta(days=56):
            counts[age.days // 7]['core_completed'] += 1
    return [{'end': (now - timedelta(weeks=i)).isoformat(),
             'start': (now - timedelta(weeks=i+1)).isoformat(),
             'total': sum(counts[i].values()), 'core_completed': counts[i]['core_completed'], **{k: counts[i][k] for k in ACTIONS}}
            for i in reversed(range(8))]


def summarize(interviews, speaking):
    observations = defaultdict(dict)
    choices = []
    speaking_tips = {}
    scores = {'interview': [], 'speaking': []}
    for session in interviews:
        report = session.get('feedback') or {}
        sid = session['id']
        if report.get('rubric_version') != RUBRIC_VERSION:
            continue
        if report.get('score') is not None:
            scores['interview'].append({'date': session['created_at'], 'score': report['score'], 'id': sid})
        for review in report.get('reviews', []):
            latest = next((r['assessment'] for r in reversed(review.get('retries', []))
                           if r.get('status') == 'completed' and r.get('assessment')), review)
            for name, maximum in DIMENSIONS.items():
                value = latest.get('rubric', {}).get(name)
                if not isinstance(value, (int, float)) or not 0 <= value <= maximum:
                    continue
                percent = value * 100 / maximum
                key = ('Interview', LABELS[name])
                observations[key].setdefault(sid, []).append(percent)
                task = review.get('practice_task') or {}
                if (percent < 70 and task.get('title') and not task.get('selected')
                        and not task.get('completed') and latest is review):
                    choices.append((key, percent, sid, review))
    for attempt in speaking:
        report = attempt.get('assessment') or {}
        if report.get('rubric_version') != SPEAKING_VERSION:
            continue
        if report.get('score') is not None:
            scores['speaking'].append({'date': attempt['created_at'], 'score': report['score']})
        for category in report.get('categories', []):
            if category.get('maximum', 0) > 0:
                key = ('Speaking', category['label'])
                percent = category['points'] * 100 / category['maximum']
                observations[key][attempt['id']] = [percent]
                if percent < 70 and category.get('improvement') and len(observations[key]) <= 5:
                    speaking_tips.setdefault(key, category['improvement'])

    skills = []
    for (source, name), sessions in observations.items():
        values = [sum(group) / len(group) for group in sessions.values()][:5]
        skills.append(dict(source=source, name=name, average=round(sum(values)/len(values)),
                           samples=len(values), recent=[round(n) for n in reversed(values)],
                           below=sum(v < 70 for v in values)))
    skills.sort(key=lambda s: (s['below'] < 2, s['average'], s['name']))
    for skill in skills:
        key = (skill['source'], skill['name'])
        if key in speaking_tips and skill['recent'][-1] < 70:
            skill['tip'] = speaking_tips[key]
    priority = {(s['source'], s['name']): i for i,s in enumerate(skills)}
    suggestions, seen = [], set()
    for key, percent, sid, review in sorted(choices, key=lambda item: (priority[item[0]], item[1])):
        identity = (sid, review['question_number'])
        if identity in seen or sid not in list(observations[key])[:5]:
            continue
        seen.add(identity)
        task = review['practice_task']
        suggestions.append(dict(session_id=sid, number=review['question_number'], focus=key[1],
                                title=task['title'], instructions=task.get('instructions',''),
                                criteria=task.get('success_criteria',''), percent=round(percent)))
        if len(suggestions) == 3:
            break
    return dict(skills=skills, scores={k:list(reversed(v[:10])) for k,v in scores.items()},
                suggestions=suggestions)


def fixes(settings, learning, now):
    """What to fix first from quizzes and mocks, and the week so far."""
    found = diagnose(settings, now)
    weak = sorted((t for t in learning['topics'] if t['seen'] >= 2 and t['accuracy'] is not None and t['accuracy'] < 70),
                  key=lambda t: (t['accuracy'], -t['seen'], t['topic']))
    recent = [q for q in settings.get('core_history', [])
              if timedelta() <= now - datetime.fromisoformat(q['completed_at'].replace('Z', '+00:00')) < timedelta(days=7)]
    answers = [(k, c) for q in recent for k, c in zip(q['questions'], q['choices']) if k in BANK]
    topic = weak[0] if weak else None
    return dict(mistake=headline(found), open=sum(m['status'] != 'fixed' for m in found['items']),
                fixed=sum(m['status'] == 'fixed' for m in found['items']),
                topic=topic and dict(topic=topic['topic'], label=TOPICS[topic['topic']]['label'], accuracy=topic['accuracy'], seen=topic['seen']),
                week=dict(quizzes=len(recent), answers=len(answers), correct=sum(BANK[k]['answer'] == c for k, c in answers)))


def register_insights(app, db, current_user):
    @app.get('/progress-insights')
    def progress(authorization: str = Header(None)):
        user = current_user(authorization)
        now = datetime.now(timezone.utc)
        interviews = db.table('interview_sessions').select('id,created_at,feedback').eq(
            'user_id', user).eq('completed', True).order('created_at', desc=True).limit(30).execute().data
        speaking = db.table('communication_attempts').select('id,created_at,assessment').eq(
            'user_id', user).eq('status', 'completed').order('created_at', desc=True).limit(30).execute().data
        events = []
        for offset in range(0, 5000, 500):
            rows = db.table('pilot_events').select('kind,occurred_at').eq('user_id', user).in_(
                'kind', list(ACTIONS)).gte('occurred_at', (now - timedelta(days=56)).isoformat()).order(
                'occurred_at', desc=True).order('id').range(offset,offset+499).execute().data
            events.extend(rows)
            if len(rows) < 500:
                break
        settings = read_settings(db, user)
        learning = plan(settings, now)
        return {'success': True, 'weeks': weekly(events, now, settings.get('core_history', [])),
                'core_learning': overview(settings, now, learning), 'fixes': fixes(settings, learning, now), 'limited': len(events) == 5000,
                **summarize(interviews, speaking)}
