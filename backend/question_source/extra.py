"""Later additions. New items go here so that existing question IDs never move."""
from fractions import Fraction as F
from itertools import product
from math import gcd, lcm
from kit import topic, q, add, num, rs
from quant_more import table
from reading import passage

@q('numbers', 'Bells ringing together', 'I', [(12, 18, 30), (15, 20, 24), (8, 14, 21)], '{} minutes')
def _(a, b, c):
    l = lcm(a, b, c)
    return (f'Three alarms ring every {a}, {b} and {c} minutes. They have just rung together. After how many minutes will they next ring together?', l,
            [(gcd(a, gcd(b, c)), 'This is the HCF. You need a time that all three intervals divide.'), (lcm(a, b), 'This works for only the first two alarms.'), (a+b+c, 'Adding the intervals does not find a common time.'), (2*l, 'They ring together once before this.')],
            f'The LCM of {a}, {b} and {c} is {l}, so they next ring together after {l} minutes.', next(t for t in range(1, 9999) if t % a == t % b == t % c == 0))

@q('numbers', 'Largest number leaving equal remainders', 'C', [(77, 113, 5), (62, 98, 8), (127, 175, 7)])
def _(a, b, r):
    g = gcd(a-r, b-r)
    return (f'What is the largest number that divides {a} and {b} and leaves remainder {r} each time?', g,
            [(gcd(a, b), 'Take away the remainder before finding the HCF.'), (g//2, 'This works, but it is not the largest.'), (g+r, 'The remainder should not be added back.'), (b-a, 'Check the remainders: they must both match.'), (g//3, 'This works, but it is not the largest.')],
            f'Subtract the remainder: {a-r} and {b-r}. Their HCF is {g}, which divides both exactly.', max(k for k in range(r+1, a) if a % k == r == b % k))

@q('ratio', 'Voters and percentages', 'I', [(10000, 10, 60), (8000, 25, 55), (20000, 20, 65)], '{} votes')
def _(t, inv, w):
    valid = F(t*(100-inv), 100); m = valid*(2*w-100)/100
    return (f'In an election between two candidates, {num(t)} votes were cast and {inv}% were invalid. The winner got {w}% of the valid votes. By how many votes did the winner win?', m,
            [(F(t*(2*w-100), 100), 'This includes the invalid votes.'), (valid*w/100, 'This is the winner’s total, not the margin.'), (valid*(100-w)/100, 'This is the loser’s total.')],
            f'Valid votes: {num(valid)}. The margin is {w}% − {100-w}% = {2*w-100}% of them, which is {num(m)}.', valid*w/100-valid*(100-w)/100)

@q('averages', 'Average after a new score', 'F', [(9, 40, 60), (11, 30, 54), (19, 25, 65)])
def _(n, a, s):
    x = F(n*a+s, n+1)
    return (f'A batter averages {a} runs over {n} innings and then scores {s}. What is the new average?', x,
            [(F(a+s, 2), 'The old average covers many innings, so it counts for more than one score.'), (a+s, 'This adds an average and a score.'), (F(n*a+s, n), 'Divide by the new number of innings.'), (a, 'A score above the average raises it.')],
            f'Total runs are {n} × {a} + {s} = {num(n*a+s)}. Divide by {n+1} innings to get {num(x)}.', F(sum([a]*n+[s]), n+1), f'the extra {s-a} runs are shared over {n+1} innings: {a} + {num(F(s-a,n+1))}.')

G = {'Email': [2000, 100, 20], 'Search': [5000, 400, 60], 'Video': [8000, 240, 30], 'Social': [4000, 200, 50]}
ask = table('t5', 'Online advertising in one week', ['Channel', 'Views', 'Clicks', 'Sign-ups'], G)
ask('Rates', 'I', 'Which channel has the highest click rate (clicks ÷ views)?', 'Search', [('Email', 'Email has 100 ÷ 2,000 = 5%.'), ('Video', 'Video has the most views but only 3%.'), ('Social', 'Social has 200 ÷ 4,000 = 5%.')], 'Click rates are Email 5%, Search 8%, Video 3% and Social 5%.', max(G, key=lambda k: F(G[k][1], G[k][0])))
ask('Rates', 'I', 'What percentage of Social clicks led to a sign-up?', 25, [(1.25, 'This divides sign-ups by views.'), (5, 'This is the click rate.'), (50, 'This is the number of sign-ups.')], '50 sign-ups from 200 clicks is 25%.', F(5000, 200), '{}%')
ask('Totals', 'F', 'How many sign-ups came from all channels together?', 160, [(940, 'This is the total number of clicks.'), (140, 'One channel has been left out.'), (40, 'This is the average per channel.')], 'Add the last column: 20 + 60 + 30 + 50 = 160.', sum(v[2] for v in G.values()))
ask('Drawing conclusions', 'C', 'Next week Video gets twice the views, with the same rates. How many more sign-ups are expected in total?', 30, [(60, 'This is the new Video total, not the increase.'), (160, 'Only Video changes.'), (240, 'This is the increase in clicks.')], 'The same rates on twice the views give twice the sign-ups: 60 instead of 30, an increase of 30.', F(30, 8000)*16000-30)
H = {'Monday': [240, 12], 'Tuesday': [300, 9], 'Wednesday': [250, 15], 'Thursday': [360, 18]}
ask = table('t6', 'Parts made and rejected at a factory', ['Day', 'Made', 'Rejected'], H)
ask('Rates', 'I', 'Which day had the lowest rejection rate?', 'Tuesday', [('Monday', 'Monday’s rate was 5%.'), ('Wednesday', 'Wednesday’s rate was 6%, the highest.'), ('Thursday', 'Thursday’s rate was 5%.')], 'Rates are Monday 5%, Tuesday 3%, Wednesday 6% and Thursday 5%.', min(H, key=lambda k: F(H[k][1], H[k][0])))
ask('Overall rate', 'C', 'What was the overall rejection rate for the four days, to one decimal place?', 4.7, [(4.8, 'This averages the four daily rates, though the days had different output.'), (5, 'This is the rate on Monday and Thursday only.'), (5.4, 'This is the number rejected divided by 1,000.')], '54 rejected out of 1,150 made is about 4.7%. Averaging the daily rates would ignore the different daily totals.', round(F(5400, 1150)*10)/F(10), '{}%')
ask('Good parts', 'F', 'How many good parts were made on Thursday?', 342, [(360, 'This includes the rejected parts.'), (378, 'Rejected parts must be subtracted, not added.'), (291, 'This is Tuesday’s figure.')], '360 made less 18 rejected leaves 342.', 360-18)
ask('Meeting a target', 'I', 'The target is 1,200 good parts over five days. How many good parts are needed on Friday?', 104, [(50, 'This uses parts made, without removing the rejects.'), (240, 'This is an equal daily share, not what is left.'), (1096, 'This is the number already made.')], 'Good parts so far are 228 + 291 + 235 + 342 = 1,096. The target needs 1,200 − 1,096 = 104 more.', 1200-sum(a-b for a, b in H.values()))

topic('percentage', 'Percentages in practice', 'Quantitative')

# ---------------------------------------------------------------- clocks, calendars and groups
topic('clocks', 'Clocks, calendars & groups', 'Logical reasoning')

@q('clocks', 'Angle between clock hands', 'I', [(4, 30), (7, 20), (9, 40), (2, 50)], '{}°')
def _(h, m):
    a = abs(F(60*h-11*m, 2)); a = min(a, 360-a); raw = abs(30*h-6*m); raw = min(raw, 360-raw)
    return (f'What is the smaller angle between the hands of a clock at {h}:{m:02d}?', a,
            [(raw, 'The hour hand also moves between hours, by half a degree each minute.'), (360-a, 'This is the larger angle.'), (a+5, 'Recheck how far the hour hand has moved.'), (a-5, 'Recheck how far the hour hand has moved.')],
            f'The hour hand is at 30 × {h} + 0.5 × {m} = {num(30*h+F(m,2))}°. The minute hand is at 6 × {m} = {6*m}°. The smaller angle is {num(a)}°.',
            (lambda x: min(x, 360-x))(abs(sum([F(1, 2)]*(h*60+m))-6*m)))

@q('clocks', 'Clock that gains or loses time', 'C', [(5, 'gains', 12), (4, 'loses', 15), (10, 'gains', 9)])
def _(g, verb, hours):
    s = 1 if verb == 'gains' else -1
    def t(minutes): total = (8*60+minutes) % (24*60); return f'{(total//60-1)%12+1}:{total%60:02d} {"am" if total < 720 else "pm"}'
    return (f'A clock is set correctly at 8:00 am. It {verb} {g} minutes every hour. What does it show when the correct time is {hours} hours later?', t(hours*60+s*g*hours),
            [(t(hours*60-s*g*hours), f'The clock {verb} time, so the change goes the other way.'), (t(hours*60), 'This is the correct time, not what the clock shows.'), (t(hours*60+s*g), 'The change happens every hour, not just once.')],
            f'After {hours} hours the correct time is {t(hours*60)}. The clock {verb} {g} × {hours} = {g*hours} minutes, so it shows {t(hours*60+s*g*hours)}.', t(sum(60+s*g for _ in range(hours))))

@q('clocks', 'Leap years and weekdays', 'I', [(2023, 'Sunday', 1), (2024, 'Monday', 2), (2027, 'Friday', 1)])
def _(y, d, shift):
    D = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']; i = D.index(d)
    import datetime
    if datetime.date(y, 1, 1).weekday() != i: raise ValueError('wrong weekday for that year')
    kind = 'a leap year with 366 days' if shift == 2 else 'an ordinary year with 365 days'
    return (f'1 January {y} {"is" if y > 2026 else "was"} a {d}. On which day does 1 January {y+1} fall?', D[(i+shift) % 7],
            [(D[(i+3-shift) % 7], f'{y} is {kind}. Recheck the number of extra days.'), (d, 'A year is not a whole number of weeks.'), (D[(i-1) % 7], 'The day moves forward, not back.')],
            f'{y} is {kind}: 52 weeks and {shift} day{"s" if shift>1 else ""}. So the day moves forward by {shift}.', D[datetime.date(y+1, 1, 1).weekday()])

@q('clocks', 'Two overlapping groups', 'F', [(60, 35, 30, 15), (80, 50, 40, 20), (100, 65, 45, 25)])
def _(t, a, b, both):
    n = t-(a+b-both)
    return (f'In a group of {t} students, {a} know Python, {b} know Java and {both} know both. How many know neither?', n,
            [(a+b-both, 'This is how many know at least one language.'), (t-a, 'This leaves out those who know only Java.'), (abs(t-a-b) if abs(t-a-b) != n else both, 'Those who know both have been counted twice.'), (a+b-2*both, 'This is how many know exactly one language.')],
            f'At least one: {a} + {b} − {both} = {a+b-both}. Neither: {t} − {a+b-both} = {n}.', sum(1 for i in range(t) if not (i < a or a-both <= i < a-both+b)))

@q('clocks', 'Exactly one group', 'I', [(28, 22, 10), (45, 35, 20), (36, 30, 12)])
def _(a, b, both):
    x = a+b-2*both
    return (f'In a club, {a} members play chess, {b} play carrom and {both} play both. How many play exactly one of the two games?', x,
            [(a+b-both, 'This also counts those who play both.'), (a+b, 'Those who play both have been counted twice.'), (a-both, 'This counts only those who play just chess.'), (both, 'These members play both games.')],
            f'Only chess: {a} − {both} = {a-both}. Only carrom: {b} − {both} = {b-both}. Together {x}.', len(set(range(a)) ^ set(range(a-both, a-both+b))))

@q('clocks', 'Painted cube', 'C', [(3, 2), (4, 1), (5, 0)])
def _(n, faces):
    cells = [sum(v in (0, n-1) for v in c) for c in product(range(n), repeat=3)]
    x = cells.count(faces); m = n-2
    ways = {0: f'({n} − 2)³ = {m}³', 1: f'6 × ({n} − 2)² = 6 × {m*m}', 2: f'12 × ({n} − 2) = 12 × {m}'}[faces]
    return (f'A cube is painted on all sides and then cut into {n**3} equal small cubes. How many small cubes have {["no", "exactly one", "exactly two"][faces]} painted face{"s" if faces != 1 else ""}?', x,
            [(cells.count(k), f'This is the number with {["no", "one", "two", "three"][k]} painted face{"s" if k != 1 else ""}.') for k in (3, 2, 1, 0) if k != faces]+[(n**3, 'This is the total number of small cubes.'), (n*n, 'This counts one whole face, including its edges.')],
            f'There are {n} small cubes along each edge. The number needed is {ways} = {x}.', {0: m**3, 1: 6*m*m, 2: 12*m}[faces])

# ---------------------------------------------------------------- more verbal practice
def g(concept, level, prompt, answer, wrong, why): add('grammar', concept, level, prompt, answer, wrong, why)
g('Active and passive', 'F', 'Change to the passive: “The team completed the survey.”', 'The survey was completed by the team.', [('The survey is completed by the team.', 'The original is in the past.'), ('The survey has completed by the team.', 'The passive needs a form of “be”.'), ('The team was completed by the survey.', 'The subject and object have been swapped.')], 'The object becomes the subject, and “completed” becomes “was completed” in the past.')
g('Active and passive', 'I', 'Change to the passive: “They are repairing the lift.”', 'The lift is being repaired.', [('The lift is repaired.', 'The original shows an action in progress.'), ('The lift was being repaired.', 'The original is in the present.'), ('The lift has been repaired.', 'The repair is not finished.')], 'The present continuous passive is “is being” with the past participle.')
g('Active and passive', 'C', 'Change to the active: “The results will have been published by the board by noon.”', 'The board will have published the results by noon.', [('The board will publish the results by noon.', 'This loses the idea of being finished by noon.'), ('The board would have published the results by noon.', '“Would have” suggests that it did not happen.'), ('The board has published the results by noon.', 'The original is about the future.')], 'Keep the future perfect: “will have been published” becomes “will have published”.')
g('Reported speech', 'I', 'Change to reported speech: She said, “I am leaving tomorrow.”', 'She said that she was leaving the next day.', [('She said that she is leaving tomorrow.', 'With a past reporting verb, the tense and time words normally change.'), ('She said that I was leaving the next day.', '“I” refers to the speaker, so it becomes “she”.'), ('She told that she was leaving the next day.', '“Told” needs a person after it.')], '“Am” becomes “was”, “I” becomes “she” and “tomorrow” becomes “the next day”.')
def idiom(level, text, answer, wrong, why): add('vocabulary', 'Idioms', level, f'What does the phrase in quotation marks mean?\n{text}', answer, wrong, why)
idiom('F', 'The new schedule is “up in the air” until Friday.', 'Not yet decided', [('Very ambitious', 'The phrase refers to uncertainty.'), ('Posted online', 'It has nothing to do with where it is shown.'), ('Cancelled', 'It may still go ahead.')], 'Something “up in the air” is still uncertain.')
idiom('I', 'Let us not “beat about the bush”; the project is over budget.', 'Avoid the main point', [('Search for something', 'The phrase is not literal.'), ('Spend too much', 'The budget is the topic, not the meaning of the phrase.'), ('Work outdoors', 'The phrase is not literal.')], 'The speaker wants to say the main point directly instead of talking around it.')
idiom('I', 'Fixing the login bug was only “the tip of the iceberg”.', 'A small visible part of a much larger problem', [('The coldest part of the job', 'The phrase is not about temperature.'), ('The final step', 'It suggests that much more remains.'), ('An easy success', 'It warns of a larger problem.')], 'Most of an iceberg is under water, so the visible part hints at something much bigger.')
idiom('C', 'His apology “cut no ice” with the client.', 'Had no effect', [('Made the client angry', 'It simply failed to persuade.'), ('Was accepted at once', 'This is the opposite.'), ('Was too late', 'Timing is not part of the meaning.')], 'If something “cuts no ice”, it fails to impress or persuade.')
passage('read11', 'I', 'Many people believe that multitasking saves time. In fact, the brain rarely does two demanding things at once. It switches between them, and every switch has a cost: a moment to remember where you were and what came next. For simple tasks, such as folding clothes while listening to music, the cost is tiny. For tasks that need careful thought, it can add up to a large part of the working day. People who multitask most often are not necessarily the best at it. Some studies suggest that they are more easily distracted than others.', [
 ('Main idea', 'What is the main idea of the passage?', 'Switching between demanding tasks costs time', [('Music helps people work faster', 'Music is only part of an example.'), ('Simple tasks should be avoided', 'The passage says that their cost is tiny.'), ('Practice makes people good at multitasking', 'The passage suggests that this is not always so.')], 'The passage corrects a common belief by explaining the cost of each switch.'),
 ('Finding details', 'Why is folding clothes while listening to music mentioned?', 'As an example of combining tasks at little cost', [('As an example of careful thought', 'It is described as simple.'), ('To show that chores waste time', 'The passage does not say this.'), ('To suggest a way to relax', 'Relaxing is not discussed.')], 'It shows when doing two things together works well, in contrast to tasks that need thought.'),
 ('Meaning in context', 'In this passage, “add up to” means', 'grow to a total of', [('calculate correctly', 'No sum is being worked out by anyone.'), ('make sense', 'This is a different use of “add up”.'), ('improve', 'The cost grows. Nothing gets better.')], 'Many small costs together become a large part of the day.'),
 ('Inference', 'Which habit would the author most likely recommend for writing a report?', 'Turn off notifications and work on the report alone', [('Reply to messages between sentences', 'Each reply would be a costly switch.'), ('Write two reports at the same time', 'Both need careful thought.'), ('Watch a lecture while writing', 'Both tasks need attention.')], 'Report writing needs careful thought, so fewer switches means less time lost.')])
passage('read12', 'C', 'The first bicycles were sold as toys for wealthy men. They were heavy, costly and hard to control. What turned them into transport was not one invention but several modest ones: a chain that let the wheels be the same size, tyres filled with air, and brakes that could be trusted. None of these would have impressed a crowd on its own. Together they made a machine that a clerk could ride to work, and that women used to travel without asking anyone’s permission. Histories of technology prefer the lone genius. The bicycle suggests we should pay more attention to the patient improvers.', [
 ('Main idea', 'What is the author’s main point?', 'Many small improvements can matter more than one great invention', [('Bicycles were invented by a lone genius', 'The author argues against this kind of story.'), ('Early bicycles were better than later ones', 'They were heavy, costly and hard to control.'), ('Wealthy men stopped riding bicycles', 'This is not stated.')], 'The bicycle became useful through several modest changes, which the author uses to make a wider point.'),
 ('Finding details', 'Which improvement allowed both wheels to be the same size?', 'The chain', [('The air-filled tyres', 'These are listed as a separate improvement.'), ('The brakes', 'These made the machine safer.'), ('The lighter frame', 'The passage does not mention this change.')], 'The passage describes “a chain that let the wheels be the same size”.'),
 ('Inference', 'Why does the author mention women travelling “without asking anyone’s permission”?', 'To show that the bicycle had a social effect', [('To suggest that women disliked bicycles', 'The passage says that they used them.'), ('To explain how brakes work', 'The brakes are a separate point.'), ('To argue that bicycles were unsafe', 'Trusted brakes made them safer.')], 'The detail shows that the machine gave people independence as well as transport.'),
 ('Tone and purpose', 'The author’s view of “the patient improvers” is', 'respectful', [('critical', 'The author thinks that they deserve more attention.'), ('amused', 'The tone is serious.'), ('doubtful', 'The author credits them with the bicycle’s success.')], 'The author says that we “should pay more attention” to them.')])

g('Tense', 'F', 'Which sentence is correct?', 'She usually takes the 8 am train.', [('She usually is taking the 8 am train.', 'A regular habit takes the simple present.'), ('She usually take the 8 am train.', '“She” needs “takes”.'), ('She is usually take the 8 am train.', '“Is” cannot be followed by “take”.')], 'Habits take the simple present, and “she” needs the ending “-s”.')
g('Punctuation', 'I', 'Which sentence uses the apostrophe correctly?', 'The company changed its policy because it’s outdated.', [('The company changed it’s policy because its outdated.', 'The two forms have been swapped.'), ('The company changed it’s policy because it’s outdated.', '“It’s” means “it is”, which does not fit before “policy”.'), ('The company changed its policy because its outdated.', 'The second one means “it is”, so it needs an apostrophe.')], '“Its” shows possession. “It’s” is short for “it is”.')
g('Punctuation', 'I', 'Which sentence is punctuated correctly?', 'After the meeting, we reviewed the notes, updated the plan and sent it to the client.', [('After the meeting we, reviewed the notes updated the plan and sent it to the client.', 'The comma splits the subject from its verb, and the list needs one.'), ('After the meeting, we reviewed the notes updated the plan and, sent it to the client.', 'A comma is needed after “notes”, not after “and”.'), ('After, the meeting we reviewed, the notes, updated the plan and sent it to the client.', 'A comma should not separate a verb from its object.')], 'Use a comma after the opening phrase and between items in the list.')
g('Professional writing', 'I', 'Which line is the best way to ask a recruiter about your interview result?', 'Could you please tell me when I can expect to hear about the result?', [('Tell me my result today.', 'This is an order and sounds rude.'), ('I am waiting since long for result.', 'This has grammar errors and sounds impatient.'), ('Kindly do the needful regarding my result.', 'This is unclear about what you want.')], 'It is polite and asks a clear question.')
g('Professional writing', 'F', 'Which subject line is best for an email that sends your resume for a data analyst post?', 'Application for Data Analyst – Asha Rao', [('Hi', 'This does not say what the email is about.'), ('URGENT!!! PLEASE READ', 'Capitals and false urgency look unprofessional.'), ('My document', 'This does not mention the post or your name.')], 'It names the post and the applicant, so the email is easy to find.')

@q('percentage', 'Percentage of a percentage', 'F', [(800, 60, 25), (1500, 40, 30), (2400, 75, 20)])
def _(n, a, b):
    x = F(n*a*b, 10000)
    return (f'Of {num(n)} applicants, {a}% passed the written test. {b}% of those who passed were offered jobs. How many were offered jobs?', x,
            [(F(n*a, 100), 'This is how many passed the written test.'), (F(n*b, 100), 'The offers went to a share of those who passed, not of all applicants.'), (F(n*(a-b), 100), 'Percentages of different groups cannot be subtracted.'), (F(n*a, 100)-x, 'This is how many passed but were not offered jobs.')],
            f'{a}% of {num(n)} is {num(F(n*a,100))}. {b}% of that is {num(x)}.', F(n)*F(a, 100)*F(b, 100))

@q('percentage', 'Percentage more and less', 'I', [(25,), (20,), (60,)], '{}%')
def _(r):
    x = F(100*r, 100+r)
    return (f'Anu earns {r}% more than Binu. By what percentage is Binu’s income less than Anu’s?', x,
            [(r, 'The two percentages have different bases, so they are not equal.'), (F(100*r, 100-r), 'The base should be Anu’s larger income.'), (100-r, 'This does not compare the two incomes.')],
            f'If Binu earns ₹100, Anu earns ₹{100+r}. The gap of ₹{r} is {r} ÷ {100+r} = {num(x)}% of Anu’s income.', 100-F(10000, 100+r))

@q('percentage', 'Keeping spending the same', 'I', [(25,), (60,), (100,)], '{}%')
def _(r):
    x = F(100*r, 100+r)
    return (f'The price of rice rises by {r}%. By what percentage must a family cut the amount it uses to keep its spending the same?', x,
            [(r, 'Cutting by the same percentage would reduce the spending.'), (F(r, 2) if F(r, 2) != x else F(r, 4), 'Check: price × quantity would change.'), (100-x, 'This is the percentage of rice still used.'), (F(3*x, 2), 'Check: price × quantity would change.')],
            f'The price becomes {num(F(100+r,100))} times as much, so the quantity must become {num(100-x)}% of the old amount. That is a cut of {num(x)}%.', next(F(k, 2) for k in range(1, 200) if (100+r)*(100-F(k, 2)) == 10000))

@q('percentage', 'Exam pass marks', 'C', [(30, 20, 45, 25), (35, 14, 50, 31), (25, 30, 40, 15)], '{} marks')
def _(a, short, b, over):
    t = F((short+over)*100, b-a)
    return (f'A student who scores {a}% fails by {short} marks. Another who scores {b}% gets {over} marks more than the pass mark. What is the maximum mark?', t,
            [(t*a/100+short, 'This is the pass mark.'), (F(abs(over-short)*100, b-a), 'One student is below the pass mark and the other above it, so the gaps add.'), (t+50, 'Check it against both students: the pass marks do not agree.'), (t-50, 'Check it against both students: the pass marks do not agree.')],
            f'The gap between the students is {b-a}% of the total and also {short} + {over} = {short+over} marks. So the maximum is {short+over} × 100 ÷ {b-a} = {num(t)}.', next(k for k in range(10, 3000) if F(a*k, 100)+short == F(b*k, 100)-over))
