"""Small authoring kit for the placement question bank.

Every item needs three wrong options, each with the mistake that leads to it.
Items with a computable answer also need `check`: the same answer worked out a
different way (a simulation or brute-force search). A mismatch stops the build.
"""
from fractions import Fraction
import hashlib

TOPICS = {}
ERRORS = []
LEVEL = {'F': 'Foundation', 'I': 'Intermediate', 'C': 'Challenge'}


def topic(key, label, area):
    if key in TOPICS:
        raise ValueError('Duplicate topic ' + key)
    TOPICS[key] = dict(label=label, area=area, items=[])


def grouped(n):
    """Indian digit grouping: 1,25,000."""
    s = str(abs(n))
    head, tail = s[:-3], s[-3:]
    parts = []
    while head:
        parts.insert(0, head[-2:])
        head = head[:-2]
    return ('−' if n < 0 else '') + ','.join(parts + [tail])


def num(value):
    if isinstance(value, str):
        return value
    value = Fraction(value).limit_denominator(10**6)
    if value.denominator == 1:
        return grouped(int(value))
    if (value * 100).denominator == 1:
        return f'{float(value):.2f}'.rstrip('0')
    whole, rest = divmod(abs(value.numerator), value.denominator)
    return ('−' if value < 0 else '') + (f'{whole} ' if whole else '') + f'{rest}/{value.denominator}'


def rs(value):
    return '₹' + num(value)


def add(key, concept, level, prompt, *rest, **options):
    # Collect every problem so one build lists them all.
    try:
        create(key, concept, level, prompt, *rest, **options)
    except Exception as error:
        ERRORS.append(f'{key} · {concept}: {error or type(error).__name__}\n{prompt[-160:]}')


def create(key, concept, level, prompt, answer, wrong, why, check=None, fast='', unit='{}', group=None):
    items = TOPICS[key]['items']
    ident = f'{key}-{len(items)+1}'
    show = (lambda v: v if isinstance(v, str) else unit.format(num(v)))
    if check is not None:
        got = check() if callable(check) else check
        same = got == answer if isinstance(answer, str) else Fraction(got).limit_denominator(10**6) == Fraction(answer).limit_denominator(10**6)
        if not same:
            raise ValueError(f'{ident} {concept}: answer {answer} but check gives {got}\n{prompt}')
    # Authors may list spare wrong options. Skip any that equal the answer,
    # repeat another option or are impossible for this kind of quantity.
    rows, seen = [(show(answer), None)], {show(answer)}
    for value, reason in wrong:
        text = show(value)
        if len(rows) == 4:
            break
        if text in seen or not reason or (not isinstance(answer, str) and not isinstance(value, str) and value < 0 <= answer):
            continue
        seen.add(text)
        rows.append((text, reason))
    if len(rows) != 4:
        raise ValueError(f'{ident} {concept}: needs three distinct wrong options, has {[r[0] for r in rows]}\n{prompt}')
    for _, reason in rows[1:]:
        if len(reason) < 8:
            raise ValueError(f'{ident}: explain why "{reason}" is wrong')
    # A stable order that does not depend on how the item was written.
    rows.sort(key=lambda row: hashlib.sha256((ident + row[0]).encode()).hexdigest())
    explanation = why.strip() + (' Faster: ' + fast.strip() if fast else '')
    if len(explanation) <= 30:
        raise ValueError(f'{ident}: explanation is too short')
    item = dict(id=ident, concept=concept, difficulty=LEVEL[level], prompt=prompt.strip(),
                options=[text for text, _ in rows], answer=[r for _, r in rows].index(None),
                explanation=explanation, reasons=[reason for _, reason in rows])
    if group:
        item['group'] = group
    items.append(item)


def q(key, concept, level, rows, unit='{}'):
    """Turn one worked skill into an item per row of numbers."""
    def wrap(make):
        for row in rows:
            try:
                made = make(*(row if isinstance(row, tuple) else (row,)))
                create(key, concept, level, *made, unit=unit)
            except Exception as error:
                ERRORS.append(f'{key} · {concept} {row}: {error or type(error).__name__}')
        return make
    return wrap
