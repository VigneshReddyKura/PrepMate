"""Sectioned mocks: one general test, then optional company styles. Pure functions: no database access here.

The general test comes first and is the default. Company formats follow patterns reported by preparation sites, not by the employers.
Update `checked` whenever a format is confirmed or changed.
"""
from collections import Counter
from datetime import datetime, timedelta

QUANT = ['aptitude', 'rates', 'percent', 'counting', 'sets', 'profit', 'interest', 'ratio', 'averages', 'work',
         'speed', 'numbers', 'algebra', 'geometry', 'chance', 'percentage']
REASONING = ['reason', 'series', 'coding', 'directions', 'relations', 'ranking', 'syllogism', 'statements',
             'sufficiency', 'inequality', 'analogy', 'clocks']
VERBAL = ['verbal', 'grammar', 'vocabulary', 'completion', 'jumbles']
TECHNICAL = ['fundamentals', 'cloud', 'network', 'dbms', 'sql', 'structures', 'oop', 'web', 'testing', 'complexity']

# A part is (question count, topics, number of shared sets, topic that holds the sets).
def quant(n, sets=1): return (n, QUANT, sets, 'tables')
def reasoning(n, sets=1): return (n, REASONING, sets, 'seating')
def verbal(n, sets=1): return (n, VERBAL, sets, 'reading')

EVEN = {'Foundation': .3, 'Intermediate': .45, 'Challenge': .25}
HARD = {'Foundation': .1, 'Intermediate': .45, 'Challenge': .45}


def section(key, label, minutes, *parts, mix=EVEN):
    return dict(key=key, label=label, minutes=minutes, parts=parts, mix=mix, count=sum(p[0] for p in parts))


COMPANIES = {
    'general-full': dict(name='General placement', checked='2027-01-02', note='A balanced mix of the sections many placement tests share. Your own drive may differ.', sections=[
        section('aptitude', 'Aptitude', 18, quant(15)),
        section('reasoning', 'Logical reasoning', 17, reasoning(15)),
        section('verbal', 'Verbal ability', 12, verbal(15)),
        section('technical', 'Computer science', 13, (3, ['pseudocode', 'tracing'], 0, None), (12, TECHNICAL, 0, None))]),
    'tcs-full': dict(name='TCS-style', checked='2026-12-31', note='Based on the Foundation part of recent NQT reports. Coding and advanced sections are not included.', sections=[
        section('numerical', 'Numerical ability', 25, quant(20)),
        section('verbal', 'Verbal ability', 25, verbal(25, 2)),
        section('reasoning', 'Reasoning ability', 25, reasoning(20, 2))]),
    'infosys-full': dict(name='Infosys-style', checked='2026-12-31', note='Based on Systems Engineer reports. Some drives also have a puzzle or essay round.', sections=[
        section('reasoning', 'Reasoning ability', 25, reasoning(15, 2)),
        section('maths', 'Mathematical ability', 35, quant(10, 0), mix=HARD),
        section('verbal', 'Verbal ability', 20, verbal(20, 2)),
        section('pseudocode', 'Pseudocode', 10, (5, ['pseudocode'], 0, None), mix=HARD)]),
    'wipro-full': dict(name='Wipro-style', checked='2026-12-31', note='Based on Elite NTH reports. Essay and coding rounds are not included.', sections=[
        section('quant', 'Quantitative ability', 16, quant(16)),
        section('logical', 'Logical ability', 14, reasoning(14)),
        section('verbal', 'Verbal ability', 18, verbal(18))]),
    'accenture-full': dict(name='Accenture-style', checked='2026-12-31', note='Reports for this test differ the most, so treat the question counts as approximate. Coding is not included.', sections=[
        section('cognitive', 'Cognitive ability', 50, verbal(17), reasoning(18), quant(15)),
        section('technical', 'Technical ability', 40, (12, ['pseudocode', 'tracing'], 0, None), (28, TECHNICAL, 0, None))]),
}


def catalog():
    return {key: dict(name=c['name'], checked=c['checked'], note=c['note'],
                      sections=[{k: s[k] for k in ('key', 'label', 'minutes', 'count')} for s in c['sections']],
                      count=sum(s['count'] for s in c['sections']), minutes=sum(s['minutes'] for s in c['sections']))
            for key, c in COMPANIES.items()}


def choose(sec, bank, topics, seen, rng):
    """Pick a section: spread over topics, mixed difficulty, unseen questions first."""
    picked, units = set(), []
    for count, names, sets, source in sec['parts']:
        need = count
        if sets:
            groups = {}
            for q in topics[source]['items']:
                groups.setdefault(q['group'], []).append(q['id'])
            order = list(groups.values())
            rng.shuffle(order)
            order.sort(key=lambda ids: sum(i in seen for i in ids)/len(ids))
            for ids in order[:sets]:
                units.append(ids)
                picked.update(ids)
                need -= len(ids)
        levels, order = Counter(), list(names)
        rng.shuffle(order)
        singles = {t: [q['id'] for q in topics[t]['items'] if not q.get('group')] for t in order}
        for ids in singles.values():
            rng.shuffle(ids)
        turn = total = 0
        while total < need:
            options = [i for i in singles[order[turn % len(order)]] if i not in picked]
            turn += 1
            if not options:
                continue
            best = min(options, key=lambda i: (i in seen, levels[bank[i]['difficulty']] - sec['mix'][bank[i]['difficulty']]*(total+1)))
            levels[bank[best]['difficulty']] += 1
            picked.add(best)
            units.append([best])
            total += 1
    rng.shuffle(units)
    return [i for ids in units for i in ids]


def build(track, only, bank, topics, seen, now, rng):
    company = COMPANIES[track]
    chosen = [s for s in company['sections'] if only is None or s['key'] == only]
    questions, sections, start = [], [], now
    for sec in chosen:
        questions += choose(sec, bank, topics, seen, rng)
        end = start+timedelta(minutes=sec['minutes'])
        sections.append(dict(key=sec['key'], label=sec['label'], count=sec['count'], seconds=sec['minutes']*60,
                             started=start.isoformat(), deadline=end.isoformat()))
        start = end
    return dict(track=track, mode='section' if only else 'full', sections=sections, current=0, questions=questions,
                choices=[None]*len(questions), started=now.isoformat(), deadline=start.isoformat())


def advance(active, now, finish=None):
    """Close expired sections, and section `finish` early if it is still open.

    Section times follow on from each other, so being away never pauses the clock.
    `current` equals the number of sections once the mock is over.
    """
    sections = [dict(s) for s in active['sections']]
    current = active['current']
    while current < len(sections) and now >= datetime.fromisoformat(sections[current]['deadline']):
        sections[current]['ended'] = sections[current]['deadline']
        current += 1
    if finish is not None and current == finish and current < len(sections):
        sections[current]['ended'] = now.isoformat()
        current += 1
        start = now
        for sec in sections[current:]:
            end = start+timedelta(seconds=sec['seconds'])
            sec.update(started=start.isoformat(), deadline=end.isoformat())
            start = end
    deadline = sections[-1].get('ended') or sections[-1]['deadline']
    return {**active, 'sections': sections, 'current': current, 'deadline': deadline}


def bounds(active, index):
    start = sum(s['count'] for s in active['sections'][:index])
    return start, start+active['sections'][index]['count']


def results(active, bank):
    rows = []
    for i, sec in enumerate(active['sections']):
        start, end = bounds(active, i)
        pairs = list(zip(active['questions'][start:end], active['choices'][start:end]))
        # A section the student never reached, because they ended the mock, took no time.
        spent = (datetime.fromisoformat(sec['ended'])-datetime.fromisoformat(sec['started'])).total_seconds() if 'ended' in sec else 0
        rows.append(dict(key=sec['key'], label=sec['label'], count=sec['count'], seconds=sec['seconds'], elapsed=max(0, int(spent)),
                         answered=sum(c is not None for _, c in pairs), score=sum(bank[k]['answer'] == c for k, c in pairs)))
    return rows
