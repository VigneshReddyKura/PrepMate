"""Where the time went in a timed section. Plain arithmetic on saved seconds."""

LONG = 60      # never call a question slow under a minute
QUICK = 10     # a wrong answer this fast was probably a guess or a misread


def clean(saved, sent, limit):
    """Merge per-question seconds from the browser. Times only grow, and stay in range."""
    saved = list(saved)
    for index, seconds in (sent or {}).items():
        if index < len(saved):
            saved[index] = max(saved[index] or 0, min(seconds, limit))
    return saved


def section(questions, choices, seconds, limit, elapsed, bank, first=0):
    """One section's timing. Question numbers start at 1 within the section."""
    allowed = round(limit/len(questions))
    timed = [s or 0 for s in seconds]
    if not any(timed):
        return None
    # A browser can report more than the clock allowed, for example with two tabs open.
    if sum(timed) > elapsed > 0:
        timed = [int(s*elapsed/sum(timed)) for s in timed]
    right = [c == bank[q]['answer'] for q, c in zip(questions, choices)]
    slow = sorted((i for i, s in enumerate(timed) if s >= max(LONG, 2*allowed)), key=lambda i: -timed[i])
    skipped = [i for i, c in enumerate(choices) if c is None]
    unopened = [i for i in skipped if not timed[i]]
    easy = [i for i in skipped if bank[questions[i]]['difficulty'] == 'Foundation']
    rushed = [i for i, s in enumerate(timed) if choices[i] is not None and not right[i] and 0 < s <= QUICK]
    return dict(allowed=allowed, average=round(sum(timed)/max(1, sum(1 for s in timed if s))),
                slow=[dict(number=i+1, seconds=timed[i], right=right[i], skipped=choices[i] is None) for i in slow[:3]],
                skipped=len(skipped), unopened=len(unopened), easy=[i+1 for i in easy], rushed=[i+1 for i in rushed],
                wrong_seconds=sum(s for s, r in zip(timed, right) if not r), spare=max(0, limit-elapsed), seconds=timed)


def clock(seconds):
    return f'{seconds//60} min {seconds%60:02d} s' if seconds >= 60 else f'{seconds} s'


def numbers(values):
    values = [str(v) for v in values]
    return values[0] if len(values) == 1 else ', '.join(values[:-1])+' and '+values[-1]


def advice(pace):
    """The one or two changes most likely to help, each with the numbers behind it."""
    if not pace:
        return []
    out = []
    worst = pace['slow'][0] if pace['slow'] else None
    if worst and pace['skipped']:
        end = 'left it blank' if worst['skipped'] else 'got it right' if worst['right'] else 'got it wrong'
        left = pace['easy']
        rest = (f"{len(left)} easy {'question' if len(left) == 1 else 'questions'} unanswered ({'Q' if len(left) == 1 else 'Qs '}{numbers(left[:5])}{' and more' if len(left) > 5 else ''})"
                if left else f"{pace['skipped']} unanswered")
        out.append(f"You spent {clock(worst['seconds'])} on question {worst['number']} and {end}, and left {rest}. Move on after about {clock(2*pace['allowed'])} and come back if time remains.")
    elif worst:
        out.append(f"Question {worst['number']} took {clock(worst['seconds'])}. This section allows about {clock(pace['allowed'])} a question, so mark a question like this and return to it.")
    elif pace['skipped'] and pace['spare'] >= 60:
        out.append(f"You finished with {clock(pace['spare'])} left and {pace['skipped']} unanswered. There is no negative marking here, so answer every question before you finish.")
    elif pace['unopened']:
        out.append(f"You ran out of time before opening {pace['unopened']} {'question' if pace['unopened'] == 1 else 'questions'}. Take a quick first pass through the whole section and answer the easy ones.")
    if len(pace['rushed']) >= 2:
        out.append(f"{len(pace['rushed'])} wrong answers took {QUICK} seconds or less (Qs {numbers(pace['rushed'][:5])}). Read the last line of the question again before you choose.")
    elif pace['spare'] >= 120 and not pace['skipped'] and pace['wrong_seconds']:
        out.append(f"You finished with {clock(pace['spare'])} left. Use spare time to check the answers you marked.")
    return out[:2]
