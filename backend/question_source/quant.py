"""Quantitative aptitude and data interpretation."""
from fractions import Fraction as F
from itertools import combinations, permutations, product
from math import gcd, lcm, comb, factorial
from kit import topic, q, rs, num, add

# ---------------------------------------------------------------- profit
topic('profit', 'Profit, loss & discount', 'Quantitative')

@q('profit', 'Profit percentage', 'F', [(800, 1000, 'kettle'), (1250, 1500, 'jacket'), (640, 800, 'keyboard')], '{}%')
def _(c, s, item):
    return (f'A shop buys a {item} for {rs(c)} and sells it for {rs(s)}. What is the profit percentage?',
            F(s-c, c)*100, [(F(s-c, s)*100, 'This divides the profit by the selling price. Profit percentage uses cost price.'),
            (F(s, c)*100, 'This is selling price as a percentage of cost, not the profit alone.'), (100-F(s-c, c)*100, 'This subtracts the profit rate from 100, which has no meaning here.')],
            f'Profit is {rs(s-c)}. Divide by the cost price: {num(s-c)} ÷ {num(c)} × 100 = {num(F(s-c,c)*100)}%.', next(p for p in range(1, 200) if c*(100+p) == s*100))

@q('profit', 'Finding cost price from a loss', 'F', [(1140, 5), (1020, 15), (1840, 8)], '₹{}')
def _(s, l):
    c = F(s*100, 100-l)
    return (f'Selling a chair for {rs(s)} causes a loss of {l}%. What did the chair cost?', c,
            [(F(s*(100+l), 100), f'Adding {l}% of the selling price is wrong because the loss is {l}% of the cost.'),
             (F(s*(100-l), 100), 'This takes the loss off a second time.'), (s+l*10, 'The loss is a percentage of cost, not a fixed rupee amount.')],
            f'{rs(s)} is {100-l}% of the cost, so cost = {num(s)} × 100 ÷ {100-l} = {rs(c)}.', next(x for x in range(s, 3*s) if x*(100-l) == s*100))

@q('profit', 'Marked price and discount', 'I', [(1000, 40, 25), (600, 50, 20), (1500, 60, 25)], '{}%')
def _(c, m, d):
    p = F((100+m)*(100-d), 100)-100
    mp = F(c*(100+m), 100); sp = mp*(100-d)/100
    return (f'A trader pays {rs(c)} for an item, marks it {m}% above cost and then gives a {d}% discount. What is the profit percentage?',
            p, [(m-d, 'Subtracting percentages ignores that the discount is taken on the larger marked price.'),
            (m, 'This is the mark-up before the discount.'), (m+d, 'A discount lowers the price, so it cannot be added to the mark-up.')],
            f'Marked price is {rs(mp)}. After the discount it sells for {rs(sp)}, a profit of {rs(sp-c)} on {rs(c)}, which is {num(p)}%.',
            (sp-c)/c*100, f'net change = {m} − {d} − ({m} × {d} ÷ 100) = {num(p)}%.')

@q('profit', 'Successive discounts', 'I', [(20, 10), (30, 20), (40, 15)], '{}%')
def _(a, b):
    r = a+b-F(a*b, 100)
    return (f'A store offers {a}% off, then a further {b}% off the reduced price. What single discount gives the same price?',
            r, [(a+b, 'The second discount applies to the reduced price, so the rates cannot simply be added.'),
            (F(a+b, 2), 'Averaging understates the discount because both reductions are applied.'), (100-r, 'This is the percentage still paid, not the discount.')],
            f'Start at ₹100. After {a}% off it is ₹{100-a}. After {b}% off that, it is ₹{num(100-r)}. The total discount is {num(r)}%.',
            100-F(100-a, 100)*(100-b), f'{a} + {b} − ({a} × {b} ÷ 100) = {num(r)}%.')

@q('profit', 'Articles bought and sold', 'I', [(12, 10), (15, 12), (18, 15)], '{}%')
def _(a, b):
    p = F(a-b, b)*100
    return (f'The cost price of {a} pens equals the selling price of {b} pens. What is the profit percentage?',
            p, [(F(a-b, a)*100, f'The gain is {a-b} pens on the {b} sold, not on {a}.'), ((a-b)*10, 'The difference in count is not itself a percentage.'),
            (100-p, 'This subtracts the profit rate from 100, which does not answer the question.'), (F(a, b)*100, 'This is the selling price as a percentage of cost, not the profit.')],
            f'Let one pen cost ₹1. Then {b} pens sell for ₹{a} but cost ₹{b}. Profit is {a-b} on {b}, or {num(p)}%.', (F(a, b)-1)*100,
            '(bought − sold) ÷ sold × 100.')

@q('profit', 'False weight', 'C', [(900,), (800,), (750,)], '{}%')
def _(w):
    p = F(1000-w, w)*100
    return (f'A dealer claims to sell rice at cost price but gives {w} g for every kilogram. What is the gain percentage?',
            p, [(F(1000-w, 10), f'This compares the missing weight with 1,000 g. The dealer only paid for {w} g.'),
            (0, 'The price matches cost, but the customer receives less rice than they pay for.'), (2*p, 'The customer pays once per kilogram, so the gain is not doubled.')],
            f'The dealer pays for {w} g and is paid for 1,000 g. Gain = {1000-w} ÷ {w} × 100 = {num(p)}%.', (F(1000, w)-1)*100)

@q('profit', 'Two items sold at the same price', 'C', [(20,), (10,), (30,)], '{}%')
def _(r):
    s = 9900 if r == 10 else 9600 if r == 20 else 9100
    loss = F(r*r, 100)
    c1, c2 = F(s*100, 100+r), F(s*100, 100-r)
    return (f'Two phones are sold for {rs(s)} each. One makes a {r}% profit and the other a {r}% loss. What is the overall loss percentage?',
            loss, [(0, 'The two rates apply to different cost prices, so they do not cancel.'), (r, f'{r}% applies to each phone separately, not to the total.'),
            (loss*2, 'This doubles the combined effect. The formula already covers both phones.')],
            f'Costs are {rs(c1)} and {rs(c2)}, a total of {rs(c1+c2)}. Sales total {rs(2*s)}, so the loss is {rs(c1+c2-2*s)}, or {num(loss)}%.',
            (c1+c2-2*s)/(c1+c2)*100, f'with equal selling prices and equal rates there is always a loss of r² ÷ 100 = {num(loss)}%.')

# ---------------------------------------------------------------- interest
topic('interest', 'Simple & compound interest', 'Quantitative')

@q('interest', 'Simple interest', 'F', [(8000, 6, 3), (12500, 8, 2), (15000, 7, 4)], '₹{}')
def _(p, r, t):
    i = F(p*r*t, 100)
    return (f'What simple interest does {rs(p)} earn at {r}% a year for {t} years?', i,
            [(F(p*r, 100), 'This is the interest for one year only.'), (p+i, 'This is the total amount, including the principal.'),
            (F(p*r*(t+1), 100), 'This counts one year too many.')],
            f'Interest = principal × rate × time ÷ 100 = {num(p)} × {r} × {t} ÷ 100 = {rs(i)}.', sum(F(p*r, 100) for _ in range(t)))

@q('interest', 'Finding the rate', 'F', [(5000, 6200, 3), (8000, 9600, 4), (12000, 15600, 5)], '{}%')
def _(p, a, t):
    r = F((a-p)*100, p*t)
    return (f'{rs(p)} grows to {rs(a)} in {t} years at simple interest. What is the yearly rate?', r,
            [(r*t, 'This is the total percentage gained over the whole period.'), (r+1, 'Work out one year of interest at this rate: it is too large.'), (r+2, 'Check the interest: this rate would produce more than the amount stated.')],
            f'Interest is {rs(a-p)}. Rate = {num(a-p)} × 100 ÷ ({num(p)} × {t}) = {num(r)}%.', next(x for x in range(1, 50) if p+p*x*t//100 == a))

@q('interest', 'Time to double or triple', 'I', [(2, 8), (3, 10), (2, 12.5)], '{} years')
def _(k, r):
    r = F(r); t = (k-1)*100/r
    return (f'At {num(r)}% simple interest a year, how long does a sum take to become {k} times itself?', t,
            [(k*100/r, f'Becoming {k} times itself needs interest of {k-1} times the principal, not {k}.'), (t/2, 'This produces only half the interest needed.'),
            (t+5, 'This runs past the point where the target is reached.')],
            f'The interest must equal {(k-1)*100}% of the principal. At {num(r)}% a year that takes {(k-1)*100} ÷ {num(r)} = {num(t)} years.', next(F(y, 2) for y in range(1, 200) if 100+r*F(y, 2) == k*100))

@q('interest', 'Compound interest', 'I', [(10000, 10, 2), (8000, 5, 2), (20000, 20, 2)], '₹{}')
def _(p, r, t):
    a = p*F(100+r, 100)**t
    y = F(p*r, 100)
    return (f'What compound interest does {rs(p)} earn in {t} years at {r}% a year, compounded yearly?', a-p,
            [(y*t, 'This is simple interest. It leaves out interest earned on the first year’s interest.'), (a, 'This is the final amount. Subtract the principal to get the interest.'),
            (y*t+2*(a-p-y*t), 'The extra interest on interest is counted twice here.')],
            f'Year 1 interest is {rs(y)}. Year 2 interest is on {rs(p+y)}, which gives {rs((p+y)*r/100)}. Total {rs(a-p)}.', y+(p+y)*F(r, 100),
            f'two-year rate is {r} + {r} + {r}²/100 = {num(2*r+F(r*r,100))}%.')

@q('interest', 'Difference between CI and SI', 'I', [(5000, 8), (12000, 5), (4000, 15)], '₹{}')
def _(p, r):
    d = F(p*r*r, 10000)
    return (f'For {rs(p)} at {r}% a year for 2 years, how much more is compound interest (yearly) than simple interest?', d,
            [(F(p*r, 100), 'This is one full year of interest, not the difference.'), (2*d, 'Interest on interest is earned once in two years, not twice.'), (0, 'They match only after one year.')],
            f'The difference is one year’s interest on the first year’s interest: {rs(F(p*r,100))} × {r}% = {rs(d)}.',
            (p*F(100+r, 100)**2-p)-F(2*p*r, 100), f'difference for 2 years = P × (r ÷ 100)² = {rs(d)}.')

@q('interest', 'Half-yearly compounding', 'C', [(10000, 20), (40000, 10), (16000, 5)], '₹{}')
def _(p, r):
    h = F(r, 2); a = p*((100+h)/100)**2
    return (f'{rs(p)} is invested for one year at {r}% a year, compounded half-yearly. What is the interest?', a-p,
            [(F(p*r, 100), 'This is yearly compounding. Half-yearly compounding adds interest in the middle of the year.'),
            (p*(F(100+r, 100)**2)-p, f'Two half-years use {num(h)}% each, not {r}% each.'), (p*h/100, 'This covers only the first six months.')],
            f'Use {num(h)}% for each of two half-years. {rs(p)} becomes {rs(p*(100+h)/100)}, then {rs(a)}. The interest is {rs(a-p)}.',
            p*h/100+p*(100+h)/100*h/100)

@q('interest', 'Splitting a sum between two rates', 'C', [(10000, 8, 10, 920), (20000, 6, 9, 1500), (15000, 5, 8, 990)], '₹{}')
def _(p, a, b, i):
    x = F(p*b-i*100, b-a)
    return (f'{rs(p)} is split between two deposits at {a}% and {b}% simple interest. The total interest after one year is {rs(i)}. How much is in the {a}% deposit?', x,
            [(p-x, f'This is the amount at {b}%. The question asks for the {a}% deposit.'), (F(p, 2), f'An equal split would earn {rs(F(p*(a+b),200))}, not {rs(i)}.'),
            (x+1000, 'Substitute it back: the interest no longer matches.'), (x+2000, 'Too much at the lower rate would earn less interest than stated.'), (x-1000, 'Too little at the lower rate would earn more interest than stated.')],
            f'If all of it earned {b}%, interest would be {rs(F(p*b,100))}. That is {rs(F(p*b,100)-i)} too much. Each ₹100 moved to {a}% loses ₹{b-a}, so {rs(x)} is at {a}%.',
            next(y for y in range(0, p+1, 100) if F(y*a+(p-y)*b, 100) == i))

# ---------------------------------------------------------------- ratio
topic('ratio', 'Ratios, partnerships & ages', 'Quantitative')

@q('ratio', 'Combining ratios', 'F', [(2, 3, 4, 5), (3, 4, 6, 7), (5, 6, 4, 9)])
def _(a, b, c, d):
    l = lcm(b, c); x, y, z = a*l//b, l, d*l//c; g = gcd(x, gcd(y, z)); s = lambda *t: ' : '.join(map(str, t))
    return (f'A : B = {a} : {b} and B : C = {c} : {d}. What is A : B : C?', s(x//g, y//g, z//g),
            [(s(a, b, d), 'B has different values in the two ratios, so they cannot be joined directly.'), (s(a, b*c, d), 'Multiplying only B leaves A and C out of step.'),
            (s(z//g, y//g, x//g), 'This reverses the order to C : B : A.')],
            f'Make B equal in both. The LCM of {b} and {c} is {l}, so A : B = {x} : {y} and B : C = {y} : {z}.',
            next(s(i, j, k) for i, j, k in product(range(1, 80), repeat=3) if i*b == a*j and j*d == c*k and gcd(i, gcd(j, k)) == 1))

@q('ratio', 'Dividing an amount', 'F', [(7200, 2, 3, 4), (9600, 3, 4, 5), (8400, 1, 2, 4)], '₹{}')
def _(t, a, b, c):
    u = F(t, a+b+c)
    return (f'{rs(t)} is shared among Asha, Bilal and Chitra in the ratio {a} : {b} : {c}. How much more does Chitra get than Asha?', u*(c-a),
            [(u*c, 'This is Chitra’s whole share.'), (u*(c-b), 'This compares Chitra with Bilal.'), (u*(a+c), 'The question asks for the difference, not the sum.')],
            f'There are {a+b+c} parts of {rs(u)} each. Chitra has {c-a} more parts than Asha, so {rs(u*(c-a))} more.', F(t*c, a+b+c)-F(t*a, a+b+c))

@q('ratio', 'Partnership with different times', 'I', [(20000, 12, 30000, 6, 42000), (40000, 12, 60000, 4, 27000), (15000, 8, 10000, 12, 24000)], '₹{}')
def _(p, m, r, n, t):
    a, b = p*m, r*n
    s = F(t*a, a+b)
    pool = [(t-s, 'This is Ravi’s share.'), (F(t*p, p+r), 'This compares only the amounts invested. The time also matters.'), (F(t*m, m+n), 'This compares only the months. The amount invested also matters.'), (F(t, 2), 'An equal split ignores the different investments and times.'), (F(3*t, 4), 'The money × months totals are not in the ratio 3 : 1.')]
    return (f'Priya invests {rs(p)} for {m} months and Ravi invests {rs(r)} for {n} months. They earn a profit of {rs(t)}. What is Priya’s share?', s, pool,
            f'Compare money × months: {num(a)} and {num(b)}, a ratio of {a//gcd(a,b)} : {b//gcd(a,b)}. Priya gets {rs(s)}.', F(t, F(a+b, a)))

@q('ratio', 'Ages now and later', 'I', [(4, 1, 20, 2, 1), (5, 2, 10, 5, 3), (3, 1, 12, 2, 1)], '{} years')
def _(a, b, y, c, d):
    u = F(y*(c-d), a*d-b*c)
    old, young = a*u, b*u
    return (f'The ages of Meera and her son are in the ratio {a} : {b}. In {y} years the ratio will be {c} : {d}. How old is Meera now?' if a > 2*b else f'The ages of two cousins are in the ratio {a} : {b}. In {y} years the ratio will be {c} : {d}. How old is the elder cousin now?', old,
            [(young, 'This is the younger person’s age.'), (old+y, f'This is the age after {y} years.'), (old+2, 'Check it against both ratios: this age does not fit.')],
            f'Let the ages be {a}x and {b}x. Then ({a}x + {y}) ÷ ({b}x + {y}) = {c} ÷ {d}, which gives x = {num(u)}. The older age is {num(old)}.',
            next(F(a*k, 1) for k in range(1, 100) if (a*k+y)*d == (b*k+y)*c))

@q('ratio', 'Income and savings', 'C', [(5, 4, 3, 2, 8000), (7, 5, 5, 3, 6000), (4, 3, 3, 2, 5000)], '₹{}')
def _(a, b, c, d, s):
    x = F(s*(c-d), b*c-a*d) if b*c != a*d else 0
    inc = a*x
    return (f'The incomes of P and Q are in the ratio {a} : {b} and their spending is in the ratio {c} : {d}. Each saves {rs(s)}. What is P’s income?', inc,
            [(b*x, 'This is Q’s income.'), (inc-s, 'This is P’s spending. Income also includes the savings.'), (inc+s, 'Savings are already part of income, so they should not be added again.'), (b*x+s, 'This adds savings to Q’s income.'), (2*s, 'This is the total saved by both people.')],
            f'({a}x − {num(s)}) ÷ ({b}x − {num(s)}) = {c} ÷ {d}, which gives x = {num(x)}. P earns {a} × {num(x)} = {rs(inc)}.',
            next(a*k for k in range(500, 200000, 500) if b*k > s and (a*k-s)*d == (b*k-s)*c))

@q('ratio', 'Adding to change a ratio', 'I', [(60, 2, 1, 1, 1), (45, 4, 1, 3, 2), (56, 5, 3, 1, 1)], '{} litres')
def _(t, a, b, c, d):
    m, w = F(t*a, a+b), F(t*b, a+b)
    x = m*d/c-w
    return (f'{t} litres of a drink contains juice and water in the ratio {a} : {b}. How much water must be added to make the ratio {c} : {d}?', x,
            [(w, 'This is the water already present.'), (w+x, 'This is the final amount of water, not the amount added.'), (m, 'This is the amount of juice.'), (x/2, 'This adds only half the water that is needed.'), (F(t, 2), 'Adding half the total volume ignores how much juice is present.')],
            f'There are {num(m)} L of juice and {num(w)} L of water. Juice stays the same, so water must become {num(m*d/c)} L. Add {num(x)} L.',
            next(k for k in range(1, 300) if m*d == (w+k)*c))

@q('ratio', 'Coins in a ratio', 'C', [(3, 4, 5, 100), (2, 3, 4, 54), (4, 5, 6, 96)], '{} coins')
def _(a, b, c, t):
    v = F(a*2)+b+F(c, 2)
    u = F(t)/v
    return (f'A box has ₹2, ₹1 and 50-paise coins in the ratio {a} : {b} : {c}. Their total value is {rs(t)}. How many ₹1 coins are there?', b*u,
            [(a*u, 'This is the number of ₹2 coins.'), (c*u, 'This is the number of 50-paise coins.'), ((a+b+c)*u, 'This is the total number of coins.')],
            f'One set of {a}, {b} and {c} coins is worth ₹{a*2} + ₹{b} + ₹{num(F(c,2))} = ₹{num(v)}. {rs(t)} is {num(u)} sets, so there are {num(b*u)} ₹1 coins.',
            next(b*k for k in range(1, 200) if 2*a*k+b*k+F(c*k, 2) == t))

# ---------------------------------------------------------------- averages
topic('averages', 'Averages & mixtures', 'Quantitative')

@q('averages', 'Replacing a member', 'I', [(8, 2, 55), (10, 3, 48), (12, 1.5, 60)], '{} kg')
def _(n, r, w):
    r = F(r); x = w+n*r
    return (f'The average weight of {n} players rises by {num(r)} kg when a new player replaces one who weighs {w} kg. How heavy is the new player?', x,
            [(w+r, 'The average rises for every player, so the total rises by much more than this.'), (n*r, 'This is the rise in total weight. Add it to the weight of the player who left.'), (w-n*r, 'The average went up, so the new player must be heavier.')],
            f'The total rises by {n} × {num(r)} = {num(n*r)} kg. The new player weighs {w} + {num(n*r)} = {num(x)} kg.', next(F(k, 2) for k in range(1, 400) if (F(k, 2)-w)/n == r))

@q('averages', 'Removing a value', 'F', [(5, 28, 4, 25), (6, 30, 5, 27), (8, 45, 7, 43)])
def _(n, a, m, b):
    x = n*a-m*b
    return (f'The average of {n} numbers is {a}. After one is removed, the average of the rest is {b}. Which number was removed?', x,
            [(a-b, 'This is only the change in the average.'), (F(a+b, 2), 'Averaging the averages does not give the missing number.'), (x-a, 'Take the difference between the two totals, not a total and an average.')],
            f'The totals are {n} × {a} = {n*a} and {m} × {b} = {m*b}. The difference is {x}.', next(k for k in range(1, 500) if F(n*a-k, n-1) == b),
            f'old average + {m} × {a-b} = {a} + {m*(a-b)} = {x}.')

@q('averages', 'Average speed for equal distances', 'I', [(40, 60), (30, 60), (60, 90)], '{} km/h')
def _(a, b):
    v = F(2*a*b, a+b)
    return (f'A bus goes from town X to town Y at {a} km/h and returns by the same road at {b} km/h. What is its average speed for the round trip?', v,
            [(F(a+b, 2), 'The simple average is wrong because the bus spends longer at the lower speed.'), (b-a, 'This does not use the total distance and total time.'), (v+4, 'Check with a real distance: total distance ÷ total time gives a lower value.')],
            f'Take a one-way distance of {lcm(a,b)} km. The trip takes {lcm(a,b)//a} + {lcm(a,b)//b} = {lcm(a,b)//a+lcm(a,b)//b} hours for {2*lcm(a,b)} km, so the average is {num(v)} km/h.',
            F(2*360, 1)/(F(360, a)+F(360, b)), '2ab ÷ (a + b) works whenever the two distances are equal.')

@q('averages', 'Correcting a wrong entry', 'I', [(20, 36, 83, 38), (25, 40, 72, 47), (40, 50, 96, 56)])
def _(n, a, wrong, right):
    x = F(n*a-wrong+right, n)
    return (f'The average of {n} scores was worked out as {a}. Later, one score of {right} was found to have been entered as {wrong}. What is the correct average?', x,
            [(F(n*a+wrong-right, n), 'The wrong entry was too large, so the correct average must be lower.'), (a, 'Changing one score changes the total, so the average must change too.'), (a-F(wrong-right, n)*2, 'The error of one entry should be taken off once, not twice.')],
            f'The total was too high by {wrong-right}. The average was too high by {wrong-right} ÷ {n} = {num(F(wrong-right,n))}, so it is {num(x)}.', (F(n*a)-wrong+right)/n)

@q('averages', 'Alligation', 'I', [(60, 80, 72), (45, 70, 55), (90, 130, 105)])
def _(a, b, m):
    x, y = b-m, m-a; g = gcd(x, y); s = lambda i, j: f'{i} : {j}'
    e = s((x//g)+1, y//g)
    return (f'In what ratio should tea at ₹{a} per kg be mixed with tea at ₹{b} per kg to get a blend worth ₹{m} per kg?', s(x//g, y//g),
            [(s(y//g, x//g), 'This is the right pair in the wrong order. The blend is closer in price to the tea used more.'), (s(1, 1), f'Equal amounts would cost ₹{num(F(a+b,2))} per kg.'), (e, 'Work out the total cost: this ratio gives a different price.')],
            f'The gaps from the blend price are {m}−{a} = {y} and {b}−{m} = {x}. Quantities are in the opposite ratio, so the cheaper tea to the dearer is {x//g} : {y//g}.',
            next(s(i, j) for i in range(1, 30) for j in range(1, 30) if gcd(i, j) == 1 and i*a+j*b == m*(i+j)))

@q('averages', 'Repeated replacement', 'C', [(40, 4, 2), (50, 10, 2), (80, 20, 2)], '{} litres')
def _(v, r, n):
    x = v*F(v-r, v)**n
    return (f'A tank holds {v} litres of milk. {r} litres are drawn out and replaced with water. This is then done once more. How much milk is left?', x,
            [(v-r*n, f'The second time, the {r} litres drawn out are part water, so less milk leaves.'), (v-r, 'This is the milk left after the first replacement only.'), (v-x, 'This is the amount of water in the tank at the end.')],
            f'Each time, {num(F(v-r,v))} of the milk stays. {v} × {num(F(v-r,v))} × {num(F(v-r,v))} = {num(x)} litres.', (v-r)-F(r*(v-r), v))

@q('averages', 'Combined groups', 'F', [(30, 62, 20, 72), (40, 55, 10, 80), (25, 48, 75, 60)])
def _(n, a, m, b):
    x = F(n*a+m*b, n+m)
    return (f'A batch of {n} trainees averages {a} marks and another batch of {m} averages {b}. What is the average for everyone?', x,
            [(F(a+b, 2), 'The batches are different sizes, so their averages cannot be weighted equally.'), (F(n*b+m*a, n+m), 'The batch sizes have been matched to the wrong averages.'), (x+1, 'Recheck the total marks: they do not support this average.'), (x-1, 'Recheck the total marks: they do not support this average.')],
            f'Total marks are {n} × {a} + {m} × {b} = {num(n*a+m*b)}. Divide by {n+m} trainees to get {num(x)}.', F(sum([a]*n+[b]*m), n+m))
