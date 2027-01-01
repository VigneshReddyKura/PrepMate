"""Original problems for the timed coding round. Hidden inputs never leave the server."""
from random import Random

EASY, MEDIUM = 'Easy', 'Medium'


def problem(title, level, topic, prompt, params, examples, hidden, approach, solution):
    return dict(title=title, level=level, topic=topic, prompt=prompt, params=params, examples=examples, hidden=hidden,
                approach=approach, solution=solution.strip('\n'),
                starter=f'def solve({", ".join(params)}):\n    # Write your answer here.\n    return None\n')


fixed = Random(7)   # the same large inputs every time
B, E, L = 'Basic', 'Edge cases', 'Large input'
NUMBERS = [fixed.randint(-50, 50) for _ in range(3000)]
MARKS = [fixed.randint(0, 100) for _ in range(3000)]
PRICES = [fixed.randint(1, 4000) for _ in range(3000)]
IDS = [n for n in range(1, 3002) if n != 1777]
fixed.shuffle(IDS)
SLOTS = [[s, s+fixed.randint(1, 25)] for s in (fixed.randint(0, 20000) for _ in range(900))]
WORDS = ' '.join(fixed.choice(['red', 'blue', 'green', 'pink', 'grey', 'gold']) for _ in range(1500))
MAZE = [''.join('#' if fixed.random() < 0.2 and 0 < r+c < 46 else '.' for c in range(24)) for r in range(24)]

PROBLEMS = {
    'streak': problem('Longest attendance streak', EASY, 'Lists and counters',
        'A class register is a list of 1s and 0s. 1 means present and 0 means absent. Return the length of the longest run of days present in a row.',
        ['days'],
        [([[1, 1, 0, 1, 1, 1]], 'The last three days are the longest run.'), ([[0, 0]], 'There is no day present.')],
        [(B, [[1, 0, 1, 1, 0]]), (B, [[1, 1, 1, 0, 1, 1]]), (B, [[0, 1, 0, 1, 0]]), (B, [[1, 1, 0, 0, 1, 1, 1, 1, 0]]),
         (E, [[]]), (E, [[1]]), (E, [[1, 1, 1, 1]]), (L, [[int(n % 7 != 0) for n in MARKS]])],
        'Keep a count of the current run. Add 1 for a 1 and reset to 0 for a 0. After each day, compare the count with the best so far. One pass is enough.',
        '''
def solve(days):
    best = run = 0
    for day in days:
        run = run + 1 if day == 1 else 0
        best = max(best, run)
    return best
'''),
    'runner_up': problem('Runner-up score', EASY, 'Lists and duplicates',
        'Return the second highest different score in a list. Equal scores count once. If there is no second score, return -1. Scores are 0 or more.',
        ['scores'],
        [([[40, 90, 75, 90]], '90 appears twice but counts once, so 75 is second.'), ([[60, 60]], 'There is only one different score.')],
        [(B, [[10, 20, 30]]), (B, [[55, 12, 55, 54]]), (B, [[7, 9, 8, 9, 8]]), (B, [[100, 0]]),
         (E, [[]]), (E, [[5]]), (E, [[0, 0, 0]]), (L, [MARKS])],
        'Remove repeats first, for example with a set. If fewer than two values remain, return -1. Otherwise sort and take the second from the end.',
        '''
def solve(scores):
    different = sorted(set(scores))
    return different[-2] if len(different) >= 2 else -1
'''),
    'tariff': problem('Electricity bill', EASY, 'Conditions and boundaries',
        'The first 100 units are free. The next 100 units cost ₹5 each. Every unit after 200 costs ₹7. Return the bill in rupees for a whole number of units.',
        ['units'],
        [([150], '50 units are charged at ₹5.'), ([210], '100 units at ₹5 and 10 units at ₹7 make 570.')],
        [(B, [120]), (B, [180]), (B, [250]), (B, [500]), (E, [0]), (E, [100]), (E, [101]), (E, [200]), (E, [201]), (L, [1000000])],
        'Charge each slab separately. The middle slab is never more than 100 units and never less than 0. Test the edges: 100, 101, 200 and 201.',
        '''
def solve(units):
    middle = max(0, min(units, 200) - 100)
    top = max(0, units - 200)
    return middle * 5 + top * 7
'''),
    'squeeze': problem('Squeeze repeated letters', EASY, 'Strings',
        'Replace each run of the same character with the character and its count. Leave out the count when it is 1. For example, "aaab" becomes "a3b".',
        ['text'],
        [(['aaabcc'], 'Runs of 3, 1 and 2.'), (['abc'], 'Every run has length 1.')],
        [(B, ['hhhello']), (B, ['zzzz']), (B, ['aabbaa']), (B, ['mississippi']), (E, ['']), (E, ['x']), (E, ['a'*12]), (E, ['  !!']),
         (L, [''.join('ab'[n % 2]*(n % 5+1) for n in range(600))])],
        'Walk through the text with a start position. Move an end position while the characters match, write the run, then jump to the end. Do not forget the last run.',
        '''
def solve(text):
    parts = []
    start = 0
    while start < len(text):
        end = start
        while end < len(text) and text[end] == text[start]:
            end += 1
        count = end - start
        parts.append(text[start] + (str(count) if count > 1 else ""))
        start = end
    return "".join(parts)
'''),
    'pairs': problem('Matching pairs', EASY, 'Counting with a dictionary',
        'Each number in a list is the colour code of one glove. Two gloves with the same code make a pair. Return how many pairs you can make.',
        ['codes'],
        [([[3, 1, 3, 3, 1]], 'One pair of 3s and one pair of 1s. One glove is left over.'), ([[1, 2, 3]], 'No two codes match.')],
        [(B, [[5, 5]]), (B, [[2, 2, 2, 2]]), (B, [[1, 2, 1, 2, 1]]), (B, [[9, 8, 9, 7, 8, 9, 9]]), (E, [[]]), (E, [[4]]), (E, [[6]*7]), (L, [MARKS])],
        'Count each code in a dictionary. Each count gives count // 2 pairs. Add them up.',
        '''
def solve(codes):
    count = {}
    for code in codes:
        count[code] = count.get(code, 0) + 1
    return sum(n // 2 for n in count.values())
'''),
    'rotate': problem('Rotate the duty list', EASY, 'Indexes and remainders',
        'Move every name in a list k places to the right. Names that pass the end come back to the start. k can be larger than the list. Return the new list.',
        ['names', 'k'],
        [([['A', 'B', 'C', 'D'], 1], 'D moves to the front.'), ([['A', 'B', 'C'], 4], 'Moving 4 places is the same as moving 1.')],
        [(B, [['A', 'B', 'C', 'D', 'E'], 2]), (B, [['X', 'Y'], 1]), (B, [['P', 'Q', 'R', 'S'], 3]), (E, [[], 3]), (E, [['A'], 5]),
         (E, [['A', 'B', 'C'], 0]), (E, [['A', 'B', 'C'], 3]), (E, [['A', 'B', 'C'], 11]), (L, [[str(n) for n in MARKS], 1000003])],
        'Use the remainder k % len(names), after you deal with an empty list. Then join the last k names to the rest. Note that names[-0:] is the whole list, so check the case where the remainder is 0.',
        '''
def solve(names, k):
    if not names:
        return []
    cut = len(names) - k % len(names)
    return names[cut:] + names[:cut]
'''),
    'missing': problem('The missing roll number', EASY, 'Sums and sets',
        'A class has roll numbers 1 to n. One answer sheet is missing. You get the other n − 1 roll numbers in any order. Return the missing one.',
        ['rolls'],
        [([[3, 1, 4]], 'There are 4 students and sheet 2 is missing.'), ([[1, 2]], 'There are 3 students, so 3 is missing.')],
        [(B, [[2, 3]]), (B, [[5, 1, 2, 4]]), (B, [[6, 2, 1, 3, 5]]), (B, [[1, 2, 3, 4, 5]]), (E, [[]]), (E, [[1]]), (E, [[2]]), (L, [IDS])],
        'With m sheets there are n = m + 1 students. The roll numbers should add up to n × (n + 1) ÷ 2. Subtract the sum you have.',
        '''
def solve(rolls):
    n = len(rolls) + 1
    return n * (n + 1) // 2 - sum(rolls)
'''),
    'password': problem('Password check', EASY, 'Strings and conditions',
        'A password must have at least 8 characters, at least one digit, at least one capital letter and no spaces. Return how many of these 4 rules the password breaks.',
        ['password'],
        [(['Hello123'], 'It meets every rule.'), (['my pass'], 'It is too short, has no digit, has no capital letter and has a space.')],
        [(B, ['hello123']), (B, ['HELLOWORLD']), (B, ['Abc 12345']), (B, ['abcdefgh']), (E, ['']), (E, ['A1']), (E, ['12345678']), (E, ['Abcdef1']), (E, [' ']),
         (L, ['a'*1500+'B7'])],
        'Check each rule on its own and add 1 for each one that fails. Going through the characters with any() keeps it short. An empty password breaks 3 rules, because it has no spaces.',
        '''
def solve(password):
    broken = 0
    if len(password) < 8:
        broken += 1
    if not any(c.isdigit() for c in password):
        broken += 1
    if not any(c.isupper() for c in password):
        broken += 1
    if " " in password:
        broken += 1
    return broken
'''),
    'brackets': problem('Matching brackets', MEDIUM, 'Stacks',
        'Return True if every bracket in a text is closed in the right order, and False if not. Brackets are (), [] and {}. Ignore all other characters.',
        ['text'],
        [(['(a+[b])'], 'Each bracket closes the latest open one.'), (['(]'], 'The closing bracket has the wrong type.')],
        [(B, ['{[()]}']), (B, ['([)]']), (B, ['((x)']), (B, ['a{b}c(d)']), (E, ['']), (E, ['abc']), (E, [')(']), (E, ['(((']), (E, ['())']),
         (L, ['([{}])'*400]), (L, ['('*700+')'*699])],
        'Push each opening bracket on a list. For each closing bracket, the last item must be its partner. At the end the list must be empty. Check that it is not empty before you look at the last item.',
        '''
def solve(text):
    partner = {")": "(", "]": "[", "}": "{"}
    waiting = []
    for c in text:
        if c in "([{":
            waiting.append(c)
        elif c in partner:
            if not waiting or waiting.pop() != partner[c]:
                return False
    return not waiting
'''),
    'window': problem('Best k days', MEDIUM, 'Sliding window',
        'A list holds the profit for each day. Some days are losses, shown as negative numbers. Return the largest total for exactly k days in a row. If there are fewer than k days, return None. k is at least 1.',
        ['profits', 'k'],
        [([[2, 1, 5, 1, 3], 2], '5 + 1 is 6. No other two days in a row make more.'), ([[4], 2], 'There are fewer than 2 days.')],
        [(B, [[1, 2, 3, 4], 2]), (B, [[5, -2, 5, 1], 3]), (B, [[3, 3, 3], 1]), (B, [[1, 9, -5, 8, 2], 2]), (E, [[-4, -2, -7], 1]), (E, [[-4, -2, -7], 2]),
         (E, [[6, 1], 2]), (E, [[], 1]), (L, [NUMBERS, 1200])],
        'Add the first k days. Then slide: add the new day and subtract the day that leaves. Start the best total from the first window, not from 0, or a list of losses gives a wrong answer.',
        '''
def solve(profits, k):
    if len(profits) < k:
        return None
    total = sum(profits[:k])
    best = total
    for i in range(k, len(profits)):
        total += profits[i] - profits[i - k]
        best = max(best, total)
    return best
'''),
    'busy': problem('Meeting room hours', MEDIUM, 'Intervals and sorting',
        'Each booking is [start, end] in minutes. Bookings can overlap. Return how many minutes the room is in use. Count overlapping time once.',
        ['bookings'],
        [([[[0, 30], [20, 50]]], 'The room is in use from 0 to 50.'), ([[[0, 10], [10, 20]]], 'Two bookings that touch give 20 minutes.')],
        [(B, [[[0, 10], [20, 30]]]), (B, [[[40, 60], [0, 50]]]), (B, [[[1, 4], [2, 3]]]), (B, [[[5, 9], [1, 3], [2, 6]]]), (E, [[]]), (E, [[[7, 7]]]),
         (E, [[[1, 5], [1, 5]]]), (E, [[[0, 100], [10, 20], [30, 40]]]), (L, [SLOTS])],
        'Sort the bookings by start. Keep the time up to which you have counted. For each booking, count only the part after that time. A booking inside another adds nothing.',
        '''
def solve(bookings):
    total = 0
    counted = None
    for start, end in sorted(bookings):
        if counted is None or start > counted:
            counted = start
        if end > counted:
            total += end - counted
            counted = end
    return total
'''),
    'top_words': problem('Most used words', MEDIUM, 'Counting and sorting',
        'Return the k most used words in a text, most used first. If two words are used equally often, put them in alphabetical order. Words are in lower case with spaces between them.',
        ['text', 'k'],
        [(['red blue red green blue red', 2], 'red appears 3 times and blue twice.'), (['b a', 2], 'Both appear once, so the order is alphabetical.')],
        [(B, ['to be or not to be', 2]), (B, ['x y z x', 1]), (B, ['cat dog cat dog bird', 3]), (B, ['one', 1]), (E, ['', 3]), (E, ['a b c', 0]), (E, ['b b a', 10]),
         (E, ['d c b a', 3]), (L, [WORDS, 6])],
        'Count the words in a dictionary. Sort by two things at once: the count from high to low, then the word. A key such as (-count, word) does both.',
        '''
def solve(text, k):
    count = {}
    for word in text.split():
        count[word] = count.get(word, 0) + 1
    order = sorted(count, key=lambda word: (-count[word], word))
    return order[:k]
'''),
    'stairs': problem('Stairs with broken steps', MEDIUM, 'Dynamic programming',
        'You climb from the ground, step 0, to step n. You go up 1 or 2 steps at a time and must not stand on a broken step. Return how many different ways there are. The top step is never broken.',
        ['n', 'broken'],
        [([4, []], '1+1+1+1, 1+1+2, 1+2+1, 2+1+1 and 2+2 make 5 ways.'), ([4, [2]], 'You must go 1, then 3, then 4. There is 1 way.')],
        [(B, [3, []]), (B, [5, [3]]), (B, [6, [1]]), (B, [7, [2, 5]]), (E, [0, []]), (E, [1, []]), (E, [5, [2, 3]]), (E, [6, [1, 2]]), (L, [300, [50, 120, 200]])],
        'The ways to reach a step are the ways to reach the two steps below it, added together. A broken step has 0 ways. Build up from step 0, which has 1 way.',
        '''
def solve(n, broken):
    ways = [1] + [0] * n
    for step in range(1, n + 1):
        if step not in broken:
            ways[step] = ways[step - 1] + (ways[step - 2] if step >= 2 else 0)
    return ways[n]
'''),
    'spiral': problem('Read a grid in a spiral', MEDIUM, 'Two-dimensional lists',
        'Start at the top left of a grid. Go right along the top, down the right side, left along the bottom and up the left side. Then repeat inside. Return the values in that order.',
        ['grid'],
        [([[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], 'The order is 1 2 3 6 9 8 7 4 5.'), ([[[1, 2], [3, 4]]], 'The order is 1 2 4 3.')],
        [(B, [[[1, 2, 3], [4, 5, 6]]]), (B, [[[1, 2], [3, 4], [5, 6]]]), (B, [[[n+4*r for n in range(4)] for r in range(4)]]), (E, [[]]), (E, [[[7]]]), (E, [[[1, 2, 3]]]),
         (E, [[[1], [2], [3]]]), (L, [[[n+40*r for n in range(40)] for r in range(40)]])],
        'Take the top row away, then turn what is left a quarter turn to the left and repeat. Or keep four borders and move them in. Either way, test a single row and a single column.',
        '''
def solve(grid):
    order = []
    rows = [row[:] for row in grid]
    while rows and rows[0]:
        order += rows[0]
        rest = rows[1:]
        rows = [list(column) for column in zip(*rest)][::-1]
    return order
'''),
    'maze': problem('Shortest way out', MEDIUM, 'Breadth-first search',
        'A maze is a list of strings. "." is open and "#" is a wall. You move up, down, left or right. Return the fewest moves from the top left to the bottom right, or -1 if there is no way. Both corners are open.',
        ['maze'],
        [([['..', '#.']], 'Go right, then down.'), ([['.#', '#.']], 'Walls block every way.')],
        [(B, [['...', '##.', '...']]), (B, [['.#.', '...', '#..']]), (B, [['....', '.##.', '....']]), (B, [['..#', '#.#', '#..']]), (E, [['.']]), (E, [['...']]), (E, [['.', '.', '.']]),
         (E, [['.#.', '##.', '...']]), (L, [MAZE])],
        'Search level by level. First visit every cell 1 move away, then every cell 2 moves away. Mark a cell as seen when you add it to the next level, so you never add it twice.',
        '''
def solve(maze):
    rows, columns = len(maze), len(maze[0])
    level = [(0, 0)]
    seen = {(0, 0)}
    moves = 0
    while level:
        following = []
        for r, c in level:
            if r == rows - 1 and c == columns - 1:
                return moves
            for a, b in [(r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)]:
                if 0 <= a < rows and 0 <= b < columns and maze[a][b] == "." and (a, b) not in seen:
                    seen.add((a, b))
                    following.append((a, b))
        level = following
        moves += 1
    return -1
'''),
    'budget': problem('Spend the whole budget', MEDIUM, 'Hashing',
        'Return how many pairs of items cost exactly the budget together. A pair is two different positions in the list, and the order does not matter. The list can have thousands of prices, so checking every pair is too slow.',
        ['prices', 'budget'],
        [([[3, 7, 5, 5], 10], '3 + 7 and 5 + 5 make two pairs.'), ([[5], 10], 'You cannot use one item twice.')],
        [(B, [[1, 2, 3, 4], 5]), (B, [[2, 4, 6], 7]), (B, [[1, 9, 9], 10]), (B, [[8, 2, 5], 10]), (E, [[], 5]), (E, [[5, 5, 5], 10]), (E, [[0, 0], 0]), (E, [[4, 4, 4, 4], 8]),
         (L, [PRICES, 4000]), (L, [[6]*2500, 12])],
        'Go through the list once. For each price, the partner it needs is budget − price. Add how many times you have already seen that partner, then record this price. That is one pass instead of a loop inside a loop.',
        '''
def solve(prices, budget):
    seen = {}
    pairs = 0
    for price in prices:
        pairs += seen.get(budget - price, 0)
        seen[price] = seen.get(price, 0) + 1
    return pairs
'''),
}
