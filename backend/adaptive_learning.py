"""Deterministic revision scheduling for the version-one Core bank."""
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from coding_lab import PATHS, selected_path

TOPICS = json.loads(Path(__file__).with_name('core_bank_v1.json').read_text(encoding='utf8'))
TOPICS.update(json.loads(Path(__file__).with_name('core_extension.json').read_text(encoding='utf8')))
TOPICS.update(json.loads(Path(__file__).with_name('core_placement.json').read_text(encoding='utf8')))
expansion = json.loads(Path(__file__).with_name('core_expansion.json').read_text(encoding='utf8'))
if TOPICS.keys() & expansion.keys():
    raise ValueError('Expansion cannot replace an existing topic')
TOPICS.update(expansion)
# Built and checked by question_source/build.py. Never edit the JSON by hand.
company = json.loads(Path(__file__).with_name('core_company.json').read_text(encoding='utf8'))
if TOPICS.keys() & company.keys():
    raise ValueError('Company topics cannot replace an existing topic')
TOPICS.update(company)
QUANTITATIVE = {'aptitude', 'rates', 'charts', 'percent', 'counting', 'sets'}
AREAS = {key: data.get('area') or ('Quantitative' if key in QUANTITATIVE else 'Logical reasoning' if key == 'reason' else
                                   'Verbal ability' if key == 'verbal' else 'Technical') for key, data in TOPICS.items()}


def spread():
    """Topic order with the four areas evenly mixed, so a daily set is never all one subject."""
    areas = {}
    for key in TOPICS:
        areas.setdefault(AREAS[key], []).append(key)
    return [key for _, key in sorted(((i+.5)/len(keys), key) for keys in areas.values() for i, key in enumerate(keys))]


MIXED = spread()
BANK = {q['id']: dict(q, topic=topic) for topic, data in TOPICS.items() for q in data['items']}
for key, reasons in json.loads(Path(__file__).with_name('core_general_reasons.json').read_text(encoding='utf8')).items():
    BANK[key]['reasons'] = reasons
LEVELS = ('Foundation', 'Intermediate', 'Challenge')
DAYS = (0, 1, 3, 7, 14, 30, 60)
CREDIT = (0, 50, 75, 90, 100, 100, 100)


def stamp(value):
    return datetime.fromisoformat(value.replace('Z', '+00:00')).astimezone(timezone.utc)


def replay(checkpoint, newest_first):
    """A checkpoint contains only evidence older than the visible attempt window."""
    state = dict(checkpoint)
    for row in reversed(newest_first):
        when = stamp(row['completed_at'])
        for key, choice in zip(row['questions'], row['choices']):
            previous = state.get(key, {})
            correct = BANK[key]['answer'] == choice
            stage = previous.get('stage', 0)
            due = stamp(previous['due']) if previous else when
            if not correct:
                stage, due = 0, when
            elif when >= due:
                stage = min(stage + 1, len(DAYS)-1)
                due = when + timedelta(days=DAYS[stage])
            # Early successful repeats leave the original due date and credit intact.
            state[key] = dict(stage=stage, due=due.isoformat(),
                              attempts=previous.get('attempts', 0)+1,
                              misses=previous.get('misses', 0)+int(not correct))
    return state


def topic_data(topic, state, due):
    keys = [q['id'] for q in TOPICS[topic]['items']]
    tried = [key for key in keys if key in state]
    def stage(key):
        return state.get(key, {}).get('stage', 0)

    level = 0
    for name in LEVELS[:-1]:
        if sum(BANK[k]['difficulty'] == name and stage(k) > 0 for k in keys) < 3:
            break
        level += 1
    open_misses = [k for k in tried if not stage(k)]
    if len(open_misses) >= 2:
        level = max(0, level-1)
    unseen = [k for k in keys if k not in state]
    unseen.sort(key=lambda k: abs(LEVELS.index(BANK[k]['difficulty']) - level))
    score = sum(CREDIT[stage(k)] for k in tried)
    attempts = sum(state[k]['attempts'] for k in tried)
    misses = sum(state[k]['misses'] for k in tried)
    return dict(topic=topic, seen=len(tried), total=len(keys),
                accuracy=round(100*(attempts-misses)/attempts) if attempts else None,
                mastery=round(score/len(keys)) if tried else None,
                retained=sum(stage(k) >= 2 for k in tried),
                level=LEVELS[level], missed=len(open_misses),
                due=[k for k in due if k in keys], new=unseen)


def plan(settings, now=None):
    now = now or datetime.now(timezone.utc)
    state = replay(settings.get('core_checkpoint', {}), settings.get('core_history', []))
    # Wrong answers in a company mock stay due until they are practised again.
    for key, when in settings.get('mock_review', {}).items():
        previous = state.get(key, {})
        state[key] = dict(stage=0, due=when, attempts=previous.get('attempts', 0)+1, misses=previous.get('misses', 0)+1)
    ordered = sorted(state, key=lambda k: (stamp(state[k]['due']), k))
    due = [k for k in ordered if stamp(state[k]['due']) <= now]
    future = ordered[len(due):]
    # Keep older due items moving, even if a student repeatedly misses one question.
    topics = [topic_data(t, state, due) for t in MIXED]
    day = now.date().toordinal()
    topics = topics[day % len(topics):] + topics[:day % len(topics)]
    topics.sort(key=lambda row: (-row['missed'], row['seen'], row['mastery'] or 0))
    count = {5: 3, 15: 5, 25: 8, 30: 8, 60: 10}.get(settings.get('daily_minutes'), 5)
    path = selected_path(settings)
    interests = set(PATHS[path][1]) if settings.get('core_path') or settings.get('target_role') else set()
    role = settings.get('target_role', '').lower()
    if 'backend' in role or 'back end' in role:
        interests.update(('sql', 'dbms', 'network', 'python'))
    if 'front' in role or 'web' in role:
        interests.update(('web', 'network'))
    if any(term in role for term in ('software','developer','engineer')):
        interests.add('complexity')
    if 'python' in role:
        interests.add('python')
    # A limited role bonus leaves room for less-covered topics. Scheduled
    # reviews still take precedence and a correct early retry earns no credit.
    topics.sort(key=lambda t: (-t['missed'], t['seen'] - 2*int(t['topic'] in interests)))
    # Self-reported experience only affects unseen topics until we have evidence.
    if settings.get('experience') in ('intermediate', 'advanced'):
        for item in topics:
            if not item['seen']:
                item['new'].sort(key=lambda k: BANK[k]['difficulty'] != 'Intermediate')
    diagnostic = []
    for item in topics:
        pool = [k for k in item['new'] if BANK[k]['difficulty']=='Foundation']
        if pool:
            diagnostic.append(pool[0])
        if len(diagnostic) == min(5, count):
            break
    new = [key for group in topics for key in group['new'][:1]]
    new += [key for group in topics for key in group['new'][1:]]
    # Leave space for one new concept while there is still unexplored material.
    recommended = due[:count-int(bool(new))]
    recommended += new[:count-len(recommended)]
    repeated = [k for k in due if state[k]['stage'] == 0 and state[k]['misses'] >= 2]
    for item in topics:
        item['practice'] = (item['due'] + item.pop('new'))[:count]
        item['due'] = len(item['due'])
    review_count = sum(k in due for k in recommended)
    relevant = [TOPICS[BANK[k]['topic']]['label'] for k in recommended if BANK[k]['topic'] in interests]
    if not recommended:
        reason = 'No reviews are due. Choose a topic to practise or try a coding exercise.'
    elif review_count:
        reason = f'{review_count} due for review, starting with the oldest.'
    elif relevant:
        reason = f'{relevant[0]} fits your preparation goal. The mix also covers new topics.'
    else:
        reason = 'Build a starting point across topics.' if not state else 'Explore less-practised topics at your current level.'
    return dict(topics=topics, due=due, upcoming=future, repeated=repeated,
                diagnostic=diagnostic, reason=reason,
                items=state, recommended=recommended, seen=len(state),
                next_due=state[future[0]]['due'] if future else None)


def overview(settings, now=None, learning=None):
    learning = learning or plan(settings, now)
    return dict(due=len(learning['due']), seen=learning['seen'],
                next_due=learning['next_due'], repeated=len(learning['repeated']),
                recommended=len(learning['recommended']))
