"""Logical reasoning. Arrangement, ranking and syllogism answers are found by trying every case."""
from itertools import permutations, product
from string import ascii_uppercase as AZ
from kit import topic, q, add

A = 'Logical reasoning'

# ---------------------------------------------------------------- series
topic('series', 'Number & letter series', A)

def ns(level, concept, terms, answer, wrong, why, check):
    add('series', concept, level, 'Find the next term: '+', '.join(map(str, terms))+', ?', answer, wrong, why, check)

def nmiss(level, concept, terms, answer, wrong, why, check):
    add('series', concept, level, 'Which number replaces the question mark? '+', '.join(map(str, terms)), answer, wrong, why, check)

ns('F', 'Growing differences', [3, 5, 9, 15, 23], 33, [(31, 'The next difference is 10, not 8.'), (35, 'The next difference is 10, not 12.'), (34, 'Every term is odd, because each difference is even.')], 'Differences are 2, 4, 6, 8, so the next is 10: 23 + 10 = 33.', lambda: 5*5+5+3)
ns('F', 'Multiply then add', [2, 5, 11, 23, 47], 95, [(94, 'After doubling, 1 must be added.'), (71, 'The differences double. They do not stay at 24.'), (96, 'Only 1 is added after doubling.')], 'Each term is double the one before, plus 1: 47 × 2 + 1 = 95.', lambda: 3*2**5-1)
ns('F', 'Squares with a shift', [2, 5, 10, 17, 26], 37, [(35, 'The next difference is 11.'), (36, 'Each term is one more than a square.'), (39, 'The next difference is 11, not 13.')], 'Terms are 1² + 1, 2² + 1, 3² + 1 and so on. The next is 6² + 1 = 37.', lambda: 26+11)
ns('I', 'Alternating operations', [4, 8, 6, 12, 10, 20], 18, [(40, 'It is time to subtract 2, not to double.'), (22, 'The pattern subtracts 2 after each doubling.'), (16, 'Subtract 2, not 4.')], 'The pattern is × 2, − 2, × 2, − 2. After 20 comes 20 − 2 = 18.', lambda: ((((4*2-2)*2-2)*2)-2))
ns('I', 'Two interleaved series', [3, 20, 6, 17, 12, 14, 24], 11, [(48, 'That is the next term of the other series.'), (21, 'The even positions fall by 3 each time.'), (12, 'The step is 3, not 2.')], 'Odd positions double: 3, 6, 12, 24. Even positions fall by 3: 20, 17, 14, so 11 is next.', lambda: 20-3*3)
ns('I', 'Cubes', [0, 7, 26, 63, 124], 215, [(216, 'Each term is one less than a cube.'), (217, 'Subtract 1 from the cube, do not add it.'), (208, 'Use 6³ = 216 as the next cube.')], 'Terms are n³ − 1: 1 − 1, 8 − 1, 27 − 1, 64 − 1, 125 − 1. Next is 216 − 1 = 215.', lambda: 124+7*13)
ns('I', 'Primes', [4, 9, 25, 49, 121], 169, [(144, '12 is not prime.'), (196, '14 is not prime.'), (225, '15 is not prime.')], 'These are squares of primes: 2, 3, 5, 7, 11. The next prime is 13, and 13² = 169.', lambda: next(p for p in range(12, 99) if all(p % d for d in range(2, p)))**2)
ns('C', 'Multiply by growing numbers', [2, 3, 8, 27, 112], 565, [(560, 'After multiplying by 5, also add 5.'), (570, 'The amount added is 5, not 10.'), (453, 'The multiplier is now 5, not 4.')], 'The pattern is × 1 + 1, × 2 + 2, × 3 + 3, × 4 + 4. Next is 112 × 5 + 5 = 565.', lambda: (lambda f: f(f, 5))(lambda f, k: 2 if k == 0 else (f(f, k-1)+1)*k))
ns('C', 'Second differences', [1, 4, 11, 24, 45], 76, [(66, 'The differences are not constant.'), (72, 'The next difference is 31, not 27.'), (78, 'The next difference is 31, not 33.')], 'Differences are 3, 7, 13, 21. They grow by 4, 6, 8, so next by 10 to 31. 45 + 31 = 76.', lambda: 45+(6*6-6+1))
ns('F', 'Halving', [96, 48, 24, 12], 6, [(8, 'Each term is half of the one before.'), (0, 'Halving never reaches zero.'), (4, 'This divides by 3, not 2.')], 'Each term is half of the term before it: 12 ÷ 2 = 6.', lambda: 96//2**4)
nmiss('F', 'Missing middle term', [5, 11, 23, '?', 95], 47, [(35, 'The differences double: 6, 12, 24.'), (46, 'Each term is odd.'), (59, 'That leaves 36 to the final term, but the step should be 48.')], 'Double and add 1 each time: 23 × 2 + 1 = 47, and 47 × 2 + 1 = 95.', lambda: (95-1)//2)
nmiss('I', 'Missing middle term', [7, 10, 16, 28, '?', 100], 52, [(40, 'The differences double: 3, 6, 12, 24.'), (56, 'The next difference is 24, not 28.'), (64, 'The differences double, they do not triple.')], 'Differences are 3, 6, 12, 24, 48. So 28 + 24 = 52, and 52 + 48 = 100.', lambda: 100-48)
nmiss('I', 'Missing middle term', [6, 12, 20, 30, '?', 56], 42, [(40, 'The differences grow by 2 each time.'), (44, 'The next difference is 12, not 14.'), (43, 'All the terms are even.')], 'Terms are 2 × 3, 3 × 4, 4 × 5, 5 × 6. Next is 6 × 7 = 42.', lambda: 6*7)
nmiss('C', 'Fibonacci-type series', [2, 3, 5, 10, 18, '?', 61], 33, [(28, 'Add the last three terms, not two.'), (36, 'This doubles the last term.'), (31, 'Include all three previous terms.')], 'From the fourth term, each term is the sum of the three before it: 5 + 10 + 18 = 33. Check: 10 + 18 + 33 = 61.', lambda: 61-10-18)

def odd(level, terms, answer, why, reasons, check):
    add('series', 'Wrong term in a series', level, 'One term does not fit the pattern. Which one? '+', '.join(map(str, terms)), answer, reasons, why, check)
odd('I', [3, 6, 12, 24, 46, 96], 46, 'Each term doubles: 3, 6, 12, 24, 48, 96. So 46 should be 48.', [(24, '24 is double 12.'), (96, '96 is double 48, which is the correct term before it.'), (12, '12 is double 6.')], lambda: next(t for i, t in enumerate([3, 6, 12, 24, 46, 96]) if t != 3*2**i))
odd('I', [1, 4, 9, 16, 24, 36], 24, 'The terms are squares. 5² is 25, so 24 is wrong.', [(16, '16 is 4².'), (36, '36 is 6².'), (9, '9 is 3².')], lambda: next(t for i, t in enumerate([1, 4, 9, 16, 24, 36]) if t != (i+1)**2))
odd('C', [2, 9, 28, 65, 126, 216], 216, 'Terms are n³ + 1: 2, 9, 28, 65, 126, 217. The last one should be 217.', [(65, '65 is 4³ + 1.'), (126, '126 is 5³ + 1.'), (28, '28 is 3³ + 1.')], lambda: next(t for i, t in enumerate([2, 9, 28, 65, 126, 216]) if t != (i+1)**3+1))

def letters(level, concept, terms, answer, wrong, why, check):
    add('series', concept, level, 'Find the next term: '+', '.join(terms)+', ?', answer, wrong, why, check)
sh = lambda word, *steps: ''.join(AZ[(AZ.index(c)+s) % 26] for c, s in zip(word, steps))
letters('F', 'Letter steps', ['B', 'E', 'H', 'K'], 'N', [('M', 'Move three letters each time, not two.'), ('O', 'This moves four letters.'), ('L', 'This is only the next letter.')], 'Each letter is three places after the last: K → L, M, N.', lambda: sh('B', 12))
letters('F', 'Letters moving backwards', ['Z', 'X', 'U', 'Q'], 'L', [('M', 'The gap grows each time. It is now five.'), ('N', 'The gap is now five, not three.'), ('K', 'This moves back six places.')], 'The gaps back are 2, 3, 4, so the next is 5: Q → P, O, N, M, L.', lambda: AZ[AZ.index('Q')-5])
letters('I', 'Letter pairs', ['AZ', 'CX', 'EV', 'GT'], 'IR', [('HS', 'Each letter moves two places, not one.'), ('IS', 'The second letter moves back two places.'), ('JQ', 'Each letter moves two places, not three.')], 'First letters go forward by two: A, C, E, G, I. Second letters go back by two: Z, X, V, T, R.', lambda: sh('GT', 2, -2))
letters('I', 'Letter pairs', ['BD', 'EG', 'HJ', 'KM'], 'NP', [('NO', 'The two letters are always two places apart.'), ('MO', 'Move three places, not two.'), ('OQ', 'Move three places, not four.')], 'Both letters move three places forward: K → N and M → P.', lambda: sh('KM', 3, 3))
letters('C', 'Letters and numbers', ['C3', 'F6', 'I9', 'L12'], 'O15', [('N14', 'Letters move three places each time.'), ('O14', 'The number is the letter’s position in the alphabet.'), ('P16', 'This moves four places.')], 'Each number is the letter’s position in the alphabet, and both rise by 3: O is letter 15.', lambda: AZ[14]+'15')
letters('C', 'Three-letter groups', ['ACE', 'BDF', 'CEG', 'DFH'], 'EGI', [('EGH', 'The letters in a group are two places apart.'), ('EFG', 'The letters in a group are two places apart.'), ('FHJ', 'Each group starts one letter later, not two.')], 'Each letter moves one place forward: D → E, F → G, H → I.', lambda: sh('DFH', 1, 1, 1))

# ---------------------------------------------------------------- coding
topic('coding', 'Coding & decoding', A)

def cipher(word, f): return ''.join(AZ[f(AZ.index(c), i) % 26] for i, c in enumerate(word))
RULES = [
    ('F', 'Letter shift', 'TRAIN', 'BRIDGE', lambda c, i: c+2, 'Each letter moves two places forward', [lambda c, i: c+1, lambda c, i: c-2, lambda c, i: c+3]),
    ('F', 'Letter shift', 'PLANT', 'MARKET', lambda c, i: c-1, 'Each letter moves one place back', [lambda c, i: c+1, lambda c, i: c-2, lambda c, i: c-1-(i == 5)]),
    ('I', 'Growing shift', 'CLOUD', 'STORE', lambda c, i: c+i+1, 'The letters move 1, 2, 3, 4 and 5 places forward', [lambda c, i: c+1, lambda c, i: c+i, lambda c, i: c-i-1]),
    ('I', 'Alternating shift', 'PHONE', 'TABLE', lambda c, i: c+(1 if i % 2 == 0 else -1), 'Letters in odd positions move one forward and letters in even positions move one back', [lambda c, i: c+(-1 if i % 2 == 0 else 1), lambda c, i: c+1, lambda c, i: c-1]),
    ('I', 'Mirror alphabet', 'GIRL', 'SHOP', lambda c, i: 25-c, 'Each letter is swapped with its mirror in the alphabet: A with Z, B with Y and so on', [lambda c, i: 26-c, lambda c, i: 24-c, lambda c, i: c+13]),
    ('C', 'Mirror with a shift', 'LIME', 'ROAD', lambda c, i: 26-c, 'Each letter is swapped with its mirror in the alphabet and then moved one place forward', [lambda c, i: 25-c, lambda c, i: 24-c, lambda c, i: c+1])]
WHY = ['This applies a different shift from the example. Test the rule on every letter.', 'This does not match the example word when you check it.', 'The first letters may look right, but the rule fails later in the example.']
for level, concept, ex, word, f, text, bad in RULES:
    add('coding', concept, level, f'In a code, {ex} is written as {cipher(ex, f)}. How is {word} written in the same code?', cipher(word, f),
        [(cipher(word, g), w) for g, w in zip(bad, WHY)], f'{text}. So {word} becomes {cipher(word, f)}.', lambda f=f, word=word: ''.join(chr(65+f(ord(c)-65, i) % 26) for i, c in enumerate(word)))
for level, concept, ex, word, f, text, bad in [RULES[0][:2]+('RIVER', 'GARDEN', lambda c, i: c+3, 'Each letter moves three places forward', [lambda c, i: c-2, lambda c, i: c+3, lambda c, i: c-1]), RULES[2][:2]+('PAPER', 'LIGHT', lambda c, i: c-i-1, 'The letters move 1, 2, 3, 4 and 5 places back', [lambda c, i: c-2*i-2, lambda c, i: c-i-2, lambda c, i: c-i])]:
    code = cipher(word, f)
    wrong = [(cipher(code, g), w) for g, w in zip(bad, ['This decodes with the wrong shift. The shift in the example is different.', 'This applies the shift again instead of undoing it.', 'This does not match the example word when you check it.'])]
    add('coding', 'Decoding a word', 'I', f'In a code, {ex} is written as {cipher(ex, f)}. Which word is written as {code}?', word, wrong, f'{text}. Reverse this to decode {code} as {word}.',
        lambda f=f, code=code: ''.join(next(x for x in AZ if AZ[f(AZ.index(x), i) % 26] == c) for i, c in enumerate(code)))
pos = lambda w: sum(AZ.index(c)+1 for c in w)
add('coding', 'Letter values', 'F', 'If CAB = 6 and DEAF = 16, what is BADGE?', 19, [(15, 'Add the position of every letter, including G = 7.'), (18, 'Recheck the value of A, which is 1.'), (5, 'This only counts the letters.')], 'Add the alphabet positions: B 2 + A 1 + D 4 + G 7 + E 5 = 19.', lambda: pos('BADGE'))
add('coding', 'Letter values', 'I', 'If BAT = 46 and CUP = 80, what is DOG?', 52, [(26, 'This is the sum of positions. The examples double it.'), (78, 'The sum is doubled, not tripled.'), (29, 'The number of letters is not added.')], 'BAT: 2 + 1 + 20 = 23, doubled is 46. DOG: 4 + 15 + 7 = 26, doubled is 52.', lambda: 2*pos('DOG') if (2*pos('BAT'), 2*pos('CUP')) == (46, 80) else 0)
add('coding', 'Letter values', 'C', 'If FAN = 63 and KIT = 120, what is SUN?', 162, [(54, 'This is the sum of positions. The examples also multiply by the number of letters.'), (108, 'Multiply by 3, the number of letters, not 2.'), (57, 'The number of letters is multiplied, not added.')], 'FAN: (6 + 1 + 14) × 3 = 63. SUN: (19 + 21 + 14) × 3 = 162.', lambda: 3*pos('SUN') if (3*pos('FAN'), 3*pos('KIT')) == (63, 120) else 0)
add('coding', 'Word substitution', 'F', 'If “sky” is called “sea”, “sea” is called “road” and “road” is called “tree”, where do ships sail?', 'road', [('sea', 'In this code, “sea” means the sky.'), ('tree', 'In this code, “tree” means the road.'), ('sky', 'The word used for the real sea has changed.')], 'Ships sail on the sea, and the sea is called “road” in this code.', lambda: {'sky': 'sea', 'sea': 'road', 'road': 'tree'}['sea'])
add('coding', 'Word substitution', 'F', 'If “pen” is called “cup”, “cup” is called “book” and “book” is called “lamp”, what do people drink from?', 'book', [('cup', 'In this code, “cup” means a pen.'), ('lamp', 'In this code, “lamp” means a book.'), ('pen', 'People do not drink from what “pen” stands for.')], 'People drink from a cup, and a cup is called “book” in this code.', lambda: {'pen': 'cup', 'cup': 'book', 'book': 'lamp'}['cup'])

def sentences(lines, ask):
    """Find the code word shared by exactly the sentences that contain `ask`."""
    words = [(set(a.split()), set(b.split())) for a, b in lines]
    found = [c for c in set().union(*(b for _, b in words)) if all((ask in a) == (c in b) for a, b in words)]
    return found[0] if len(found) == 1 else str(found)
def fictitious(level, lines, ask, wrong, why):
    text = '\n'.join(f'“{a}” is coded as “{b}”' for a, b in lines)
    add('coding', 'Coded sentences', level, f'In a code language:\n{text}\nWhat is the code for “{ask}”?', sentences(lines, ask), wrong, why, lambda: sentences(lines, ask))
fictitious('I', [('good morning team', 'pa ko ri'), ('team is ready', 'ri su ne'), ('good is best', 'ko su la')], 'team', [('ko', '“ko” appears wherever “good” appears.'), ('su', '“su” appears wherever “is” appears.'), ('pa', '“pa” appears only in the first sentence, so it means “morning”.')], '“team” is in sentences 1 and 2. The only code word in both is “ri”.')
fictitious('I', [('rain brings hope', 'mi ta zo'), ('hope never ends', 'zo ku be'), ('rain never stops', 'ta ku vi')], 'rain', [('zo', '“zo” appears wherever “hope” appears.'), ('ku', '“ku” appears wherever “never” appears.'), ('mi', '“mi” appears only once, so it means “brings”.')], '“rain” is in sentences 1 and 3. The only code word in both is “ta”.')
fictitious('C', [('we write clean code', 'do ra mi fa'), ('clean desk helps', 'mi so la'), ('we write daily', 'fa ti do'), ('daily code helps', 'ti ra so')], 'code', [('mi', '“mi” is shared by sentences 1 and 2, so it means “clean”.'), ('so', '“so” is shared by sentences 2 and 4, so it means “helps”.'), ('ti', '“ti” is shared by sentences 3 and 4, so it means “daily”.')], '“code” is in sentences 1 and 4. The only code word in both is “ra”.')
fictitious('C', [('blue car moves fast', 'ne po ji lu'), ('red car stops', 'ji wa se'), ('blue bird moves', 'po xi ne'), ('red bird sings', 'xi wa ho')], 'car', [('wa', '“wa” is shared by sentences 2 and 4, so it means “red”.'), ('lu', '“lu” appears only once, so it means “fast”.'), ('xi', '“xi” is shared by sentences 3 and 4, so it means “bird”.')], '“car” is in sentences 1 and 2. The only code word in both is “ji”.')
add('coding', 'Rearranged letters', 'F', 'In a code, STONE is written as ENOTS. How is PLANE written?', 'ENALP', [('ENLAP', 'The third and fourth letters are in the wrong order.'), ('PENAL', 'The whole word is reversed, not only part of it.'), ('NEALP', 'The last letter must come first.')], 'The word is written backwards: PLANE becomes ENALP.', lambda: 'PLANE'[::-1])
add('coding', 'Rearranged letters', 'I', 'In a code, MASTER is written as SAMRET. How is POCKET written?', 'COPTEK', [('TEKCOP', 'This reverses the whole word. The code reverses each half.'), ('COPKET', 'Only the first half has been reversed.'), ('KETPOC', 'This swaps the halves without reversing them.')], 'Each half is reversed: MAS → SAM and TER → RET. So POC → COP and KET → TEK.', lambda: 'POCKET'[:3][::-1]+'POCKET'[3:][::-1])
add('coding', 'Rearranged letters', 'I', 'In a code, FLOWER is written as LFWORE. How is GARDEN written?', 'AGDRNE', [('NEDRAG', 'This reverses the whole word.'), ('AGRDNE', 'The middle pair has not been swapped.'), ('RAGNED', 'This reverses each half instead of swapping pairs.')], 'Letters are swapped in pairs: GA → AG, RD → DR, EN → NE.', lambda: ''.join('GARDEN'[i+1]+'GARDEN'[i] for i in (0, 2, 4)))

# ---------------------------------------------------------------- directions
topic('directions', 'Directions & distance', A)
D = {'north': (0, 1), 'south': (0, -1), 'east': (1, 0), 'west': (-1, 0)}
ORDER = ['north', 'east', 'south', 'west']

def walk(moves):
    x = y = 0
    for d, n in moves: x += D[d][0]*n; y += D[d][1]*n
    return x, y
def heading(x, y):
    return ('north' if y > 0 else 'south' if y < 0 else '')+('-' if x and y else '')+('east' if x > 0 else 'west' if x < 0 else '')
def path(moves):
    parts = [f'{n} km {d}' for d, n in moves]
    return ', then '.join(parts)
for level, who, moves in [('F', 'Rahul', [('north', 3), ('east', 4)]), ('F', 'Sana', [('south', 6), ('west', 8)]), ('I', 'Joel', [('north', 10), ('east', 6), ('south', 2)]),
                          ('I', 'Pooja', [('east', 9), ('north', 5), ('west', 4), ('north', 7)]), ('I', 'Vikram', [('west', 7), ('south', 15), ('east', 15)]), ('C', 'Leela', [('north', 12), ('east', 5), ('south', 4), ('east', 10)])]:
    x, y = walk(moves); d = (x*x+y*y)**.5; d = round(d)
    add('directions', 'Shortest distance', level, f'{who} walks {path(moves)}. How far is {who} from the starting point in a straight line?', d,
        [(sum(n for _, n in moves), 'This is the distance walked, not the straight-line distance.'), (abs(x)+abs(y), 'This adds the two sides. Use Pythagoras for the straight line.'), (max(abs(x), abs(y)), 'This is only the longer side of the triangle.'), (abs(x), 'This is only one side of the triangle.'), (abs(y), 'This is only one side of the triangle.'), (d+2, 'Check with Pythagoras: the squares do not match.')],
        f'Overall, {who} has moved {abs(x)} km {"east" if x>0 else "west"} and {abs(y)} km {"north" if y>0 else "south"}. The distance is √({x*x} + {y*y}) = {d} km.', lambda x=x, y=y: next(k for k in range(1, 99) if k*k == x*x+y*y), unit='{} km')
for level, who, moves in [('F', 'Farhan', [('north', 5), ('east', 5)]), ('I', 'Gita', [('east', 6), ('south', 9), ('west', 10)]), ('I', 'Harish', [('south', 4), ('west', 7), ('north', 10)]), ('I', 'Isha', [('west', 3), ('north', 8), ('east', 9), ('south', 2)])]:
    x, y = walk(moves); h = heading(x, y)
    others = [o for o in ('north-east', 'north-west', 'south-east', 'south-west') if o != h]
    add('directions', 'Final direction', level, f'{who} walks {path(moves)}. In which direction is {who} from the starting point?', h,
        [(o, 'This is the way back to the start, not the position from it.' if o == heading(-x, -y) else 'One of the two directions has been read the wrong way.') for o in others],
        f'East and west moves leave {who} {abs(x)} km {"east" if x>0 else "west"}. North and south moves leave {who} {abs(y)} km {"north" if y>0 else "south"}. That is {h}.', lambda moves=moves: heading(sum(D[d][0]*n for d, n in moves), sum(D[d][1]*n for d, n in moves)))
def turn(start, turns):
    i = ORDER.index(start)
    for t in turns: i = (i+(1 if t == 'right' else -1 if t == 'left' else 2)) % 4
    return ORDER[i]
for level, start, turns in [('F', 'north', ['right', 'right', 'left']), ('F', 'west', ['left', 'left', 'left']), ('I', 'south', ['right', 'left', 'left', 'left']), ('I', 'east', ['left', 'right', 'right', 'right', 'left'])]:
    e = turn(start, turns)
    add('directions', 'Following turns', level, f'You face {start} and turn {", then ".join(turns)}, each time by 90°. Which way do you face now?', e,
        [(o, 'Right turns go north → east → south → west. Recheck each turn in order.') for o in ORDER if o != e], 'Follow the turns: '+' → '.join(turn(start, turns[:i]) for i in range(len(turns)+1))+'.',
        lambda start=start, turns=turns: ORDER[(ORDER.index(start)+turns.count('right')-turns.count('left')) % 4])
for level, start, a, b, c in [('I', 'north', 5, 8, 5), ('I', 'east', 6, 4, 9), ('C', 'south', 10, 8, 4)]:
    d1, d2, d3 = start, turn(start, ['left']), turn(start, ['left', 'left'])
    x, y = walk([(d1, a), (d2, b), (d3, c)]); dist = round((x*x+y*y)**.5)
    if dist*dist != x*x+y*y: raise ValueError('choose a right triangle')
    add('directions', 'Turns with distance', level, f'Maya faces {start} and walks {a} km. She turns left and walks {b} km, then turns left again and walks {c} km. How far is she from the start?', dist,
        [(a+b+c, 'This is the total distance walked.'), (a+b-c, 'Combine only the moves along the same line, then use Pythagoras.'), (b+c, 'The first and last legs are in opposite directions.'), (a+c, 'The first and last legs are in opposite directions, so they partly cancel.'), (dist+1, 'Recheck the net movement on each line.')],
        f'The first and last legs are opposite, leaving {abs(a-c)} km. The middle leg is {b} km across. The distance is {dist} km.', lambda x=x, y=y: next(k for k in range(1, 99) if k*k == x*x+y*y), unit='{} km')
add('directions', 'Shadows', 'I', 'Early one morning, Neha stands facing a tower. The tower’s shadow falls exactly to her right. Which way is she facing?', 'south', [('north', 'Facing north, a morning shadow would fall to her left.'), ('east', 'Facing east, the shadow would fall behind the tower, towards her.'), ('west', 'Facing west, the shadow would point away from her.')], 'The morning sun is in the east, so shadows fall to the west. If west is on her right, she faces south.', lambda: next(d for d in ORDER if turn(d, ['right']) == 'west'))
add('directions', 'Shadows', 'I', 'One evening, Arjun and Bela stand facing each other. Bela’s shadow falls to her left. Which way is Arjun facing?', 'north', [('south', 'This is the way Bela faces.'), ('east', 'Evening shadows point east, but nobody is facing that way.'), ('west', 'The sun is in the west, but the shadow is on Bela’s left.')], 'The evening sun is in the west, so shadows fall to the east. East is on Bela’s left, so she faces south. Arjun faces her, so he faces north.', lambda: turn(next(d for d in ORDER if turn(d, ['left']) == 'east'), ['around']))
add('directions', 'Relative position', 'I', 'P is south of Q. R is east of Q. In which direction is R from P?', 'north-east', [('south-west', 'This is the direction of P from R.'), ('north-west', 'R is to the east, not the west.'), ('south-east', 'P is south of Q, so R is to the north of P.')], 'Put Q at the centre. P is below it and R is to its right. From P, R is up and to the right: north-east.', lambda: heading(1-0, 0-(-1)))
add('directions', 'Clock directions', 'C', 'A clock is laid flat so that at 3 o’clock the hour hand points north. Which way does the minute hand point at 6:30?', 'east', [('west', 'At 6:30 the minute hand is at 6. Three positions after 3 is a right turn.'), ('south', 'South is where the 9 lies.'), ('north', 'North is where the 3 lies.')], 'The 3 points north. Moving clockwise a quarter turn, the 6 points east. At 6:30 the minute hand is at 6.', lambda: turn('north', ['right']))

# ---------------------------------------------------------------- relations
topic('relations', 'Blood relations', A)
def rel(level, prompt, answer, wrong, why):
    add('relations', 'Family links', level, prompt, answer, wrong, why)
rel('F', 'Pointing to a photo, Ravi says, “She is the daughter of my grandfather’s only son.” How is the girl related to Ravi, if his grandfather is his father’s father?', 'Sister', [('Cousin', 'The grandfather has only one son, so there is no uncle on that side.'), ('Aunt', 'She is the son’s daughter, one generation below him.'), ('Mother', 'She is a child of Ravi’s father.')], 'The grandfather’s only son is Ravi’s father. His daughter is Ravi’s sister.')
rel('F', 'A is the brother of B. B is the daughter of C. How is A related to C?', 'Son', [('Brother', 'A is B’s brother, not C’s.'), ('Father', 'C is the parent here.'), ('Nephew', 'A and B have the same parents, so A is C’s child.')], 'A and B are brother and sister, so A is also C’s child. A is male, so A is C’s son.')
rel('F', 'Meena’s mother is the only daughter of Kamala. How is Kamala related to Meena?', 'Grandmother', [('Mother', 'Kamala is the mother of Meena’s mother.'), ('Aunt', 'An aunt would be a sister of a parent.'), ('Sister', 'Kamala is two generations above Meena.')], 'Meena’s mother is Kamala’s daughter, so Kamala is Meena’s mother’s mother.')
rel('F', 'X is the father of Y, but Y is not the son of X. How is Y related to X?', 'Daughter', [('Wife', 'X is Y’s father, so Y is X’s child.'), ('Mother', 'X is the older generation here.'), ('Son-in-law', 'X is Y’s own father.')], 'Y is X’s child and is not a son, so Y is a daughter.')
rel('I', 'Pointing to a man, Leena says, “His mother is the only daughter of my mother.” How is Leena related to the man?', 'Mother', [('Sister', 'The man’s mother is Leena herself.'), ('Aunt', 'Leena is the only daughter, so she has no sister.'), ('Grandmother', 'There is only one generation between them.')], 'The only daughter of Leena’s mother is Leena. So Leena is the man’s mother.')
rel('I', 'P is Q’s brother. R is Q’s mother. S is R’s father. How is P related to S?', 'Grandson', [('Son', 'R stands between them, so they are two generations apart.'), ('Nephew', 'S is a parent of P’s mother.'), ('Grandfather', 'This is how S is related to P.')], 'R is P’s mother and S is her father. So S is P’s grandfather and P is S’s grandson.')
rel('I', 'Introducing a woman, Kabir says, “She is the wife of my father’s only son.” Kabir has no sisters. How is the woman related to Kabir?', 'Wife', [('Sister-in-law', 'Kabir has no brothers, so there is no brother’s wife.'), ('Mother', 'She is married to the son, not the father.'), ('Sister', 'Kabir has no sisters.')], 'His father’s only son is Kabir himself. So she is Kabir’s wife.')
rel('I', 'D is the sister of E. E is married to F. F is the son of G. How is G related to E, if E is a woman?', 'Parent-in-law', [('Parent', 'G is the parent of E’s husband.'), ('Grandparent', 'G is one generation above E, not two.'), ('Sibling-in-law', 'G is F’s parent, not F’s brother or sister.')], 'F is E’s husband and G is F’s parent. So G is E’s mother-in-law or father-in-law.')
rel('I', 'Anu’s father’s sister has a son, Tarun. How is Tarun related to Anu?', 'Cousin', [('Brother', 'They have different parents.'), ('Nephew', 'Tarun is in the same generation as Anu.'), ('Uncle', 'Tarun’s mother is Anu’s aunt, so he is one generation lower than an uncle.')], 'Anu’s father’s sister is her aunt. An aunt’s son is a cousin.')
rel('I', 'A and B are married. C and D are brothers. C is the son of A. How is D related to B, if neither A nor B was married before?', 'Son', [('Brother', 'D is C’s brother, one generation below B.'), ('Nephew', 'C’s parents are also D’s parents.'), ('Son-in-law', 'D is a child of the couple, not married to one.')], 'C is the son of A, and A is married to B. D is C’s brother, so D is also their son.')
rel('C', 'Pointing to a boy, Sunil says, “His only brother is the father of my daughter’s father.” How is the boy related to Sunil?', 'Uncle', [('Father', 'The boy’s brother is Sunil’s father.'), ('Brother', 'He belongs to the generation of Sunil’s father.'), ('Grandfather', 'He is the brother of Sunil’s father, only one generation above.')], 'The father of Sunil’s daughter is Sunil. Sunil’s father is the boy’s brother. So the boy is Sunil’s uncle.')
rel('C', 'M is the son of N’s father’s sister. N is the daughter of P. P is the brother of Q. Q is the only sister of P. How is Q related to M?', 'Mother', [('Aunt', 'Q is N’s aunt, but M’s mother.'), ('Sister', 'Q is one generation above M.'), ('Grandmother', 'Q is one generation above M, not two.')], 'P is N’s father and Q is his only sister. M is the son of N’s father’s sister, which is Q. So Q is M’s mother.')
# Symbol questions use a small family model to confirm the answer.
SYM = 'P + Q means P is the father of Q. P − Q means P is the sister of Q. P × Q means P is the mother of Q. P ÷ Q means P is the brother of Q.\n'
def symbols(level, expr, ask, answer, wrong, why, check):
    add('relations', 'Coded relations', level, SYM+f'If {expr}, {ask}', answer, wrong, why, check)
def climb(chain):
    # Generation change and sex of the first person, relative to the last.
    up = sum(c in '+×' for c in chain); male = chain[0] in '+÷'
    side = any(c in '−÷' for c in chain)
    names = {(1, True, False): 'Father', (1, False, False): 'Mother', (2, True, False): 'Grandfather', (2, False, False): 'Grandmother', (0, True, True): 'Brother', (0, False, True): 'Sister'}
    if side and up == 1: return ('Uncle' if male else 'Aunt') if chain[0] in '−÷' else ('Father' if male else 'Mother')
    if side and up == 2: return 'Granduncle' if chain[0] == '÷' else 'Grandaunt' if chain[0] == '−' else 'Grandfather' if male else 'Grandmother'
    return names[(up, male, side)]
symbols('I', 'A + B − C', 'how is A related to C?', 'Father', [('Uncle', 'B is C’s sister, so they share a father.'), ('Brother', 'A is B’s father, one generation above.'), ('Grandfather', 'B and C are in the same generation.')], 'A is B’s father and B is C’s sister. So A is also C’s father.', lambda: climb('+−'))
symbols('I', 'A − B + C', 'how is A related to C?', 'Aunt', [('Mother', 'A is the sister of C’s father.'), ('Sister', 'A is one generation above C.'), ('Grandmother', 'A is only one generation above C.')], 'B is C’s father and A is B’s sister. So A is C’s aunt.', lambda: climb('−+'))
symbols('I', 'A × B + C', 'how is A related to C?', 'Grandmother', [('Mother', 'A is the mother of C’s father.'), ('Aunt', 'A is B’s mother, not B’s sister.'), ('Great-grandmother', 'There are two generations between them, not three.')], 'A is B’s mother and B is C’s father. So A is C’s grandmother.', lambda: climb('×+'))
symbols('C', 'A ÷ B × C − D', 'how is A related to D?', 'Uncle', [('Father', 'A is the brother of D’s mother.'), ('Brother', 'A is one generation above D.'), ('Grandfather', 'B is D’s mother and A is B’s brother.')], 'B is the mother of C, and C is D’s sister. So B is D’s mother. A is her brother, so he is D’s uncle.', lambda: climb('÷×−'))
symbols('C', 'A + B × C ÷ D', 'how is A related to D?', 'Grandfather', [('Father', 'B is D’s mother and A is her father.'), ('Uncle', 'A is B’s father, not her brother.'), ('Great-grandfather', 'C and D are in the same generation.')], 'B is C’s mother, and C is D’s brother, so B is D’s mother. A is her father, so he is D’s grandfather.', lambda: climb('+×÷'))
fam = 'Six people make up a family. Arun is married to Bina. Chirag is their only son. Divya is married to Chirag. Esha and Farid are the children of Chirag and Divya. Farid is a boy and Esha is a girl.\n\n'
def famq(level, question, answer, wrong, why):
    add('relations', 'Family tree', level, fam+question, answer, wrong, why, group='fam1')
famq('F', 'How is Bina related to Farid?', 'Grandmother', [('Mother', 'Farid’s mother is Divya.'), ('Aunt', 'Bina is the mother of Farid’s father.'), ('Mother-in-law', 'Bina is mother-in-law to Divya, not Farid.')], 'Bina is the mother of Chirag, who is Farid’s father.')
famq('I', 'How is Divya related to Arun?', 'Daughter-in-law', [('Daughter', 'Divya joined the family by marrying Arun’s son.'), ('Sister-in-law', 'Divya is one generation below Arun.'), ('Granddaughter', 'Esha is the granddaughter.')], 'Divya is married to Chirag, who is Arun’s son.')
famq('I', 'How many married couples and how many men are in the family?', '2 couples, 3 men', [('2 couples, 2 men', 'Arun, Chirag and Farid are all male.'), ('3 couples, 3 men', 'Esha and Farid are brother and sister, not a couple.'), ('1 couple, 3 men', 'Both Arun and Bina and Chirag and Divya are married.')], 'The couples are Arun and Bina, and Chirag and Divya. The males are Arun, Chirag and Farid.')
famq('F', 'How is Esha related to Chirag?', 'Daughter', [('Sister', 'Esha is Farid’s sister.'), ('Niece', 'Chirag is Esha’s own father.'), ('Granddaughter', 'Esha is the granddaughter of Arun and Bina.')], 'Esha is one of the children of Chirag and Divya, and is a girl.')

# ---------------------------------------------------------------- ranking
topic('ranking', 'Order & ranking', A)
@q('ranking', 'Total from both ends', 'F', [('Rohan', 17, 24), ('Sara', 9, 32), ('Imran', 21, 13)])
def _(n, a, b):
    return (f'{n} is {a}th from the front and {b}th from the back of a queue. How many people are in the queue?'.replace('21th', '21st').replace('32th', '32nd'), a+b-1,
            [(a+b, f'{n} has been counted twice.'), (a+b+1, f'{n} is in both counts, so subtract 1 rather than add it.'), (abs(a-b), 'The two positions must be combined, not subtracted.')],
            f'Adding {a} and {b} counts {n} twice, so the total is {a} + {b} − 1 = {a+b-1}.', next(t for t in range(1, 99) if t-a+1 == b and t >= a))
@q('ranking', 'Position from the other end', 'F', [('Tina', 45, 12), ('Umar', 38, 15), ('Vani', 60, 24)])
def _(n, t, a):
    x = t-a+1
    return (f'In a class of {t}, {n} ranks {a}th from the top. What is the rank from the bottom?', x, [(t-a, f'This counts only the people below {n}. Add 1 for {n}.'), (t-a+2, 'This adds 1 too many.'), (t-a-1, 'Add 1 after subtracting, do not subtract it.')],
            f'{t-a} students are below {n}, so {n} is {t} − {a} + 1 = {x} from the bottom.', list(range(t, 0, -1))[a-1])
@q('ranking', 'People between two positions', 'I', [(50, 14, 17), (40, 11, 13), (36, 8, 15)])
def _(t, a, b):
    x = t-a-b
    return (f'In a row of {t} people, Amit is {a}th from the left and Babu is {b}th from the right. How many people stand between them?', x, [(x+1, 'This counts one of the two people themselves.'), (x+2, 'This counts both Amit and Babu.'), (t-abs(a-b), 'One position is from the left and the other from the right.')],
            f'Take away the {a} people up to Amit and the {b} people from Babu onwards: {t} − {a} − {b} = {x}.', len(range(a+1, t-b+1)))
@q('ranking', 'Swapping places', 'C', [(9, 15, 21), (11, 8, 17), (7, 12, 19)])
def _(a, b, c):
    t = b+c-1
    return (f'In a row, Ali is {a}th from the left and Bose is {b}th from the right. They swap places, and Ali becomes {c}{"st" if c==21 else "th"} from the left. How many people are in the row?', t,
            [(a+b-1, 'These two positions belong to different people.'), (b+c, 'The person at Bose’s old place is counted twice.'), (a+c-1, 'Use Bose’s old place, which now has two known positions.'), (t+1, 'Subtract 1 after adding the two positions.')],
            f'Ali now stands in Bose’s old place. That place is {b}th from the right and {c}{"st" if c==21 else "th"} from the left, so the row has {b} + {c} − 1 = {t} people.', next(n for n in range(1, 99) if n-b+1 == c))
def order(level, people, facts, text, question, pick, wrong, why):
    sols = [p for p in permutations(people) if all(f({n: i for i, n in enumerate(p)}) for f in facts)]
    answers = {pick(p) for p in sols}
    if len(answers) != 1: raise ValueError(f'{question}: {answers}')
    add('ranking', 'Ordering from clues', level, text+' '+question, answers.pop(), wrong, why, lambda: {pick(p) for p in sols}.pop())
order('F', 'PQRST', [lambda i: i['P'] < i['Q'], lambda i: i['R'] < i['P'], lambda i: i['Q'] < i['S'], lambda i: i['S'] < i['T']], 'P is taller than Q but shorter than R. Q is taller than S. S is taller than T.', 'Who is the second tallest?', lambda p: p[1], [('R', 'R is the tallest.'), ('Q', 'Both R and P are taller than Q.'), ('S', 'S is fourth.')], 'From tallest to shortest: R, P, Q, S, T.')
order('I', ['Ana', 'Ben', 'Cal', 'Dia', 'Eli'], [lambda i: i['Ana'] < i['Ben'], lambda i: i['Cal'] < i['Ana'], lambda i: i['Dia'] > i['Ben'], lambda i: i['Eli'] == i['Cal']+1], 'Five friends finish a race. Ana beats Ben. Cal beats Ana. Dia finishes after Ben. Eli finishes just after Cal.', 'Who finishes third?', lambda p: p[2], [('Ben', 'Cal, Eli and Ana all finish before Ben.'), ('Eli', 'Eli is second, just after Cal.'), ('Dia', 'Dia finishes last.')], 'The order is Cal, Eli, Ana, Ben, Dia.')
order('I', ['Jay', 'Kim', 'Lal', 'Mia', 'Neo'], [lambda i: i['Jay'] == 2, lambda i: i['Kim'] < i['Lal'], lambda i: i['Mia'] == i['Neo']+1, lambda i: i['Lal'] < i['Jay']], 'Five people earn different salaries. Exactly two earn more than Jay. Kim earns more than Lal. Lal earns more than Jay. Mia earns just less than Neo.', 'Who earns the least?', lambda p: p[4], [('Neo', 'Mia earns less than Neo.'), ('Jay', 'Jay is in the middle.'), ('Lal', 'Lal earns more than Jay.')], 'From highest to lowest: Kim, Lal, Jay, Neo, Mia.')
order('C', 'ABCDEF', [lambda i: i['A'] == i['B']+2, lambda i: i['C'] == 5, lambda i: i['D'] < i['B'], lambda i: abs(i['E']-i['F']) == 1 or i['E'] < i['F'], lambda i: i['F'] == i['B']+1, lambda i: i['E'] < i['D']], 'Six files are stacked. C is at the bottom. A is two places below B, with F between them. D is above B. E is above D.', 'Which file is third from the top?', lambda p: p[2], [('F', 'F is just below B, so it is fourth.'), ('D', 'D is second, below E.'), ('A', 'A is fifth, just above C.')], 'From top to bottom: E, D, B, F, A, C.')
order('C', ['red', 'blue', 'green', 'white', 'black'], [lambda i: i['red'] == i['blue']-1, lambda i: i['green'] == 0, lambda i: i['black'] > i['blue'], lambda i: i['white'] == 4], 'Five boxes weigh different amounts. Green is the heaviest and white the lightest. Red is just heavier than blue. Black is lighter than blue.', 'Which box is fourth heaviest?', lambda p: p[3], [('blue', 'Blue is third.'), ('red', 'Red is second, just above blue.'), ('white', 'White is the lightest, so it is fifth.')], 'From heaviest to lightest: green, red, blue, black, white.')
DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
@q('ranking', 'Calendar counting', 'I', [('Tuesday', 100), ('Friday', 75), ('Sunday', 200)])
def _(d, n):
    i = DAYS.index(d); e = DAYS[(i+n) % 7]
    return (f'Today is {d}. What day will it be after {n} days?', e, [(DAYS[(i+n+1) % 7], 'This counts today as day 1. Tomorrow is one day after today.'), (DAYS[(i+n-1) % 7], 'This is one day short.'), (DAYS[(i-n) % 7], 'This counts backwards.'), (d, f'The day repeats only after a multiple of 7.'), (DAYS[(i+n+2) % 7], 'Recheck the remainder after dividing by 7.')],
            f'{n} = 7 × {n//7} + {n%7}. Whole weeks bring back {d}, so count {n%7} more day{"s" if n%7!=1 else ""}: {e}.', (DAYS*(n//7+2))[i:][n])

# ---------------------------------------------------------------- seating
topic('seating', 'Seating & arrangements', A)
def puzzle(group, intro, people, facts, circle=False):
    sols = []
    first = people[0]
    for p in permutations(people):
        if circle and p[0] != first: continue
        if all(f({n: i for i, n in enumerate(p)}) for f in facts): sols.append(p)
    if len(sols) != 1: raise ValueError(f'{group}: {len(sols)} arrangements fit {sols[:4]}')
    s = sols[0]
    def ask(concept, level, question, answer, wrong, why, check):
        add('seating', concept, level, intro+'\n\n'+question, answer, wrong, why, lambda: check(s), group=group)
    return ask
ask = puzzle('seat1', 'Six friends A, B, C, D, E and F sit in a row facing north. A sits at the left end. F sits at the right end. C sits immediately to the right of A. E sits immediately to the left of F. B sits to the left of D.', 'ABCDEF',
    [lambda i: i['A'] == 0, lambda i: i['F'] == 5, lambda i: i['C'] == 1, lambda i: i['E'] == 4, lambda i: i['B'] < i['D']])
W1 = 'The row from left to right is A, C, B, D, E, F. '
ask('Linear arrangement', 'F', 'Who sits third from the left?', 'B', [('C', 'C is second, right next to A.'), ('D', 'B is to the left of D, so D is fourth.'), ('E', 'E is fifth, next to F.')], W1+'B is third.', lambda s: s[2])
ask('Linear arrangement', 'F', 'Who sits between B and E?', 'D', [('C', 'C is on the other side of B.'), ('F', 'F is at the right end.'), ('A', 'A is at the left end.')], W1+'Only D is between B and E.', lambda s: s[3])
ask('Linear arrangement', 'I', 'How many people sit to the right of C?', '4', [('3', 'Count F at the end as well.'), ('5', 'Only A has five people to the right.'), ('2', 'B, D, E and F are all to the right of C.')], W1+'B, D, E and F are to the right of C.', lambda s: str(5-s.index('C')))
ask = puzzle('seat2', 'Six colleagues P, Q, R, S, T and U sit around a round table facing the centre. P sits opposite S. Q sits immediately to the right of P. T sits opposite Q. U is next to P.', 'PQRSTU',
    [lambda i: (i['S']-i['P']) % 6 == 3, lambda i: (i['Q']-i['P']) % 6 == 1, lambda i: (i['T']-i['Q']) % 6 == 3, lambda i: (i['U']-i['P']) % 6 in (1, 5)], circle=True)
W2 = 'Going round to the right from P, the order is P, Q, R, S, T, U. '
ask('Circular arrangement', 'I', 'Who sits opposite R?', 'U', [('T', 'T sits opposite Q.'), ('S', 'S sits opposite P.'), ('P', 'P sits opposite S.')], W2+'R and U are three places apart, so they sit opposite each other.', lambda s: s[(s.index('R')+3) % 6])
ask('Circular arrangement', 'I', 'Who sits between S and U?', 'T', [('R', 'R sits between Q and S.'), ('Q', 'Q sits between P and R.'), ('P', 'P sits between U and Q.')], W2+'T has S on one side and U on the other.', lambda s: next(x for i, x in enumerate(s) if {s[i-1], s[(i+1) % 6]} == {'S', 'U'}))
ask('Circular arrangement', 'I', 'Who are the neighbours of P?', 'Q and U', [('Q and T', 'T sits opposite Q, away from P.'), ('R and U', 'Q is between P and R.'), ('S and Q', 'S sits opposite P.')], W2+'P is between U and Q.', lambda s: ' and '.join(sorted([s[1], s[5]])))
ask = puzzle('seat3', 'Seven books are stacked. Maths is at the top. History is at the bottom. Physics is just below Maths. Biology is exactly in the middle. Chemistry is just above History. English is above Biology. The seventh book is Geography.', ['Maths', 'Physics', 'English', 'Biology', 'Geography', 'Chemistry', 'History'],
    [lambda i: i['Maths'] == 0, lambda i: i['History'] == 6, lambda i: i['Physics'] == 1, lambda i: i['Biology'] == 3, lambda i: i['Chemistry'] == 5, lambda i: i['English'] < i['Biology']])
W3 = 'From top to bottom: Maths, Physics, English, Biology, Geography, Chemistry, History. '
ask('Stacking', 'F', 'Which book is third from the top?', 'English', [('Physics', 'Physics is second.'), ('Biology', 'Biology is in the middle, so it is fourth.'), ('Geography', 'English is above Biology, so Geography is below it.')], W3+'English is third.', lambda s: s[2])
ask('Stacking', 'I', 'Which book is just below Biology?', 'Geography', [('English', 'English is above Biology.'), ('Chemistry', 'Chemistry is just above History.'), ('Physics', 'Physics is just below Maths.')], W3+'Geography is just below Biology.', lambda s: s[4])
ask('Stacking', 'I', 'How many books are between Physics and Chemistry?', '3', [('4', 'Do not count Physics or Chemistry themselves.'), ('2', 'English, Biology and Geography are all between them.'), ('5', 'Only the books strictly between them count.')], W3+'English, Biology and Geography lie between them.', lambda s: str(s.index('Chemistry')-s.index('Physics')-1))
ask = puzzle('seat4', 'Eight people A to H sit around a square table: one at each corner and one in the middle of each side, all facing the centre. Going round clockwise, the seats are 1 to 8. A sits in seat 1. E sits opposite A. C sits two seats clockwise from A. G sits opposite C. B sits between A and C. D is next to E but not next to G. H is next to A.', 'ABCDEFGH',
    [lambda i: i['A'] == 0, lambda i: i['E'] == 4, lambda i: i['C'] == 2, lambda i: i['G'] == 6, lambda i: i['B'] == 1, lambda i: abs(i['D']-i['E']) == 1 and abs(i['D']-i['G']) != 1, lambda i: i['H'] in (1, 7)])
W4 = 'Clockwise from seat 1 the order is A, B, C, D, E, F, G, H. '
ask('Square table', 'C', 'Who sits opposite B?', 'F', [('E', 'E sits opposite A.'), ('G', 'G sits opposite C.'), ('H', 'H sits opposite D.')], W4+'B is in seat 2 and F is in seat 6, directly opposite.', lambda s: s[5])
ask('Square table', 'C', 'Who sits between E and G?', 'F', [('D', 'D is next to E but not next to G.'), ('H', 'H is next to A.'), ('B', 'B is between A and C.')], W4+'F has E on one side and G on the other.', lambda s: s[5])
ask('Square table', 'C', 'Who is third clockwise from D?', 'G', [('F', 'F is second clockwise from D.'), ('H', 'H is fourth clockwise from D.'), ('A', 'A is fifth clockwise from D.')], W4+'After D come E, F and G.', lambda s: s[(s.index('D')+3) % 8])
ask = puzzle('seat5', 'Five people live on five floors, numbered 1 (lowest) to 5. Veda lives on an even floor. Wasim lives just above Veda. Xena lives on the top floor. Yash lives below Veda. Zoya lives on the remaining floor.', ['Yash', 'Veda', 'Wasim', 'Zoya', 'Xena'],
    [lambda i: (i['Veda']+1) % 2 == 0, lambda i: i['Wasim'] == i['Veda']+1, lambda i: i['Xena'] == 4, lambda i: i['Yash'] < i['Veda'], lambda i: True])
W5 = 'If Veda were on floor 4, Wasim would need floor 5, which is Xena’s. So the floors from 1 to 5 are Yash, Veda, Wasim, Zoya, Xena. '
ask('Floor puzzle', 'I', 'Who lives on floor 4?', 'Zoya', [('Veda', 'Then Wasim would need the top floor, which is taken.'), ('Wasim', 'Wasim is just above Veda on floor 3.'), ('Yash', 'Yash lives below Veda.')], W5+'Zoya is on floor 4.', lambda s: s[3])
ask('Floor puzzle', 'I', 'Which floor does Wasim live on?', '3', [('2', 'This is Veda’s floor.'), ('4', 'This is Zoya’s floor.'), ('5', 'This is Xena’s floor.')], W5+'Wasim is on floor 3.', lambda s: str(s.index('Wasim')+1))
ask('Floor puzzle', 'I', 'How many people live above Veda?', '3', [('2', 'Count Wasim, Zoya and Xena.'), ('1', 'Only one person lives below Veda, not above.'), ('4', 'Yash lives below Veda.')], W5+'Wasim, Zoya and Xena live above Veda.', lambda s: str(4-s.index('Veda')))
ask = puzzle('seat6', 'Five exams are held from Monday to Friday, one a day. Aptitude is before Coding. Verbal is on Wednesday. Networks is the day after Coding. Databases is on Monday.', ['Databases', 'Aptitude', 'Verbal', 'Coding', 'Networks'],
    [lambda i: i['Aptitude'] < i['Coding'], lambda i: i['Verbal'] == 2, lambda i: i['Networks'] == i['Coding']+1, lambda i: i['Databases'] == 0, lambda i: True])
W6 = 'The order from Monday is Databases, Aptitude, Verbal, Coding, Networks. '
ask('Scheduling', 'I', 'Which exam is on Friday?', 'Networks', [('Coding', 'Networks is the day after Coding, so Coding cannot be last.'), ('Aptitude', 'Aptitude is before Coding.'), ('Databases', 'Databases is on Monday.')], W6+'Networks is last.', lambda s: s[4])
ask('Scheduling', 'I', 'Which exam is on Tuesday?', 'Aptitude', [('Coding', 'Coding on Tuesday would put Networks on Wednesday, which is Verbal.'), ('Networks', 'Networks must follow Coding.'), ('Verbal', 'Verbal is on Wednesday.')], W6+'Aptitude is on Tuesday.', lambda s: s[1])
ask('Scheduling', 'I', 'How many exams come after Verbal?', '2', [('1', 'Both Coding and Networks come after it.'), ('3', 'Verbal is the third of five exams.'), ('4', 'Only the Monday exam has four after it.')], W6+'Coding and Networks come after Verbal.', lambda s: str(4-s.index('Verbal')))
ask = puzzle('seat7', 'Six people J, K, L, M, N and O sit around a round table facing the centre. L is second to the right of J. N is second to the left of J. K is immediately to the right of J. M is not next to J.', 'JKLMNO',
    [lambda i: (i['L']-i['J']) % 6 == 2, lambda i: (i['J']-i['N']) % 6 == 2, lambda i: (i['K']-i['J']) % 6 == 1, lambda i: (i['M']-i['J']) % 6 not in (1, 5)], circle=True)
W7 = 'Going round to the right from J, the order is J, K, L, M, N, O. '
ask('Circular arrangement', 'C', 'Who sits opposite K?', 'N', [('M', 'M sits opposite J.'), ('O', 'O sits opposite L.'), ('L', 'L is right next to K.')], W7+'K and N are three places apart.', lambda s: s[4])
ask('Circular arrangement', 'C', 'Who sits immediately to the left of J?', 'O', [('N', 'N is second to the left.'), ('K', 'K is immediately to the right.'), ('M', 'M is not next to J.')], W7+'O is just to the left of J.', lambda s: s[-1])
ask('Circular arrangement', 'C', 'Who sits between L and N?', 'M', [('K', 'K is between J and L.'), ('O', 'O is between N and J.'), ('J', 'J is between O and K.')], W7+'M is between L and N.', lambda s: s[3])
ask = puzzle('seat8', 'Five cars are parked in a row, numbered 1 to 5 from the left. The red car is in the centre. The blue car is at one end. The white car is immediately to the right of the red car. The black car is to the left of the silver car. The silver car is next to the red car.', ['blue', 'black', 'silver', 'red', 'white'],
    [lambda i: i['red'] == 2, lambda i: i['blue'] in (0, 4), lambda i: i['white'] == 3, lambda i: i['black'] < i['silver'], lambda i: abs(i['silver']-i['red']) == 1])
W8 = 'From left to right: black, silver, red, white, blue. '
ask('Linear arrangement', 'I', 'Which car is at the left end?', 'black', [('blue', 'Black is to the left of silver, so black takes place 1.'), ('silver', 'Silver is next to red, in place 2.'), ('white', 'White is to the right of red.')], W8+'Black is at the left end.', lambda s: s[0])
ask('Linear arrangement', 'I', 'Which car is next to the blue car?', 'white', [('red', 'Red is in the centre and blue is at the end.'), ('black', 'Black is at the other end.'), ('silver', 'Silver is on the other side of red.')], W8+'White is next to blue.', lambda s: s[3])

# ---------------------------------------------------------------- syllogisms: three sets over a small universe settle every case
topic('syllogism', 'Syllogisms', A)
def holds(st, m):
    k, a, b = st
    x, y = m[a], m[b]
    return {'all': x <= y, 'some': bool(x & y), 'no': not x & y, 'somenot': bool(x-y)}[k]
def models(names):
    n = len(names); types = list(range(1, 2**n))
    for mask in range(1, 2**len(types)):
        present = [t for i, t in enumerate(types) if mask >> i & 1]
        m = {nm: frozenset(t for t in present if t >> i & 1) for i, nm in enumerate(names)}
        if all(m.values()): yield m
def text(st):
    k, a, b = st
    return {'all': f'All {a} are {b}.', 'some': f'Some {a} are {b}.', 'no': f'No {a} are {b}.', 'somenot': f'Some {a} are not {b}.'}[k]
OPT = ['Only I follows', 'Only II follows', 'Both follow', 'Neither follows']
def syl(level, given, c1, c2, why, r1, r2):
    names = list(dict.fromkeys(x for s in given for x in s[1:]))
    ms = [m for m in models(names) if all(holds(s, m) for s in given)]
    if not ms: raise ValueError('contradictory statements')
    f = [all(holds(c, m) for m in ms) for c in (c1, c2)]
    ans = {(True, False): 0, (False, True): 1, (True, True): 2, (False, False): 3}[tuple(f)]
    def reason(i):
        claims = {0: (True, False), 1: (False, True), 2: (True, True), 3: (False, False)}[i]
        return ' '.join(r for r, c, t in zip((r1, r2), claims, f) if c != t)
    add('syllogism', 'Conclusions from statements', level, 'Statements: '+' '.join(map(text, given))+f'\nI. {text(c1)}\nII. {text(c2)}\nWhich conclusions must be true?', OPT[ans], [(OPT[i], reason(i)) for i in range(4) if i != ans], why,
        lambda: OPT[ans])
a, s, n, sn = 'all', 'some', 'no', 'somenot'
syl('F', [(a, 'pens', 'tools'), (a, 'tools', 'objects')], (a, 'pens', 'objects'), (a, 'objects', 'pens'), 'Pens sit inside tools, and tools inside objects. So all pens are objects, but there can be objects that are not pens.', 'I must follow, because pens are inside tools and tools inside objects.', 'II does not follow, because objects may include other things.')
syl('F', [(a, 'cats', 'pets'), (n, 'pets', 'robots')], (n, 'cats', 'robots'), (s, 'cats', 'robots'), 'Cats are inside pets, and pets share nothing with robots. So no cat is a robot.', 'I must follow, because cats are inside pets.', 'II contradicts the statements.')
syl('F', [(s, 'books', 'novels'), (a, 'novels', 'stories')], (s, 'books', 'stories'), (a, 'books', 'stories'), 'The books that are novels are also stories, so some books are stories. Nothing is known about the other books.', 'I must follow through the books that are novels.', 'II goes too far: only some books are novels.')
syl('F', [(a, 'roses', 'flowers'), (s, 'flowers', 'red things')], (s, 'roses', 'red things'), (s, 'red things', 'flowers'), 'The red flowers might not be roses. “Some flowers are red things” also means some red things are flowers.', 'I does not follow, because the red flowers may not be roses.', 'II must follow: “some” works in both directions.')
syl('I', [(s, 'doctors', 'singers'), (s, 'singers', 'runners')], (s, 'doctors', 'runners'), (n, 'doctors', 'runners'), 'The singers who are doctors may be different people from the singers who run. Either case is possible, so neither conclusion must be true.', 'I does not follow, because the two groups of singers may not overlap.', 'II does not follow either, because the groups might overlap.')
syl('I', [(n, 'managers', 'interns'), (a, 'trainees', 'interns')], (n, 'managers', 'trainees'), (s, 'interns', 'trainees'), 'Trainees are inside interns, which share nothing with managers. And since all trainees are interns, some interns are trainees.', 'I must follow, because trainees are inside interns.', 'II must follow, because trainees exist and are all interns.')
syl('I', [(a, 'coders', 'readers'), (a, 'writers', 'readers')], (s, 'coders', 'writers'), (s, 'readers', 'writers'), 'Coders and writers are both readers, but may be separate groups. Writers are readers, so some readers are writers.', 'I does not follow, because the two groups may be separate.', 'II must follow, because all writers are readers.')
syl('I', [(s, 'phones', 'cameras'), (n, 'cameras', 'clocks')], (sn, 'phones', 'clocks'), (n, 'phones', 'clocks'), 'The phones that are cameras cannot be clocks, so some phones are not clocks. Other phones might be clocks.', 'I must follow through the phones that are cameras.', 'II goes too far: other phones could be clocks.')
syl('I', [(a, 'planes', 'machines'), (sn, 'machines', 'planes')], (a, 'machines', 'planes'), (s, 'machines', 'planes'), 'Some machines are not planes, so “all machines are planes” is false. All planes are machines, so some machines are planes.', 'I contradicts the second statement.', 'II must follow from the first statement.')
syl('I', [(n, 'lakes', 'rivers'), (n, 'rivers', 'ponds')], (n, 'lakes', 'ponds'), (s, 'lakes', 'ponds'), 'Two “no” statements say nothing about how lakes and ponds are related.', 'I does not follow, because lakes and ponds may overlap.', 'II does not follow, because they may also be separate.')
syl('I', [(a, 'gold items', 'metals'), (a, 'metals', 'solids'), (n, 'solids', 'gases')], (n, 'gold items', 'gases'), (s, 'solids', 'gold items'), 'Gold items are inside metals, which are inside solids. So they are never gases, and some solids are gold items.', 'I must follow, because gold items are solids.', 'II must follow, because gold items exist and are solids.')
syl('C', [(s, 'apps', 'games'), (a, 'games', 'products'), (n, 'products', 'services')], (sn, 'apps', 'services'), (n, 'games', 'services'), 'Games are products, and no product is a service, so no game is a service. The apps that are games are therefore not services.', 'I must follow through the apps that are games.', 'II must follow, because games are inside products.')
syl('C', [(a, 'birds', 'fliers'), (s, 'fliers', 'hunters'), (n, 'hunters', 'singers')], (sn, 'fliers', 'singers'), (n, 'birds', 'singers'), 'Some fliers are hunters, and no hunter sings, so some fliers are not singers. Birds may not be among those hunters.', 'I must follow through the fliers that are hunters.', 'II does not follow, because birds may not be hunters.')
syl('C', [(sn, 'files', 'images'), (a, 'images', 'folders')], (sn, 'files', 'folders'), (s, 'folders', 'images'), 'A file that is not an image could still be a folder, so I is not certain. All images are folders, so some folders are images.', 'I does not follow, because folders may include more than images.', 'II must follow from the second statement.')
syl('C', [(a, 'engineers', 'graduates'), (s, 'graduates', 'artists'), (n, 'artists', 'engineers')], (sn, 'graduates', 'engineers'), (s, 'artists', 'graduates'), 'Some graduates are artists, and no artist is an engineer. So some graduates are not engineers. “Some” also works in reverse.', 'I must follow through the graduates who are artists.', 'II must follow by reversing the second statement.')
syl('C', [(s, 'cards', 'gifts'), (s, 'gifts', 'toys'), (a, 'toys', 'games')], (s, 'gifts', 'games'), (s, 'cards', 'games'), 'The gifts that are toys are games. The cards that are gifts may not be toys.', 'I must follow through the gifts that are toys.', 'II does not follow, because the cards may be different gifts.')
syl('F', [(n, 'cups', 'plates'), (a, 'mugs', 'cups')], (n, 'mugs', 'plates'), (n, 'plates', 'cups'), 'Mugs are inside cups, and cups share nothing with plates. “No” works in both directions.', 'I must follow, because mugs are inside cups.', 'II must follow by reversing the first statement.')
syl('I', [(a, 'exams', 'tests'), (s, 'tests', 'games')], (s, 'exams', 'games'), (a, 'tests', 'exams'), 'The tests that are games need not be exams, and there may be tests that are not exams.', 'I does not follow, because the games may be other tests.', 'II reverses “all”, which is not allowed.')
syl('F', [(a, 'nurses', 'staff'), (a, 'guards', 'staff')], (a, 'nurses', 'guards'), (s, 'staff', 'guards'), 'Nurses and guards are both staff, but may be separate. All guards are staff, so some staff are guards.', 'I does not follow, because the groups may be separate.', 'II must follow, because all guards are staff.')
syl('C', [(a, 'cubes', 'boxes'), (n, 'boxes', 'balls'), (s, 'balls', 'toys')], (sn, 'toys', 'cubes'), (s, 'toys', 'boxes'), 'The toys that are balls cannot be boxes, so they cannot be cubes. Nothing says that any toy is a box.', 'I must follow through the toys that are balls.', 'II does not follow, because no statement links toys and boxes that way.')
