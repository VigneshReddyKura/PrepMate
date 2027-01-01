"""What a student's own practice shows for one company-style test. It never predicts selection."""
from datetime import timedelta

import company_mocks as company
from adaptive_learning import BANK, TOPICS, stamp
from code_problems import PROBLEMS
from mistakes import diagnose, events
from placement_mocks import paces

RECENT = 3          # mocks behind each section figure
CURRENT = timedelta(days=30)


def section_topics(sec):
    return list(dict.fromkeys(t for _, names, _, source in sec['parts'] for t in [*names, *([source] if source else [])]))


def attempts(settings, track, key):
    """Each time this section was taken in a mock, newest first."""
    out = []
    for row in settings.get('mock_history', []):
        if row.get('track') != track or 'sections' not in row:
            continue
        timing = paces(row)
        for index, sec in enumerate(row['sections']):
            # A section never opened says nothing about the student.
            if sec['key'] == key and (sec['answered'] or sec['elapsed']):
                out.append(dict(id=row['id'], completed=row['completed'], score=sec['score'], count=sec['count'], answered=sec['answered'],
                                elapsed=sec['elapsed'], seconds=sec['seconds'], pace=timing and timing[index]))
    return out


def section(settings, track, sec, answered, found, now):
    rows = attempts(settings, track, sec['key'])
    topics = section_topics(sec)
    pool = {q['id'] for t in topics for q in TOPICS[t]['items']}
    seen = {key: choice for _, key, choice in answered if key in pool}
    weak = []
    for topic in topics:
        mine = [(k, c) for k, c in seen.items() if BANK[k]['topic'] == topic]
        right = sum(BANK[k]['answer'] == c for k, c in mine)
        if len(mine) >= 3 and right < len(mine):
            weak.append(dict(topic=topic, right=right, total=len(mine)))
    weak.sort(key=lambda w: (w['right']/w['total'], -w['total']))
    untried = [t for t in topics if not any(BANK[k]['topic'] == t for k in seen)]
    open_kinds = [m for m in found['items'] if m['status'] != 'fixed' and any(t in topics for t in m['topics'])]
    latest = rows[0] if rows else None
    recent = rows[:RECENT]
    return dict(key=sec['key'], label=sec['label'], count=sec['count'], minutes=sec['minutes'], attempts=len(rows), latest=latest,
                average=round(100*sum(r['score'] for r in recent)/sum(r['count'] for r in recent)) if recent else None,
                previous=dict(score=rows[1]['score'], count=rows[1]['count']) if len(rows) > 1 else None,
                stale=bool(latest) and now-stamp(latest['completed']) > CURRENT,
                topics=len(topics), untried=untried, weak=weak[:3],
                mistakes=[dict(key=m['key'], label=m['label'], status=m['status']) for m in open_kinds[:3]],
                pace_advice=latest['pace']['advice'][:1] if latest and latest['pace'] else [])


def next_step(rows, track, last_full, now):
    """One thing to do next, with the reason. Missing evidence comes before weak evidence."""
    missing = next((r for r in rows if not r['attempts']), None)
    if missing:
        return dict(kind='section', section=missing['key'], title=f"Take the {missing['label']} section",
                    reason=f"You have no timed result for it yet. It takes up to {missing['minutes']} minutes.")
    old = next((r for r in rows if r['stale']), None)
    if old:
        return dict(kind='section', section=old['key'], title=f"Retake the {old['label']} section", reason='Your last timed result is more than 30 days old.')
    weakest = min(rows, key=lambda r: r['average'])
    opened = next((m for m in weakest['mistakes'] if m['status'] == 'open'), None) or next((m for r in rows for m in r['mistakes'] if m['status'] == 'open'), None)
    if opened:
        return dict(kind='mistake', mistake=opened['key'], title='Fix one repeated mistake', reason=f"{opened['label']}. The fix takes about 5 minutes.")
    if weakest['average'] < 70 and weakest['weak']:
        topic = weakest['weak'][0]
        return dict(kind='topic', topic=topic['topic'], title=f"Practise {TOPICS[topic['topic']]['label']}",
                    reason=f"{topic['right']} of {topic['total']} correct, in your lowest section, {weakest['label']}.")
    if not last_full or now-stamp(last_full['completed']) > timedelta(days=7):
        return dict(kind='full', title='Take a full mock', reason='You have a result for every section. Now practise them back to back.')
    return dict(kind='section', section=weakest['key'], title=f"Repeat the {weakest['label']} section", reason='It is your lowest section in recent mocks.')


def readiness(settings, track, now):
    test = company.COMPANIES[track]
    found, answered = diagnose(settings, now), events(settings)
    rows = [section(settings, track, sec, answered, found, now) for sec in test['sections']]
    full = [r for r in settings.get('mock_history', []) if r.get('track') == track and r.get('mode') == 'full' and r['answered']]
    coding = [dict(id=r['id'], marks=r['marks'], total=50*len(r['problems']), completed=r['completed'],
                   titles=[PROBLEMS[k]['title'] for k in r['problems'] if k in PROBLEMS]) for r in settings.get('code_history', [])[:1]]
    return dict(track=track, name=test['name'], note=test['note'], checked=test['checked'], sections=rows,
                timed=sum(1 for r in rows if r['attempts']),
                full=[dict(id=r['id'], score=r['score'], total=len(r['questions']), completed=r['completed']) for r in full[:5]],
                coding=coding[0] if coding else None, next=next_step(rows, track, full[0] if full else None, now))
