"""Turns wrong answers into named mistake types and short drills. No AI calls.

Every wrong option already carries a written reason. TYPES groups those reasons,
so an answer shows not only that a student was wrong but which trap they took.
A type is reported only when its trap was offered, so "4 of 6" means exactly that.
"""
import re
from datetime import timedelta

from adaptive_learning import BANK, LEVELS, stamp

# label: the mistake, in the student's words. rule: how to avoid it.
# example: a small worked case. ask: a habit to use in the test itself.
TYPES = {
    'base': ('Using the wrong base for a percentage',
             'A percentage is always “of” something. Find that amount first: profit is a percentage of the cost price, and an increase is a percentage of the old value.',
             'A price falls from ₹500 to ₹400. The fall is ₹100 out of the old price, ₹500, so it is 20%. Dividing by ₹400 gives 25%, which is wrong.',
             'Percentage of what?'),
    'compound': ('Adding percentage changes that should multiply',
                 'A second change acts on the new amount, not the first one. Multiply the factors instead of adding the rates.',
                 'Discounts of 20% and 10%: 0.8 × 0.9 = 0.72. You pay 72%, so the total discount is 28%, not 30%.',
                 'Has the amount changed since the last step?'),
    'unfinished': ('Giving a different value from the one asked for',
                   'Test makers put your in-between results among the options. Before you choose, read the last line of the question again and match the exact quantity it asks for.',
                   'A question asks for the profit on goods bought for ₹80 and sold for ₹100. ₹100 is the selling price. The profit is ₹20.',
                   'Is this the exact thing the question asks for?'),
    'average': ('Averaging or adding rates that need weighting',
                'Rates and averages can be combined directly only when the groups are equal. Go back to totals: total distance ÷ total time, or total marks ÷ total people. For shared work, add the work done per day.',
                'A car goes 60 km at 30 km/h and returns at 60 km/h. That is 120 km in 2 + 1 = 3 hours, so the average is 40 km/h, not 45.',
                'Are the groups the same size?'),
    'count': ('Counting one too many, one too few or something twice',
              'Decide whether each end is included, and take away anything that appears in two groups. Test your rule on a tiny case.',
              'You are 3rd from the front and 3rd from the back. There are 3 + 3 − 1 = 5 people, because you were counted twice.',
              'Did I count an end or an overlap twice?'),
    'leftout': ('Leaving out part of the information',
                'Underline every number and condition. Before you answer, check that each one has been used or is there on purpose as a distraction.',
                'A 100 m train crosses a 200 m platform. It must cover 100 + 200 = 300 m, not 200 m.',
                'Which fact in the question have I not used?'),
    'reverse': ('Getting a direction or an order backwards',
                'Before you calculate, say which way the answer must move: more or less, earlier or later, left or right. Reject any option on the wrong side.',
                'If 6 people take 10 days, 12 people need fewer days: 5, not 20.',
                'Should the answer be bigger or smaller?'),
    'operation': ('Using the wrong operation or formula',
                  'Say in words what each step does. “And” for choices made together means multiply. “Or” for separate cases means add. Put your answer back into the question to test it.',
                  '3 shirts and 4 trousers make 3 × 4 = 12 outfits, because you choose one of each. 3 + 4 = 7 counts single items.',
                  'Does my answer fit when I put it back into the question?'),
    'overclaim': ('Accepting more than the facts prove',
                  'Something that could be true is not proved. Look for one case that fits every statement but breaks the conclusion. If you find one, reject the conclusion.',
                  'All roses are flowers. Some flowers fade. “Some roses fade” is not certain, because the flowers that fade may all be lilies.',
                  'Can I imagine a case where this is false?'),
    'missed': ('Missing something the facts do prove',
               'After rejecting one option, test the other one separately. Join the statements into a single chain before you decide that nothing follows.',
               'A > B and B ≥ C. The chain contains “>”, so A > C is certain.',
               'Have I tested each statement on its own and then together?'),
    'pattern': ('Testing a rule on only part of a pattern',
                'A rule must explain every term or letter. Write the gaps between the terms, then check the rule against the last example as well as the first.',
                'In 2, 4, 8, 14 the first step looks like doubling, but 8 to 14 breaks it. The gaps are 2, 4, 6, so the next term is 22.',
                'Does my rule work for every step?'),
    'clue': ('Placing something without checking every clue',
             'Draw the places. Start with fixed positions, then add pairs. When you finish, read each clue again and tick it off against the drawing.',
             'P sits at the left end and Q is next to P, so Q must be second. Place R and S only after that.',
             'Have I ticked every clue against my drawing?'),
    'family': ('Losing track of generations in a family',
               'Draw each generation on its own line. Work from the person at the end of the sentence, one link at a time.',
               '“My mother’s brother’s son”: up to your mother, across to her brother, down to his son. He is your cousin.',
               'Which line of the drawing is this person on?'),
    'trace': ('Losing track of a value as a program runs',
              'Make a small table with a column for each variable. Change one cell for each line that runs, and never work out two lines in your head at once.',
              'a = 2, b = 5, a = b, b = a. After line 3, a is 5, so line 4 sets b to 5. Both are 5. They did not swap.',
              'What does my table say the value is now?'),
    'loops': ('Running a loop once too often or stopping early',
              'Write down the first value, the last value and the value that stops the loop. Then count the rounds.',
              'n = 1, and the loop doubles n while n < 8. n becomes 2, 4, 8 and stops. That is 3 rounds, and n ends as 8.',
              'What is the value when the condition is checked for the last time?'),
    'agreement': ('Matching words that must agree',
                  'Find the real subject and ignore the words between it and the verb. Then check that the verb, pronoun and noun form match it.',
                  '“The list of names is ready.” The subject is “list”, not “names”.',
                  'Who or what is the verb about?'),
    'tense': ('Choosing the wrong tense or verb form',
              'Find the time words and put the events in order. Then check the form that the word before the verb needs.',
              '“When I arrived, the bus had left.” The bus left first, so it takes “had”.',
              'Which event came first?'),
    'fixed': ('Mixing up prepositions and fixed phrases',
              'Many words have one partner that you simply have to know. Learn them as a pair and keep a short list of the ones you miss.',
              '“Depend on”, “good at”, “consistent with”, “look forward to meeting”.',
              'Which partner does this word take?'),
    'words': ('Choosing a word with the wrong meaning',
              'Cover the options and put your own word in the sentence first. Then choose the option closest to your word.',
              '“Her answer was brief.” Your own word might be “short”, so “concise” fits and “clear” does not.',
              'What word would I put here myself?'),
    'links': ('Missing how two ideas connect',
              'Decide whether the second part is a reason, a result, a contrast or a condition. Then choose the joining word.',
              '“It was raining, ___ we went out.” Going out is unexpected, so it is a contrast: “but”.',
              'Reason, result, contrast or condition?'),
    'order': ('Putting sentences in the wrong order',
              'Find the opening sentence: it introduces a name or an idea. Then use words such as “she”, “this” and “then” to see what must come before.',
              '“She smiled” cannot come first if nobody has been named yet.',
              'What does “she” or “this” point back to?'),
    'passage': ('Choosing an answer the passage does not support',
                'Put your finger on the words that prove the option. If an option adds a fact, goes too far or is only a detail, reject it.',
                'The passage says “some staff left”. “Most staff were unhappy” goes too far.',
                'Which words in the passage prove it?'),
}
NAMES = {key: row[0] for key, row in TYPES.items()}

QUANT = {'profit', 'interest', 'ratio', 'averages', 'work', 'speed', 'numbers', 'algebra', 'geometry', 'chance', 'percentage',
         'tables', 'rates', 'percent', 'charts'}
# First match wins within a topic group. Reasons that fit no type stay untagged.
# Reviewed by hand: reasons the patterns below would name wrongly. None leaves the option untagged.
FIXES = [(re.compile(rule), kind) for rule, kind in (
    (r'Recheck the 2025 total|once per kilogram|doubles the combined|covers (only half|the floor twice)|divides once too often|only after a multiple of 7|extra days\.$|not a whole number of weeks|rises for every player|not equally likely', None),
    (r'adds an average and a score|Multiplying only B|compares only the sides|This is the (LCM, which|HCF\. You)', 'operation'),
    (r'takes the loss off a second time', 'reverse'),
    (r'four corner squares|width on both sides|for every repeated letter|number of workers changes the time|puts the first ball back|lets digits repeat|counts (every number|the numbers that are not)', 'leftout'),
    (r'includes the head start|full year of interest, not the difference|both are the same colour|for the difference, not the sum', 'unfinished'),
    (r'length only once|remainder for the next power', 'count'),
    (r'assumes total volume stays', 'base'),
    (r'Nothing is printed when n is 0|second print waits|inner call runs first|Even rounds add|updated in the last round|a\[3\] after the loop|not reduced by 2', 'trace'),
)]
# Coding questions about swapped words test reading, not finding a rule.
UNTYPED = {('coding', 'Word substitution')}

RULES = [
    (QUANT, [
        ('compound', r'second discount applies|Averaging understates the discount|^This is simple interest|This is yearly compounding|Two half-years use|changes multiply|'
                     r'adds the same number each month|Adding discounts ignores|two rates apply to different cost|loss is based on a larger|width falls, so its change|'
                     r'both reductions are applied|They match only after one year|Recheck the 2025 total'),
        ('base', r'divides the profit by the selling|because the loss is|percentage of cost, not a fixed|is taken on the larger|sold, not on|compares the missing weight|'
                 r'applies to each phone separately|offers went to a share|Percentages of different groups|base should be|different bases|Cutting by the same percentage|'
                 r'divides by the Q3|wrong base|as the base|Use 2024|includes the invalid votes|using the denominators|divides sign-ups by views|uses the 2025 total|'
                 r'number rejected divided by|uses the wrong total|gain on 80 reaches 96|The difference in count is not itself|This treats the count as a percentage'),
        ('average', r'[Aa]verag\w+ (the (times|rates|averages|item|four|two)|times|days)|simple average|cannot be weighted|^Adding (days|the times|times)|Times cannot be|Subtracting times|'
                    r'adds the two rates|arithmetic mean assumes|same weight|ignores the weights|without weights|Equal amounts would|equal split|old average covers|'
                    r'assumes all four regions|averages the|mean is below|does not use the total distance|adds an average and a score|total distance ÷ total time|cost coding counts|best simple average'),
        ('count', r'counted twice|counted again|too many|term before it|^Only \d+ steps|extra term|leaves out the last term|earned once|once, not twice|time gap is|once too often|'
                  r'One (of the )?pairs? has been|has been missed|covers the floor twice|covers only half the floor|counts one pair|for every repeated letter|four corner squares|both sides, so add twice|'
                  r'Factors include 1|Add 1 to each power|returns twice|loss off a second time|takes the loss off|gain is not doubled|doubles the combined'),
        ('reverse', r'reverses|wrong order|inverts|opposite way|must be (heavier|lower)|must also change|rises for every player|opposite sides|slows the boat|lowers the price|'
                    r'have been swapped|matched to the wrong|same colour|longer than the ribbons|This is the HCF|direct proportion|changes the time\.|height cannot be more|'
                    r'longer time|slower leg|This is the reversed number|halves the time'),
        ('operation', r'instead of adding|cannot (simply )?be (added|subtracted)|should not be added|subtracted, not added|must be subtracted|so divide by|not the sum|does not combine|'
                      r'is not found by|has no meaning|cannot be joined|divides? by the (difference|new)|Divide by the|divided by the 50|only when vehicles move|so divide by the difference|'
                      r'Use the sum of speeds|same arrangement many times|order inside a team|lets digits repeat|not the same as squaring|Squaring gives|Cubing gives|Subtract the product|'
                      r'instead of multiplying|so the gaps add|Use rates per hour|Adding the (intervals|dimensions)|before finding the HCF|Scaling the delay|amount to subtract|'
                      r'Pythagoras|speed is the sum|Volume uses the cube|uses the diameter|uses πr|uses twice|covers the circumference|puts the first ball back|volume of a cone|curved surface|not equally likely'),
        ('leftout', r'leaves (out|A and C)|ignor|also matters?\b|compares only|omits|nobody leaves|length only once|must cover its own|also clear the platform|works for only the first|'
                    r'left out|uses only|applies only|Both lengths|other order also|also change places|one full year|without removing|leave this out|also count towards|part water|'
                    r'does not use|assumes total volume|assumes every animal|keeps moving|only the days|includes the (head start|rejected)|extra 5, so|not only from multiples'),
        ('unfinished', r'^This is (the|only|still|Chitra|Ravi|P’s|Q’s|North|Tuesday|one |one full|a common|an average|how many|revenue|rent|a share|measured|Q3|half|\(a)|'
                       r'This is how many|^\d+ is the|is the (elapsed|absolute|discount alone|maximum alone|initial|final|remaining|gain from|number absent|reduced|common divisor)|'
                       r'question asks for|not the percentage|not degrees|not the headcount|is a count of|counts? (workers|responses)|^(Seven|Six) is|not an?swer the question|'
                       r'^This counts (every|the|only)|working days alone|This compares Chitra|also works, but|This works, but|A longer piece also works|is not the (smallest|largest)|percentage still paid|new score relative|in units, not'),
    ]),
    ({'clocks'}, [
        ('count', r'counted twice|also counts those|including its edges'),
        ('reverse', r'goes the other way|moves forward, not back'),
        ('leftout', r'hour hand (also )?(moves|has moved)|happens every hour|leaves out|counts only those|extra days|not a whole number'),
        ('unfinished', r'^This is '),
    ]),
    ({'ranking'}, [
        ('count', r'counted twice|too many|[Aa]dd 1|subtract 1|counts (one|both|only)|one day short|counts today|multiple of 7'),
        ('reverse', r'counts backwards|one position is from the left'),
        ('clue', r'taller|second|third|fourth|fifth|tallest|lightest|middle|finish|earns|below|above'),
    ]),
    ({'directions'}, [
        ('unfinished', r'^This is (only|the (distance|total))|adds the two sides|Combine only'),
        ('reverse', r'.'),
    ]),
    ({'relations'}, [('family', r'.')]),
    ({'seating'}, [('clue', r'.')]),
    ({'series', 'coding'}, [('pattern', r'.')]),
    ({'reason'}, [('count', r'seventh|eighth|fifth term|Ranks start|fifth from|Day \d+ is'), ('clue', r'is (ahead|behind)')]),
    ({'pseudocode'}, [
        ('unfinished', r'^This (is|counts) (the (number|sum|divisor|target|limit|smallest|largest|LCM|value)|how many|s\b|only the (last|largest))|prints (the index|a|i|b)\b|not their sum|^The program (counts|adds|finds|prints)|b becomes 0'),
        ('loops', r'loop|round|includ|one short|outside|continues|still greater|stops|last addition|f\((5|6|8)\)\.$|inner|end value|term|also counted|when n is 0|until'),
        ('trace', r'.'),
    ]),
]
CONCEPTS = {
    'grammar': {'Subject–verb agreement': 'agreement', 'Agreement': 'agreement', 'Pronouns': 'agreement', 'Countable and uncountable': 'agreement', 'Articles': 'agreement', 'Comparison': 'agreement',
                'Parallel structure': 'agreement', 'Tense': 'tense', 'Conditionals': 'tense', 'Voice': 'tense', 'Reported speech': 'tense', 'Question tags': 'agreement', 'Subjunctive': 'tense',
                'Inversion': 'tense', 'Verb forms': 'tense', 'Active and passive': 'tense', 'Prepositions': 'fixed', 'Word choice': 'words', 'Conjunctions': 'links'},
    'vocabulary': {'Meaning in context': 'words', 'Opposites': 'words', 'Commonly confused words': 'words', 'Idioms': 'fixed'},
    'completion': {'Prepositions': 'fixed', 'Connectors': 'links', 'Verb forms': 'tense', 'Best word': 'words', 'Phrasal verbs & idioms': 'fixed', 'Articles & quantity': 'agreement', 'Two blanks': 'links'},
    'jumbles': {'Ordering sentences': 'order', 'Ordering parts of a sentence': 'order'},
    'reading': {'Main idea': 'passage', 'Finding details': 'passage', 'Inference': 'passage', 'Tone and purpose': 'passage', 'Meaning in context': 'words'},
    'statements': {'Assumption': 'overclaim', 'Conclusion': 'overclaim', 'Inference': 'overclaim'},
}
OVER = r'(does|do) not (follow|settle)|goes too far|not certain|is not (enough|allowed)|leaves? more than one|contradicts|reverses “|[Ee]ven together they leave'
MISS = r'must follow|[Ii]s certain|already enough|also settles|is enough information'


def option_types(question, index):
    """Mistake types behind one wrong option. Usually one; a pair of conclusions can show two."""
    reason = (question.get('reasons') or [None]*4)[index]
    if not reason or index == question['answer']:
        return ()
    topic = question['topic']
    if (topic, question['concept']) in UNTYPED:
        return ()
    for rule, kind in FIXES:
        if rule.search(reason):
            return (kind,) if kind else ()
    if topic in CONCEPTS:
        kind = CONCEPTS[topic].get(question['concept'])
        return (kind,) if kind else ()
    if topic in ('syllogism', 'inequality', 'sufficiency'):
        return tuple(kind for kind, rule in (('overclaim', OVER), ('missed', MISS)) if re.search(rule, reason))
    for topics, rules in RULES:
        if topic in topics:
            return next(((kind,) for kind, rule in rules if re.search(rule, reason)), ())
    return ()


TAGS = {key: [option_types(q, i) for i in range(len(q['options']))] for key, q in BANK.items()}
TRAPS = {key: {kind for tags in rows for kind in tags} for key, rows in TAGS.items()}
POOLS = {kind: [key for key in BANK if kind in TRAPS[key]] for kind in TYPES}


def traps(key):
    """The mistake names behind each option, for showing next to an answer."""
    return [[NAMES[kind] for kind in tags] for tags in TAGS[key]]


LOG_LIMIT = 600      # answers kept after their quiz or mock leaves the visible history
RECENT = 20          # chances shown in "4 of the last 20"
REPEATED = 2         # different questions before one mistake is called a habit
PASSES = 3           # correct answers on new questions needed to call it fixed
GAP = timedelta(days=2)
FRESH = timedelta(days=21)


def rows_to_events(rows, when):
    # Histories are newest first. Oldest first keeps the order when two times are equal.
    return [[row[when], key, choice] for row in reversed(rows) for key, choice in zip(row['questions'], row['choices']) if choice is not None]


def keep(settings, rows, when):
    """Log entries to save when `rows` drop out of the visible history."""
    log = settings.get('mistake_log', [])+[e for e in rows_to_events(rows, when) if TRAPS.get(e[1])]
    return sorted(log, key=lambda e: stamp(e[0]))[-LOG_LIMIT:]


def events(settings):
    found = [*settings.get('mistake_log', []), *rows_to_events(settings.get('core_history', []), 'completed_at'),
             *rows_to_events(settings.get('mock_history', []), 'completed')]
    return sorted(((stamp(when), key, choice) for when, key, choice in found if key in BANK), key=lambda e: e[0])


def drill(kind, missed, last, now, checking):
    """Five questions. New ones are the only proof, so a practice round also reuses two missed ones."""
    new = [k for k in POOLS[kind] if k not in last or now-last[k] >= FRESH]
    near = {BANK[k]['topic'] for k in missed}
    new.sort(key=lambda k: (k in last, BANK[k]['topic'] not in near, LEVELS.index(BANK[k]['difficulty'])))
    new = [k for k in new if k not in missed[:2]]
    picked = new[:5] if checking else [*missed[:2], *new[:3]]
    rest = sorted((k for k in POOLS[kind] if k not in picked), key=lambda k: last.get(k, now-FRESH))
    return (picked+rest)[:5], len(new)


def diagnose(settings, now):
    """Which mistakes repeat, which are improving and which are fixed.

    Fixed means three correct answers on questions not seen for three weeks, the
    latest at least two days after the last slip. Retrying a question proves recall only.
    """
    last, tracks = {}, {}
    for when, key, choice in events(settings):
        fresh = key not in last or when-last[key] >= FRESH
        last[key] = when
        for kind in TRAPS[key]:
            t = tracks.setdefault(kind, dict(recent=[], missed=[], passes=[], slipped=None, returned=False, fixed=False))
            took = kind in TAGS[key][choice]
            t['recent'] = [*t['recent'], took][-RECENT:]
            if took:
                t.update(returned=t['returned'] or t['fixed'], passes=[], slipped=when)
                t['missed'] = [key, *(k for k in t['missed'] if k != key)]
            elif t['slipped'] and fresh and choice == BANK[key]['answer']:
                t['passes'].append(when)
            t['fixed'] = (len(t['missed']) >= REPEATED and len(t['passes']) >= PASSES
                          and t['passes'][-1].date() >= (t['slipped']+GAP).date())
    rows, once = [], 0
    for kind, t in tracks.items():
        if len(t['missed']) < REPEATED:
            once += bool(t['missed'])
            continue
        label, rule, example, ask = TYPES[kind]
        check = t['slipped']+GAP
        questions, unseen = drill(kind, t['missed'], last, now, now.date() >= check.date())
        rows.append(dict(key=kind, label=label, rule=rule, example=example, ask=ask,
                         status='fixed' if t['fixed'] else 'improving' if t['passes'] else 'open', returned=t['returned'],
                         slips=sum(t['recent']), chances=len(t['recent']), passes=min(len(t['passes']), PASSES), needed=PASSES,
                         last=t['slipped'].isoformat(), check=check.isoformat(), checking=now.date() >= check.date(),
                         topics=list(dict.fromkeys(BANK[k]['topic'] for k in t['missed']))[:3], missed=t['missed'][:3],
                         drill=questions, unseen=unseen))
    order = {'open': 0, 'improving': 1, 'fixed': 2}
    rows.sort(key=lambda r: (order[r['status']], -r['slips']*r['slips']/r['chances'], r['key']))
    return dict(items=rows, once=once, answers=sum(1 for _ in events(settings)))


def headline(found):
    """The one mistake worth showing on the dashboard, or None."""
    top = next((r for r in found['items'] if r['status'] != 'fixed' and (r['status'] == 'open' or r['checking'])), None)
    return {k: top[k] for k in ('key', 'label', 'slips', 'chances', 'status')} if top else None
