"""Owner-only, opt-in pilot aggregates. Existing activity retention still applies."""
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException


def timestamp(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00'))


def summarize(members, sessions, events, now):
    def eligible(uid, when):
        start = members.get(uid)
        return start and start <= when < start + timedelta(days=28) and when <= now

    started = reports = open_after_day = pending = mature = 0
    for row in sessions:
        when = timestamp(row['created_at'])
        if not eligible(row['user_id'], when):
            continue
        started += 1
        if row.get('score') is not None:
            reports += 1
        elif row['completed']:
            pending += 1
        if when <= now - timedelta(days=1):
            mature += 1
            if not row['completed'] and row.get('score') is None:
                open_after_day += 1

    counts = Counter()
    owners = defaultdict(set)
    returning = defaultdict(set)
    first_day = {}
    completion = {}
    retries = set()
    activated = set()
    returned = set()
    mature_day = {uid for uid, start in members.items() if now - start >= timedelta(days=1)}
    mature_week = {uid for uid, start in members.items() if now - start >= timedelta(days=14)}
    for row in sorted(events, key=lambda event: timestamp(event['occurred_at'])):
        when = timestamp(row['occurred_at'])
        uid, kind = row['user_id'], row['kind']
        if not eligible(uid, when) or kind == 'page_view':
            continue
        feature = row['feature']
        counts[feature] += 1
        owners[feature].add(uid)
        if first_day.setdefault((uid, feature), when.date()) != when.date():
            returning[feature].add(uid)
        if kind in ('interview_completed','communication_completed'):
            elapsed = when - members[uid]
            if uid in mature_day and elapsed < timedelta(days=1):
                activated.add(uid)
            if uid in mature_week and timedelta(days=7) <= elapsed < timedelta(days=14):
                returned.add(uid)
        if kind == 'interview_completed':
            completion.setdefault(uid, when)
        if kind == 'answer_retried' and uid in completion and when > completion[uid]:
            retries.add(uid)
    return dict(enrolled=len(members), started=started, reports=reports, awaiting_report=pending,
                eligible=mature, open_after_day=open_after_day, assessed_users=len(completion),
                retry_users=len(retries), day_eligible=len(mature_day), day_active=len(activated),
                week_eligible=len(mature_week), week_active=len(returned), features=[
                    dict(feature=k, actions=total, students=len(owners[k]), repeat=len(returning[k]))
                    for k, total in counts.most_common()])


def student_pilot(db, college=None):
    now = datetime.now(timezone.utc)
    # Stay within 90-day telemetry retention. Never return partial rates on overflow.
    since = (now - timedelta(days=90)).isoformat()
    key = 'college_since' if college else 'pilot_since'
    query = db.table('preparation_settings').select(f'user_id,settings->>{key}').gte(
        f'settings->>{key}', since)
    if college:
        query = query.eq('settings->>college', college)
    rows = query.limit(101).execute().data
    if len(rows) > 100:
        raise HTTPException(503, 'Cohort exceeds the pilot reporting limit.')
    members = {}
    for row in rows:
        uid = row['user_id']
        if db.rpc('pilot_excluded', {'uid': uid}).execute().data is False:
            members[uid] = timestamp(row[key])
    if not members:
        return summarize({}, [], [], now)
    start = min(members.values()).isoformat()

    def collect(table, columns, field):
        result = []
        for offset in range(0, 10000, 500):
            query = db.table(table).select(columns).in_('user_id', list(members)).gte(field, start)
            if table == 'pilot_events':
                query = query.neq('kind', 'page_view')
            batch = query.order(field).order('id').range(offset, offset + 499).execute().data
            result.extend(batch)
            if len(batch) < 500:
                return result
        raise HTTPException(503, 'Activity exceeds the pilot reporting limit.')

    sessions = collect('interview_sessions', 'user_id,created_at,completed,score', 'created_at')
    events = collect('pilot_events', 'user_id,occurred_at,kind,feature', 'occurred_at')
    return summarize(members, sessions, events, now)
