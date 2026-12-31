"""Quantitative aptitude, second half: work, motion, numbers, algebra, geometry, chance and tables."""
from fractions import Fraction as F
from itertools import combinations, permutations, product
from math import gcd, lcm, comb, factorial
from kit import topic, q, rs, num, add

# ---------------------------------------------------------------- work
topic('work', 'Time, work & pipes', 'Quantitative')

@q('work', 'Working together', 'F', [(12, 6), (20, 30), (15, 10)], '{} days')
def _(a, b):
    t = F(a*b, a+b)
    return (f'Anil can finish a job in {a} days and Bina in {b} days. How long will they take together?', t,
            [(F(a+b, 2), 'Averaging the times is wrong: two people together are faster than either alone.'), (a+b, 'Adding days would mean help slows the work down.'), (abs(a-b), 'Subtracting times does not combine the work rates.'), (t+1, 'In this time they would do more than the whole job.')],
            f'In one day they finish 1/{a} + 1/{b} = {F(1,a)+F(1,b)} of the job, so it takes {num(t)} days.', 1/(F(1, a)+F(1, b)),
            f'(a × b) ÷ (a + b) = {a*b} ÷ {a+b}.')

@q('work', 'Finding one worker’s time', 'F', [(8, 12), (6, 10), (12, 20)], '{} days')
def _(t, a):
    b = F(t*a, a-t)
    return (f'Two painters finish a hall together in {t} days. One of them alone needs {a} days. How long does the other need alone?', b,
            [(a-t, 'Times cannot be subtracted. Subtract the amounts of work done per day.'), (F(a*t, a+t), 'This adds the two rates. The other painter’s rate is the difference.'), (a+t, 'Adding the times has no meaning here.'), (F(a+t, 2), 'Each painter alone must take longer than both together, but not by averaging.')],
            f'The other painter does 1/{t} − 1/{a} = {F(1,t)-F(1,a)} of the hall a day, so needs {num(b)} days.', next(x for x in range(1, 500) if F(1, x)+F(1, a) == F(1, t)))

@q('work', 'One worker leaves early', 'I', [(20, 30, 6), (15, 10, 3), (24, 12, 4)], '{} days')
def _(a, b, k):
    done = k*(F(1, a)+F(1, b)); x = (1-done)*b
    return (f'Xavi can do a task in {a} days and Yamini in {b} days. They work together for {k} days, then Xavi leaves. How many more days does Yamini need to finish?', x,
            [(x+k, 'This is the total time from the start. The question asks for the extra days.'), ((1-done)*a, 'This has Xavi finishing the task instead of Yamini.'), (b-k, 'This ignores the work Xavi did.'), (x+1, 'Yamini would finish before this.')],
            f'Together they finish {done} of the task in {k} days. The remaining {1-done} takes Yamini {1-done} × {b} = {num(x)} days.',
            next(F(d, 2) for d in range(1, 200) if F(k, a)+(k+F(d, 2))/b == 1))

@q('work', 'People and days', 'F', [(12, 15, 20), (18, 10, 12), (24, 14, 16)], '{} days')
def _(m, d, n):
    x = F(m*d, n)
    return (f'{m} workers can build a wall in {d} days. At the same rate, how long will {n} workers take?', x,
            [(F(n*d, m), 'This uses direct proportion. The number of days changes the opposite way to the number of workers.'), (d+(n-m), 'Work is not found by adding the difference in workers.'), (d, 'Changing the number of workers changes the time.'), (x+1, 'By this time the wall would already be complete.')],
            f'The job is {m} × {d} = {num(m*d)} worker-days. Divide by {n} workers to get {num(x)} days.', next(F(k, 2) for k in range(1, 400) if F(k, 2)*n == m*d))

@q('work', 'People, days and hours', 'I', [(10, 12, 6, 8, 9), (15, 8, 7, 12, 10), (16, 9, 5, 12, 6)], '{} days')
def _(m, d, h, n, g):
    x = F(m*d*h, n*g)
    return (f'{m} people working {h} hours a day finish an order in {d} days. How many days will {n} people working {g} hours a day need?', x,
            [(F(m*d, n), 'This leaves out the change in hours per day.'), (F(d*h, g), 'This leaves out the change in the number of people.'), (F(n*d*g, m*h), 'This inverts the relationship. More hours means fewer days.'), (x+2, 'This gives more person-hours than the order needs.')],
            f'The order needs {m} × {d} × {h} = {num(m*d*h)} person-hours. {n} people give {n*g} person-hours a day, so {num(x)} days.', next(F(k, 1) for k in range(1, 200) if k*n*g == m*d*h))

@q('work', 'Pipes filling and emptying', 'I', [(6, 8, 12), (10, 15, 30), (12, 20, 15)], '{} hours')
def _(a, b, c):
    r = F(1, a)+F(1, b)-F(1, c); t = 1/r
    return (f'Pipes A and B fill a tank in {a} and {b} hours. Pipe C empties it in {c} hours. With all three open, how long does an empty tank take to fill?', t,
            [(1/(F(1, a)+F(1, b)), 'This leaves out pipe C, which empties the tank.'), (1/(F(1, a)+F(1, b)+F(1, c)), 'Pipe C removes water, so its rate must be subtracted.'), (a+b-c, 'Times cannot be added and subtracted. Use rates per hour.'), (t+1, 'The tank would overflow before this.')],
            f'Each hour the tank gains 1/{a} + 1/{b} − 1/{c} = {r}. It fills in {num(t)} hours.', t if sum([r]*int(t))+r*(t-int(t)) == 1 else 0,
            f'take a tank of {lcm(a,b,c)} units: +{lcm(a,b,c)//a} +{lcm(a,b,c)//b} −{lcm(a,b,c)//c} units an hour.')

@q('work', 'Working on alternate days', 'C', [(12, 6), (10, 15), (9, 18)], '{} days')
def _(a, b):
    left, day = F(1), F(0)
    turn = [F(1, a), F(1, b)]; i = 0
    while left > 0:
        if left >= turn[i % 2]: left -= turn[i % 2]; day += 1
        else: day += left/turn[i % 2]; left = F(0)
        i += 1
    t = F(a*b, a+b)
    return (f'P can do a job in {a} days and Q in {b} days. They work on alternate days, one person a day, with P starting. How long does the job take?', day,
            [(t, 'This is the time if both worked every day.'), (F(a+b, 2) if F(a+b, 2) != day else day+2, 'This averages the two times, which does not track the work done.'), (day+1, 'The job is already complete before this.'), (day-1, 'Some work is still left at this point.')],
            f'Every two days they finish 1/{a} + 1/{b} = {F(1,a)+F(1,b)} of the job. Follow the pairs of days until the work reaches 1: {num(day)} days.',
            (lambda p: p*2+((1-p*(F(1, a)+F(1, b)))*a if (1-p*(F(1, a)+F(1, b))) <= F(1, a) else 1+(1-p*(F(1, a)+F(1, b))-F(1, a))*b))(int(1/(F(1, a)+F(1, b)))))

# ---------------------------------------------------------------- speed
topic('speed', 'Speed, trains & boats', 'Quantitative')

@q('speed', 'Train passing a pole or platform', 'F', [(150, 54, 0), (240, 72, 160), (180, 90, 220)], '{} seconds')
def _(l, v, p):
    s = F(v*5, 18); t = (l+p)/s
    what = f'a platform {p} m long' if p else 'a signal pole'
    return (f'A train {l} m long runs at {v} km/h. How long does it take to pass {what} completely?', t,
            [(F(l, 1)/s if p else F(l, v), 'The train must cover its own length plus the platform.' if p else 'Change km/h to m/s before dividing.'), (F(p, 1)/s if p else 2*t, 'The train’s own length must also clear the platform.' if p else 'The train covers its length only once.'), (F(l+p, v), 'Change km/h to m/s before dividing.'), (t+4, 'The train is already clear before this.')],
            f'{v} km/h = {num(s)} m/s. The distance is {l}{f" + {p}" if p else ""} = {l+p} m, so the time is {l+p} ÷ {num(s)} = {num(t)} seconds.', F((l+p)*3600, v*1000))

@q('speed', 'Two trains crossing', 'I', [(120, 180, 60, 48, 'opposite directions'), (200, 150, 72, 54, 'opposite directions'), (160, 140, 90, 54, 'the same direction')], '{} seconds')
def _(a, b, u, v, way):
    r = u+v if way[0] == 'o' else u-v; w = u-v if way[0] == 'o' else u+v
    t = F((a+b)*18, r*5)
    return (f'Trains of length {a} m and {b} m run in {way} at {u} km/h and {v} km/h. How long do they take to cross each other completely?', t,
            [(F((a+b)*18, w*5), 'Use the sum of speeds for opposite directions and the difference for the same direction.'), (F(max(a, b)*18, r*5), 'Both lengths must be covered, not just the longer train.'), (F(a+b, r), 'Change km/h to m/s before dividing.'), (t+5, 'The trains have separated before this.')],
            f'Relative speed is {r} km/h = {num(F(r*5,18))} m/s. The distance is {a} + {b} = {a+b} m. Time = {num(t)} seconds.', F(a+b, 1)/(F(r*1000, 3600)))

@q('speed', 'Boat in a stream', 'F', [(12, 4, 48), (15, 3, 36), (10, 2, 24)], '{} hours')
def _(b, s, d):
    t = F(d, b-s)
    return (f'A boat moves at {b} km/h in still water. The stream flows at {s} km/h. How long does the boat take to go {d} km upstream?', t,
            [(F(d, b+s), 'This is the downstream time. Going upstream, the current slows the boat.'), (F(d, b), 'This ignores the current.'), (F(d, b-s)+F(d, b+s), 'This is the time for the round trip.')],
            f'Upstream speed is {b} − {s} = {b-s} km/h. Time = {d} ÷ {b-s} = {num(t)} hours.', next(F(k, 4) for k in range(1, 100) if F(k, 4)*b-F(k, 4)*s == d))

@q('speed', 'Finding still-water speed', 'I', [(30, 2, 3), (48, 3, 4), (60, 4, 6)], '{} km/h')
def _(d, a, b):
    dn, up = F(d, a), F(d, b)
    return (f'A boat covers {d} km downstream in {a} hours and returns upstream in {b} hours. What is its speed in still water?', (dn+up)/2,
            [((dn-up)/2, 'This is the speed of the stream.'), (dn, 'This is the downstream speed, which includes the current.'), (F(2*d, a+b), 'This is the average speed for the round trip, not the still-water speed.'), (up, 'This is the upstream speed.')],
            f'Downstream speed is {num(dn)} km/h and upstream speed is {num(up)} km/h. Still-water speed is their average, {num((dn+up)/2)} km/h.',
            next(F(x, 4) for x in range(1, 400) for y in [dn-F(x, 4)] if F(x, 4)-y == up))

@q('speed', 'Late and early arrival', 'C', [(40, 50, 6, 6), (30, 40, 10, 5), (4, 5, 10, 5)], '{} km')
def _(a, b, late, early):
    t = F(late+early, 60); d = t/(F(1, a)-F(1, b))
    return (f'At {a} km/h Nisha reaches her exam centre {late} minutes late. At {b} km/h she reaches {early} minutes early. How far away is the centre?', d,
            [(d/2, f'The time gap is {late} + {early} minutes, not half of that.'), (F(abs(late-early) or late, 60)/(F(1, a)-F(1, b)), 'Late and early lie on opposite sides of the start time, so the minutes add.'), (F(a+b, 2), 'This is an average speed, not a distance.'), (d+5, 'At this distance the two arrival times differ by more than stated.'), (d-5, 'At this distance the two arrival times differ by less than stated.')],
            f'The two trips differ by {late+early} minutes = {num(t)} hour. So d/{a} − d/{b} = {num(t)}, which gives d = {num(d)} km.',
            next(F(k, 6) for k in range(1, 600) if F(k, 6)/a-F(k, 6)/b == t))

@q('speed', 'Catching up', 'I', [(40, 60, 2), (45, 60, 1), (50, 80, 3)], '{} hours')
def _(a, b, h):
    t = F(a*h, b-a)
    return (f'A truck leaves a depot at {a} km/h. A car leaves {h} hour{"s" if h>1 else ""} later on the same road at {b} km/h. How long after starting does the car catch the truck?', t,
            [(t+h, 'This is measured from when the truck left, not the car.'), (F(a*h, b), 'The truck keeps moving, so divide by the difference in speeds.'), (F(a*h, a+b), 'Speeds are added only when vehicles move towards each other.'), (t+2, 'The car has already passed the truck by then.')],
            f'The truck is {a*h} km ahead when the car starts. The car gains {b-a} km each hour, so it takes {a*h} ÷ {b-a} = {num(t)} hours.', next(F(k, 6) for k in range(1, 200) if F(k, 6)*b == a*(h+F(k, 6))))

@q('speed', 'Walking at a fraction of usual speed', 'I', [(3, 4, 20), (4, 5, 15), (5, 6, 10)], '{} minutes')
def _(p, r, m):
    t = F(m*p, r-p)
    return (f'Walking at {p}/{r} of the usual speed, Omar reaches office {m} minutes late. What is the usual travel time?', t,
            [(F(m*r, r-p), 'This is the time for the slower trip.'), (F(m*r, p), 'Scaling the delay does not give the travel time.'), (F(m*p, r), 'Scaling the delay does not give the travel time.'), (t+10, 'With this usual time, the delay would be longer.')],
            f'At {p}/{r} of the speed the trip takes {r}/{p} of the time. The extra {num(F(r-p,p))} of the usual time is {m} minutes, so the usual time is {num(t)} minutes.',
            next(k for k in range(1, 500) if F(k*r, p)-k == m))

# ---------------------------------------------------------------- numbers
topic('numbers', 'Number properties', 'Quantitative')

@q('numbers', 'Unit digit of a power', 'F', [(7, 95), (3, 62), (8, 43)])
def _(a, n):
    cyc = [pow(a, k, 10) for k in range(1, 5)]; r = cyc[(n-1) % 4]
    return (f'What is the unit digit of {a}^{n}?', r, [(c, 'This comes from a different place in the repeating cycle. Recheck the remainder.') for c in cyc if c != r]+[(a*n % 10, 'This multiplies the base by the power instead of repeating the multiplication.')],
            f'Unit digits of powers of {a} repeat every four: {", ".join(map(str, cyc))}. {n} leaves remainder {n % 4} when divided by 4, so the unit digit is {r}.', int(str(a**n)[-1]))

@q('numbers', 'Greatest common length', 'F', [(84, 126), (96, 144), (150, 210)], '{} cm')
def _(a, b):
    g = gcd(a, b)
    return (f'Two ribbons are {a} cm and {b} cm long. What is the greatest equal length they can both be cut into with nothing left over?', g,
            [(g//2, 'This divides both, but a longer piece also works.'), (lcm(a, b), 'This is the LCM, which is longer than the ribbons.'), (b-a if b-a != g else g//3, 'This is a common divisor at best. A longer piece also works.'), (g//3, 'This divides both, but a longer piece also works.')],
            f'You need the HCF. {a} = {g} × {a//g} and {b} = {g} × {b//g}, and {a//g} and {b//g} share no factor, so the answer is {g} cm.', max(k for k in range(1, a+1) if a % k == 0 == b % k))

@q('numbers', 'Smallest number leaving a remainder', 'I', [((6, 8, 12), 5), ((9, 12, 15), 4), ((8, 10, 15), 7)])
def _(d, r):
    l = lcm(*d); s = ', '.join(map(str, d[:-1]))+f' and {d[-1]}'
    return (f'What is the smallest number greater than {r} that leaves remainder {r} when divided by {s}?', l+r,
            [(l, f'This divides exactly and leaves no remainder.'), (l-r, f'This leaves a remainder, but not {r}.'), (d[0]*d[1]*d[2]+r, 'This leaves the right remainder but is not the smallest number.'), (2*l+r, 'This works but is not the smallest number.')],
            f'The LCM of {s} is {l}. Add the remainder: {l} + {r} = {l+r}.', next(k for k in range(r+1, 9999) if all(k % x == r for x in d)))

@q('numbers', 'Remainder of a large power', 'C', [(2, 50, 7), (3, 40, 5), (5, 33, 13)])
def _(a, n, m):
    r = pow(a, n, m); k = next(i for i in range(1, m) if pow(a, i, m) == 1)
    return (f'What is the remainder when {a}^{n} is divided by {m}?', r, [((r*a) % m, 'This is the remainder for the next power.'), (1, f'This would be right only if {n} were a multiple of {k}.'), (0, f'{m} does not divide any power of {a}.'), ((r+1) % m, 'Recheck the position in the repeating cycle.'), ((r+2) % m, 'Recheck the position in the repeating cycle.')],
            f'{a}^{k} leaves remainder 1 when divided by {m}. {n} = {k} × {n//k} + {n % k}, so the remainder matches {a}^{n % k}, which gives {r}.', a**n % m)

@q('numbers', 'Counting factors', 'I', [(360,), (540,), (720,)])
def _(n):
    f = {}; x = n; p = 2
    while x > 1:
        while x % p == 0: f[p] = f.get(p, 0)+1; x //= p
        p += 1
    c = 1; s = 1
    for e in f.values(): c *= e+1; s *= e
    text = ' × '.join(f'{p}^{e}' if e > 1 else str(p) for p, e in f.items())
    return (f'How many positive factors does {n} have?', c, [(s, 'Add 1 to each power before multiplying, because a factor may leave out that prime.'), (sum(f.values()), 'This counts prime factors with repeats, not all factors.'), (c-2, 'Factors include 1 and the number itself.'), (c+2, 'Recheck the prime factorisation.')],
            f'{n} = {text}. Add 1 to each power and multiply: {" × ".join(str(e+1) for e in f.values())} = {c}.', sum(n % k == 0 for k in range(1, n+1)))

@q('numbers', 'Trailing zeros', 'I', [(50,), (75,), (120,)])
def _(n):
    z = n//5+n//25+n//125
    return (f'How many zeros are at the end of {n}! ({n} factorial)?', z, [(n//5, 'Multiples of 25 supply an extra 5, so they must be counted again.'), (n//10, 'Zeros come from pairs of 2 and 5, not only from multiples of 10.'), (z+1, 'Count the factors of 5 again: this is one too many.'), (n//2, 'There are plenty of 2s. The number of 5s is the limit.')],
            f'Each zero needs a 5. Count them: {n} ÷ 5 = {n//5}, and {n} ÷ 25 gives {n//25} more. Total {z}.', (lambda s: len(s)-len(s.rstrip('0')))(str(factorial(n))))

@q('numbers', 'Two-digit number and its reverse', 'I', [(9, 27), (11, 45), (12, 36)])
def _(s, d):
    n = next(10*a+b for a in range(1, 10) for b in range(10) if a+b == s and 10*a+b-10*b-a == d)
    r = int(str(n)[::-1])
    return (f'The digits of a two-digit number add up to {s}. Reversing the digits makes the number {d} smaller. What is the number?', n,
            [(r, 'This is the reversed number. The original is the larger one.'), (n-9, 'The digits add up correctly, but the difference does not match.'), (n+9 if n+9 < 100 else n-18, 'The digits add up correctly, but the difference does not match.')],
            f'The difference is always 9 × (tens digit − units digit). {d} ÷ 9 = {d//9}, and the digits add to {s}, so they are {n//10} and {n%10}.', next(k for k in range(10, 100) if sum(map(int, str(k))) == s and k-int(str(k)[::-1]) == d))

# ---------------------------------------------------------------- algebra
topic('algebra', 'Equations & progressions', 'Quantitative')

@q('algebra', 'Pair of linear equations', 'F', [(3, 2, 5, 4, 60, 40), (2, 5, 3, 4, 30, 45), (4, 3, 2, 5, 25, 35)], '₹{}')
def _(a, b, c, d, x, y):
    p, r = a*x+b*y, c*x+d*y
    return (f'{a} notebooks and {b} pens cost {rs(p)}. {c} notebooks and {d} pens cost {rs(r)}. What does one notebook cost?', x,
            [(y, 'This is the price of a pen.'), (x+y, 'This is the price of one notebook and one pen together.'), (x+5, 'Put this into both statements: they do not both hold.'), (x-5, 'Put this into both statements: they do not both hold.')],
            f'Write {a}n + {b}p = {p} and {c}n + {d}p = {r}. Eliminating p gives n = {x} (and p = {y}).', next(i for i in range(1, 200) for j in range(1, 200) if a*i+b*j == p and c*i+d*j == r))

@q('algebra', 'nth term of a progression', 'F', [(7, 4, 25), (12, 5, 30), (100, -3, 21)])
def _(a, d, n):
    t = a+(n-1)*d
    seq = ', '.join(str(a+i*d) for i in range(4))
    return (f'What is term {n} of the sequence {seq}, …?', t, [(a+n*d, f'Only {n-1} steps are needed to reach term {n}.'), (t-d, 'This is the term before it.'), (abs(n*d), 'This leaves out the first term.'), (t+2*abs(d), 'Recount the steps from the first term.')],
            f'The sequence changes by {num(d)} each time. Term {n} = {a} + {n-1} × ({num(d)}) = {t}.', list(range(a, a+d*(n+1), d))[n-1])

@q('algebra', 'Sum of a progression', 'I', [(5, 3, 20), (10, 4, 15), (2, 7, 12)])
def _(a, d, n):
    l = a+(n-1)*d; s = F(n*(a+l), 2)
    return (f'Find the sum of the first {n} terms of {a}, {a+d}, {a+2*d}, …', s, [(n*(a+l), 'Pairing the terms gives half this total.'), (s+l+d, 'This includes one extra term.'), (s-l, 'This leaves out the last term.'), (n*a, 'This treats every term as equal to the first.')],
            f'Term {n} is {l}. The sum is {n} × ({a} + {l}) ÷ 2 = {num(s)}.', sum(a+i*d for i in range(n)))

@q('algebra', 'Quadratic roots', 'I', [(9, 14), (11, 24), (13, 36)])
def _(s, p):
    x, y = next((i, s-i) for i in range(1, s) if i*(s-i) == p)
    return (f'The roots of x² − {s}x + {p} = 0 are a and b. What is a² + b²?', x*x+y*y, [(s*s, 'This is (a + b)², which also contains 2ab.'), (s*s-p, 'Subtract the product twice, not once.'), (s*s+2*p, 'The product term must be subtracted, not added.')],
            f'a + b = {s} and ab = {p}. So a² + b² = {s}² − 2 × {p} = {x*x+y*y}.', sum(k*k for k in range(1, 100) if k*k-s*k+p == 0))

@q('algebra', 'Using an identity', 'I', [(3, 'x² + 1/x²', 2), (5, 'x² + 1/x²', 2), (4, 'x³ + 1/x³', 3)])
def _(k, name, n):
    v = k*k-2 if n == 2 else k**3-3*k
    w = [(k*k, 'Squaring gives an extra 2 from the middle term.'), (k*k+2, 'The middle term must be subtracted.'), (2*k, 'Doubling is not the same as squaring.')] if n == 2 else [(k**3, 'Cubing gives extra middle terms of 3 × (x + 1/x).'), (k**3+3*k, 'The middle terms must be subtracted.'), (k**3-3, 'The amount to subtract is 3 × (x + 1/x), not 3.')]
    x = (k+(k*k-4)**.5)/2
    return (f'If x + 1/x = {k}, what is {name}?', v, w, f'{"Square" if n==2 else "Cube"} both sides: {k}^{n} = {name} + {"2" if n==2 else f"3 × {k}"}. So the value is {v}.', round(x**n+1/x**n))

@q('algebra', 'Heads and legs', 'F', [(40, 116, 'cows', 'hens'), (30, 88, 'goats', 'ducks'), (50, 144, 'horses', 'parrots')])
def _(h, l, a, b):
    x = F(l-2*h, 2)
    return (f'A farm has only {a} and {b}. There are {h} heads and {l} legs. How many {a} are there?', x, [(h-x, f'This is the number of {b}.'), (l-2*h, f'Each of the {a} adds 2 extra legs, so divide by 2.'), (F(l, 4), f'This assumes every animal has four legs.')],
            f'If all were {b}, there would be {2*h} legs. The extra {l-2*h} legs come from {a}, with 2 more each: {num(x)}.', next(k for k in range(h+1) if 4*k+2*(h-k) == l))

@q('algebra', 'Compound growth', 'C', [(8000, 25, 3), (64000, 50, 2), (10000, 20, 3)])
def _(p, r, n):
    v = p*F(100+r, 100)**n
    return (f'A site has {num(p)} users and grows {r}% every month. How many users will it have after {n} months?', v, [(p*(1+F(r*n, 100)), 'This adds the same number each month. Growth should apply to the new total.'), (p*F(100+r, 100)**(n-1), f'This is the total after {n-1} month{"s" if n>2 else ""}.'), (p*F(100+r, 100)**(n+1), 'This grows for one month too many.')],
            f'Multiply by {num(F(100+r,100))} each month: '+' → '.join(num(p*F(100+r, 100)**i) for i in range(n+1))+'.', (lambda: [t := F(p)]+[t := t+t*r/100 for _ in range(n)])()[-1])

# ---------------------------------------------------------------- geometry
topic('geometry', 'Geometry & mensuration', 'Quantitative')

@q('geometry', 'Path around a field', 'I', [(40, 30, 2), (50, 20, 3), (60, 45, 2.5)], '{} m²')
def _(l, b, w):
    w = F(w); x = (l+2*w)*(b+2*w)-l*b
    return (f'A park is {l} m by {b} m. A path {num(w)} m wide runs all around the outside. What is the area of the path?', x, [((l+w)*(b+w)-l*b, 'The path adds its width on both sides, so add twice the width.'), (2*(l+b)*w, 'This leaves out the four corner squares.'), ((l+2*w)*(b+2*w), 'This is the total area including the park.')],
            f'The outer size is {num(l+2*w)} m by {num(b+2*w)} m. Subtract the park: {num((l+2*w)*(b+2*w))} − {num(l*b)} = {num(x)} m².', 2*(l*w)+2*(b*w)+4*w*w)

@q('geometry', 'Effect of changing dimensions', 'I', [(20, 10), (30, 20), (50, 20)], '{}%')
def _(a, b):
    v = a-b-F(a*b, 100)
    return (f'The length of a rectangle rises by {a}% and its width falls by {b}%. By what percentage does the area increase?', v, [(a-b, 'The changes multiply, so the rates cannot simply be subtracted.'), (a+b, 'The width falls, so its change cannot be added.'), (F(a*b, 100), 'This is only the correction term.'), (a-b+F(a*b, 100), 'The correction term must be subtracted.')],
            f'New area = {num(F(100+a,100))} × {num(F(100-b,100))} = {num(F((100+a)*(100-b),10000))} of the old area, an increase of {num(v)}%.', F((100+a)*(100-b), 100)-100)

@q('geometry', 'Wheel turns', 'F', [(35, 660), (28, 880), (21, 1320)], '{} turns')
def _(r, d):
    t = F(d*100*7, 2*22*r)
    return (f'A wheel has a radius of {r} cm. How many full turns does it make to travel {d} m? Use π = 22/7.', t, [(2*t, 'This uses πr. One turn covers the full circumference, 2πr.'), (t/2, 'This uses twice the circumference for each turn.'), (F(d, r)*10, 'This ignores that a turn covers the circumference, not the radius.')],
            f'One turn covers 2 × 22/7 × {r} = {num(F(44*r,7))} cm. {d} m is {num(d*100)} cm, so the wheel makes {num(t)} turns.', F(d*100)/(2*F(22, 7)*r))

@q('geometry', 'Melting and recasting', 'I', [(12, 3, 'cubes'), (18, 6, 'cubes'), (20, 4, 'cubes')], '{} cubes')
def _(a, b, _k):
    n = (a//b)**3
    return (f'A solid metal cube of side {a} cm is melted and recast into cubes of side {b} cm. How many small cubes are made?', n, [((a//b)**2, 'This compares face areas. Volume uses the cube of the side.'), (a//b, 'This compares only the sides.'), (n*2, 'The total volume must stay the same.'), (6*(a//b)**2, 'This counts small squares on the surface.')],
            f'Volume stays the same: {num(a**3)} ÷ {b**3} = {n}.', F(a**3, b**3), f'side ratio cubed: ({a} ÷ {b})³.')

@q('geometry', 'Ladder and wall', 'F', [(13, 5), (25, 7), (17, 8)], '{} m')
def _(h, b):
    x = round((h*h-b*b)**.5)
    return (f'A {h} m ladder leans against a vertical wall. Its foot is {b} m from the wall. How high up the wall does it reach?', x, [(h-b, 'Lengths in a right triangle cannot simply be subtracted.'), (h+b, 'The height cannot be more than the ladder’s length.'), (x-1, 'Check with Pythagoras: the squares do not match.'), (x+1 if x+1 < h else x-2, 'Check with Pythagoras: the squares do not match.')],
            f'Height² = {h}² − {b}² = {h*h-b*b}, so the height is {x} m.', next(k for k in range(1, h) if k*k+b*b == h*h))

@q('geometry', 'Cylinder volume', 'I', [(7, 20), (14, 10), (21, 10)], '{} cm³')
def _(r, h):
    v = F(22, 7)*r*r*h
    return (f'What is the volume of a cylinder with radius {r} cm and height {h} cm? Use π = 22/7.', v, [(2*F(22, 7)*r*h, 'This is the curved surface area.'), (v/3, 'This is the volume of a cone of the same size.'), (4*v, 'This uses the diameter in place of the radius.')],
            f'Volume = πr²h = 22/7 × {r*r} × {h} = {num(v)} cm³.', sum(F(22*r*r, 7) for _ in range(h)))

@q('geometry', 'Tiling a floor', 'F', [(8, 6, 40), (9, 7.5, 50), (12, 10, 80)], '{} tiles')
def _(l, b, s):
    b = F(b); n = F(l*100, s)*(b*100/s)
    return (f'How many square tiles of side {s} cm are needed to cover a floor {l} m by {num(b)} m?', n, [(n/2, 'This covers only half the floor.'), (F(l*100, s)+b*100/s, 'This adds the tiles along two sides instead of multiplying.'), (l*b*100/s, 'Change both measurements to the same unit before dividing areas.'), (2*n, 'This covers the floor twice.')],
            f'{num(F(l*100,s))} tiles fit along the length and {num(b*100/s)} along the width: {num(F(l*100,s))} × {num(b*100/s)} = {num(n)}.', l*100*b*100/(s*s))

# ---------------------------------------------------------------- chance
topic('chance', 'Permutations & probability', 'Quantitative')

@q('chance', 'Arrangements of letters', 'I', [('BANANA',), ('LETTER',), ('SUCCESS',)])
def _(w):
    n = len(w); c = {x: w.count(x) for x in dict.fromkeys(w)}; v = factorial(n); d = 1
    for k in c.values(): d *= factorial(k)
    rep = {x: k for x, k in c.items() if k > 1}
    return (f'In how many different ways can the letters of {w} be arranged?', v//d, [(v, 'This treats repeated letters as different, so it counts the same arrangement many times.'), (v//max(factorial(k) for k in c.values()), 'Divide for every repeated letter, not just one of them.'), (2*v//d, 'One of the divisions for repeated letters is missing.'), (v//d//2, 'This divides once too often.')],
            f'{n} letters give {n}! = {num(v)}. Divide for the repeats: '+', '.join(f'{x} appears {k} times' for x, k in rep.items())+f'. The result is {num(v//d)}.', len(set(permutations(w))))

@q('chance', 'Choosing a committee', 'F', [(6, 4, 3, 2), (5, 5, 2, 2), (7, 3, 3, 1)])
def _(m, w, a, b):
    v = comb(m, a)*comb(w, b)
    return (f'From {m} engineers and {w} designers, how many teams of {a} engineers and {b} designer{"s" if b>1 else ""} can be chosen?', v, [(comb(m, a)+comb(w, b), 'Both choices are made together, so multiply instead of adding.'), (comb(m+w, a+b), 'This ignores the required number from each group.'), (v*factorial(a), 'The order inside a team does not matter.'), (comb(m, a), 'This leaves out the choice of designers.')],
            f'Choose engineers in {comb(m,a)} ways and designers in {comb(w,b)} ways. {comb(m,a)} × {comb(w,b)} = {num(v)}.', sum(1 for _ in combinations(range(m), a))*sum(1 for _ in combinations(range(w), b)))

@q('chance', 'Numbers with digit rules', 'I', [('12345', 3, 'even'), ('123456', 4, 'odd'), ('23567', 3, 'odd')])
def _(digits, n, kind):
    good = [p for p in permutations(digits, n) if (int(p[-1]) % 2 == 0) == (kind == 'even')]
    ends = sum((int(d) % 2 == 0) == (kind == 'even') for d in digits)
    v = ends
    for i in range(n-1): v *= len(digits)-1-i
    allv = len(list(permutations(digits, n)))
    return (f'How many {n}-digit {kind} numbers can be made from the digits {", ".join(digits)} without repeating a digit?', v, [(allv, f'This counts every number, not just {kind} ones.'), (allv-v, f'This counts the numbers that are not {kind}.'), (ends*len(digits)**(n-1), 'This lets digits repeat.'), (allv//2, 'The two kinds are not equally common here.'), (v//2, 'One of the choices has been left out.')],
            f'Fix the last digit first: {ends} choice{"s" if ends>1 else ""}. Fill the other places in '+' × '.join(str(len(digits)-1-i) for i in range(n-1))+f' ways. Total {v}.', len(good))

@q('chance', 'Two dice', 'F', [(7,), (9,), (10,)])
def _(s):
    c = sum(a+b == s for a, b in product(range(1, 7), repeat=2)); f = lambda k: str(F(k, 36))
    return (f'Two fair dice are thrown. What is the probability that the total is {s}?', f(c), [('1/11', 'There are 11 possible totals, but they are not equally likely.'), (f(c-1), 'One of the pairs has been missed.'), (f(c+1), 'One pair has been counted twice.')],
            f'{c} of the 36 equally likely pairs add to {s}, so the probability is {f(c)}.', str(F(sum(1 for i in range(36) if i//6+i % 6+2 == s), 36)))

@q('chance', 'Drawing without replacement', 'I', [(5, 3, 'red', 'blue'), (4, 6, 'green', 'white'), (6, 4, 'black', 'gold')])
def _(a, b, x, y):
    n = a+b; p = F(comb(a, 1)*comb(b, 1), comb(n, 2))
    return (f'A bag has {a} {x} and {b} {y} balls. Two are drawn at random without replacement. What is the probability of getting one of each colour?', str(p), [(str(p/2), f'This counts only {x} first then {y}. The other order also works.'), (str(F(2*a*b, n*n)), 'This puts the first ball back before the second draw.'), (str(1-p), 'This is the probability that both are the same colour.'), ('1/2', 'The two outcomes are not equally likely.')],
            f'There are {comb(n,2)} pairs. {a} × {b} = {a*b} of them have one of each colour: {p}.', str(F(sum((i < a) != (j < a) for i, j in combinations(range(n), 2)), comb(n, 2))))

@q('chance', 'At least one', 'I', [(3, 'heads', 2), (4, 'heads', 2), (2, 'a six', 6)])
def _(n, what, k):
    p = 1-F(k-1, k)**n; thing = f'{n} fair coins are tossed' if k == 2 else f'{n} fair dice are rolled'
    return (f'{thing[0].upper()+thing[1:]}. What is the probability of getting at least one {"head" if k==2 else "six"}?', str(p), [(str(1-p), 'This is the probability of getting none at all.'), (str(n*F(1, k)*F(k-1, k)**(n-1)), 'This is the probability of exactly one, not at least one.'), (str(F(1, k)), 'This is the chance for a single try.'), (str(F(1, k)**n), 'This is the probability that all of them succeed.')],
            f'Work out the chance of none: ({k-1}/{k})^{n} = {1-p}. Subtract from 1 to get {p}.', str(F(sum(0 in o for o in product(range(k), repeat=n)), k**n)))

@q('chance', 'Keeping people together', 'C', [(5, 2), (6, 2), (6, 3)])
def _(n, k):
    v = factorial(n-k+1)*factorial(k)
    return (f'{n} friends stand in a row for a photo. In how many ways can they stand if {k} particular friends must be next to each other?', v, [(factorial(n-k+1), f'The {k} friends can also change places among themselves.'), (factorial(n), 'This ignores the rule about standing together.'), (factorial(n)-v, 'This counts the arrangements where they are not all together.'), (factorial(n-1), 'Treat the group as one unit, then arrange the people inside it.')],
            f'Treat the {k} as one unit: {n-k+1} units in {factorial(n-k+1)} ways. The {k} can stand in {factorial(k)} ways inside. Total {v}.', sum(max(map(p.index, range(k)))-min(map(p.index, range(k))) == k-1 for p in permutations(range(n))))

# ---------------------------------------------------------------- tables: every set is one table with four questions
topic('tables', 'Tables & business data', 'Quantitative')

def table(group, title, cols, rows):
    text = title+'\n'+' | '.join(cols)+'\n'+'\n'.join(' | '.join([k]+[num(v) for v in vs]) for k, vs in rows.items())
    def ask(concept, level, question, answer, wrong, why, check, unit='{}'):
        add('tables', concept, level, text+'\n\n'+question, answer, wrong, why, check, unit=unit, group=group)
    return ask

S = {'North': [120, 150, 180, 150], 'South': [200, 180, 220, 260], 'East': [90, 135, 125, 150], 'West': [160, 140, 175, 185]}
ask = table('t1', 'Laptops sold by region', ['Region', 'Q1', 'Q2', 'Q3', 'Q4'], S)
tot = {k: sum(v) for k, v in S.items()}
ask('Reading totals', 'F', 'Which region sold the most laptops in the year?', 'South', [('West', 'West sold 660, which is less than 860.'), ('North', 'North sold 600, which is less than 860.'), ('East', 'East sold 500, the lowest total.')], 'Yearly totals are North 600, South 860, East 500 and West 660, so South is highest.', max(tot, key=tot.get))
ask('Percentage increase', 'I', 'By what percentage did North’s sales rise from Q1 to Q3?', 50, [(60, 'This is the increase in units, not the percentage.'), (F(100, 3), 'This divides by the Q3 figure. Use the starting value.'), (150, 'This is Q3 as a percentage of Q1, not the increase.')], 'The rise is 180 − 120 = 60 units. 60 ÷ 120 × 100 = 50%.', F(S['North'][2], S['North'][0])*100-100, '{}%')
ask('Share of a total', 'I', 'What percentage of all Q3 sales came from East? Round to the nearest whole number.', 18, [(25, 'This assumes all four regions sold the same amount.'), (24, 'This uses the wrong total. Add the whole Q3 column.'), (13, 'This is too low: 13% of 700 is only 91.')], 'Q3 sales total 180 + 220 + 125 + 175 = 700. 125 ÷ 700 × 100 is about 17.9%.', round(125/sum(v[2] for v in S.values())*100), '{}%')
ask('Average', 'F', 'What was West’s average quarterly sales?', 165, [(660, 'This is the yearly total, not the quarterly average.'), (175, 'This is the Q3 figure only.'), (150, 'This is North’s average, not West’s.')], 'West sold 160 + 140 + 175 + 185 = 660. Divide by 4 quarters: 165.', F(tot['West'], 4))

E = {'Rent': [18000, 18000], 'Food': [9000, 10800], 'Travel': [4000, 5000], 'Savings': [9000, 11200]}
ask = table('t2', 'Monthly budget of a family (₹)', ['Item', '2024', '2025'], E)
a, b = sum(v[0] for v in E.values()), sum(v[1] for v in E.values())
ask('Percentage share', 'F', 'What percentage of the 2024 budget went to rent?', 45, [(40, 'This uses the 2025 total, or divides by the wrong amount.'), (50, 'Rent is more than half only if savings are left out.'), (18, 'This reads ₹18,000 as a percentage.')], 'The 2024 total is ₹40,000. 18,000 ÷ 40,000 × 100 = 45%.', F(18000, a)*100, '{}%')
ask('Fastest growth', 'I', 'Which item grew by the largest percentage from 2024 to 2025?', 'Travel', [('Savings', 'Savings grew the most in rupees, but by about 24%, less than travel.'), ('Food', 'Food grew by 20%.'), ('Rent', 'Rent did not change.')], 'Travel rose 1,000 on 4,000, which is 25%. Savings rose about 24.4% and food 20%.', max(E, key=lambda k: F(E[k][1], E[k][0])))
ask('Change in total', 'I', 'By what percentage did the total budget rise?', 12.5, [(10, 'Recheck the 2025 total: it is ₹45,000.'), (11.11, 'This divides the rise by the 2025 total. Use 2024.'), (17.35, 'Averaging the item rates ignores the size of each item.')], 'The total rose from ₹40,000 to ₹45,000. 5,000 ÷ 40,000 × 100 = 12.5%.', F(b-a, a)*100, '{}%')
ask('Ratio from a table', 'F', 'In 2025, what was the ratio of food to rent?', '3 : 5', [('5 : 3', 'This is rent to food. The question asks for food to rent.'), ('1 : 2', 'This is the 2024 ratio.'), ('2 : 3', 'Food would need to be ₹12,000 for this ratio.')], '10,800 : 18,000. Divide both by 3,600 to get 3 : 5.', f'{10800//gcd(10800,18000)} : {18000//gcd(10800,18000)}')

P = {'Asha': [80, 70, 90], 'Dev': [60, 95, 75], 'Kiran': [85, 85, 60], 'Tara': [70, 75, 95]}
ask = table('t3', 'Test scores out of 100. Final score = 50% Aptitude + 30% Coding + 20% English', ['Name', 'Aptitude', 'Coding', 'English'], P)
fin = {k: F(50*v[0]+30*v[1]+20*v[2], 100) for k, v in P.items()}
ask('Weighted score', 'I', 'What is Asha’s final score?', 79, [(80, 'This is the simple average, which ignores the weights.'), (240, 'This adds the three marks without weights.'), (77, 'Two of the weights have been swapped.')], '0.5 × 80 + 0.3 × 70 + 0.2 × 90 = 40 + 21 + 18 = 79.', fin['Asha'])
ask('Ranking by weighted score', 'C', 'Who has the highest final score?', 'Kiran', [('Asha', 'Asha scores 79, just below 80.'), ('Tara', 'Tara has the best simple average, but a final score of 76.5.'), ('Dev', 'Dev’s coding mark is the highest, but coding counts for only 30%.')], 'Final scores: Asha 79, Dev 73.5, Kiran 80, Tara 76.5. Kiran is highest because aptitude has the largest weight.', max(fin, key=fin.get))
ask('Working backwards', 'C', 'Dev retakes only the aptitude test. What mark would raise Dev’s final score to 80?', 73, [(66.5, 'The gap of 6.5 must be divided by the 50% weight.'), (80, 'Coding and English also count towards the final score.'), (86.5, 'Add the needed gain to Dev’s old aptitude mark, not to the final score.')], 'Dev has 73.5 and needs 6.5 more. Aptitude counts for half, so the mark must rise by 13: 60 + 13 = 73.', next(m for m in range(101) if F(50*m+30*95+20*75, 100) == 80))
ask('Counting with a condition', 'F', 'How many students scored at least 75 in both coding and English?', 2, [(1, 'Both Dev and Tara meet the rule. “At least 75” includes 75.'), (3, 'Kiran scored 60 in English.'), (4, 'Asha’s coding and Kiran’s English are below 75.')], 'Dev has 95 and 75. Tara has 75 and 95. The others miss one of the marks.', sum(v[1] >= 75 and v[2] >= 75 for v in P.values()))

M = {'A': [500, 40, 25], 'B': [800, 30, 20], 'C': [400, 60, 45], 'D': [600, 50, 38]}
ask = table('t4', 'Products sold last month', ['Product', 'Units', 'Price (₹)', 'Cost (₹)'], M)
rev = {k: v[0]*v[1] for k, v in M.items()}; pr = {k: v[0]*(v[1]-v[2]) for k, v in M.items()}
ask('Revenue', 'F', 'Which product earned the highest revenue?', 'D', [('B', 'B sold the most units but earned ₹24,000.'), ('C', 'C has the highest price but earned ₹24,000.'), ('A', 'A earned ₹20,000, the lowest.')], 'Revenue is units × price: A ₹20,000, B ₹24,000, C ₹24,000, D ₹30,000.', max(rev, key=rev.get))
ask('Total profit', 'I', 'What was the total profit on product B?', 8000, [(24000, 'This is revenue. Subtract the cost.'), (16000, 'This is the total cost.'), (10, 'This is the profit on one unit.')], 'Each unit earns 30 − 20 = ₹10. 800 units earn ₹8,000.', pr['B'], '₹{}')
ask('Profit margin', 'C', 'Which product has the highest profit as a percentage of cost?', 'A', [('C', 'C earns ₹15 on ₹45, about 33%.'), ('B', 'B earns ₹10 on ₹20, which is 50%.'), ('D', 'D earns ₹12 on ₹38, about 32%.')], 'A earns ₹15 on a cost of ₹25, which is 60%. B is 50%, C about 33% and D about 32%.', max(M, key=lambda k: F(M[k][1]-M[k][2], M[k][2])))
ask('What-if change', 'I', 'If the cost of product D rises by ₹2 and nothing else changes, how much does its profit fall?', 1200, [(6000, 'This is the new total profit, not the fall.'), (7200, 'This is the old total profit.'), (2, 'This is the change on one unit.')], 'Every one of the 600 units earns ₹2 less: 600 × 2 = ₹1,200.', pr['D']-600*(50-40), '₹{}')
