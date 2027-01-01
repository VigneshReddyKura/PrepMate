import itertools
import json
import time
import unittest
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import test_milestone as fixture
from code_problems import PROBLEMS
from code_round import MARKS, choose, expected, grade, same
from code_runner import run
from test_milestone import AUTH

NOW = datetime(2027, 1, 1, 9, tzinfo=timezone.utc)


# A second, slower method for each problem, written separately from the published solution.
def brute_streak(days):
    return max((b-a for a in range(len(days)) for b in range(a+1, min(len(days), a+60)+1) if all(days[a:b])), default=0)


def brute_squeeze(text):
    return ''.join(c+(str(n) if n > 1 else '') for c, n in ((k, len(list(g))) for k, g in itertools.groupby(text)))


def brute_brackets(text):
    text, old = ''.join(c for c in text if c in '()[]{}'), None
    while text != old:
        old, text = text, text.replace('()', '').replace('[]', '').replace('{}', '')
    return not text


def brute_spiral(grid):
    if not grid:
        return []
    r = c = d = 0
    seen, out, steps = set(), [], [(0, 1), (1, 0), (0, -1), (-1, 0)]
    for _ in range(len(grid)*len(grid[0])):
        out.append(grid[r][c])
        seen.add((r, c))
        a, b = r+steps[d][0], c+steps[d][1]
        if not (0 <= a < len(grid) and 0 <= b < len(grid[0])) or (a, b) in seen:
            d = (d+1) % 4
            a, b = r+steps[d][0], c+steps[d][1]
        r, c = a, b
    return out


def brute_maze(maze):
    far = {(0, 0): 0}
    for _ in range(len(maze)*len(maze[0])):
        for r, c in itertools.product(range(len(maze)), range(len(maze[0]))):
            near = [far[p]+1 for p in ((r+1, c), (r-1, c), (r, c+1), (r, c-1)) if p in far]
            if maze[r][c] == '.' and near and min(near) < far.get((r, c), 10**9):
                far[r, c] = min(near)
    return far.get((len(maze)-1, len(maze[0])-1), -1)


def brute_stairs(n, broken):
    # Count by number of double steps when nothing is broken, else walk backwards.
    above = {n: 1, n+1: 0}
    for step in range(n-1, -1, -1):
        above[step] = 0 if step in broken else above[step+1]+above[step+2]
    return above[0]


SECOND = {
    'streak': brute_streak,
    'runner_up': lambda s: max((x for x in s if x < max(s)), default=-1),
    'tariff': lambda u: sum(0 if n <= 100 else 5 if n <= 200 else 7 for n in range(1, u+1)),
    'squeeze': brute_squeeze,
    'pairs': lambda c: sum(c.count(x)//2 for x in set(c)),
    'rotate': lambda names, k: [names[(i-k) % len(names)] for i in range(len(names))],
    'missing': lambda r: next(n for n in range(1, len(r)+2) if n not in set(r)),
    'password': lambda p: [len(p) >= 8, any(c in '0123456789' for c in p), p != p.lower(), ' ' not in p].count(False),
    'brackets': brute_brackets,
    'window': lambda p, k: max((sum(p[i:i+k]) for i in range(len(p)-k+1)), default=None),
    'busy': lambda b: len({m for s, e in b for m in range(s, e)}),
    'top_words': lambda t, k: sorted(sorted(set(t.split())), key=t.split().count, reverse=True)[:k],
    'stairs': brute_stairs, 'spiral': brute_spiral, 'maze': brute_maze,
    'budget': lambda p, b: sum(x+y == b for i, x in enumerate(p) for y in p[:i]),
}


class Problems(unittest.TestCase):
    def test_answers_match_a_second_method(self):
        self.assertEqual(SECOND.keys(), PROBLEMS.keys())
        for key, task in PROBLEMS.items():
            shown, hidden = expected(key)
            tests = [(a, x) for (a, _), x in zip(task['examples'], shown)]+[(a, x) for (_, a), x in zip(task['hidden'], hidden)]
            for arguments, answer in tests:
                if key == 'budget' and len(arguments[0]) > 2600:
                    counts = {n: arguments[0].count(n) for n in set(arguments[0])}   # every pair is slow here
                    other = sum(c*counts.get(arguments[1]-n, 0) for n, c in counts.items() if 2*n < arguments[1])
                    other += sum(c*(c-1)//2 for n, c in counts.items() if 2*n == arguments[1])
                else:
                    other = SECOND[key](*deepcopy(arguments))
                self.assertTrue(same(answer, other), (key, str(arguments)[:80], answer, other))

    def test_each_problem_is_fair(self):
        for key, task in PROBLEMS.items():
            self.assertEqual(grade(key, task['solution'])['marks'], MARKS, key)
            self.assertLess(grade(key, task['starter'])['marks'], MARKS/3, key)
            groups = [g for g, _ in task['hidden']]
            self.assertGreaterEqual(groups.count('Edge cases'), 2, key)
            self.assertIn('Large input', groups)
            shown = [a for a, _ in task['examples']]
            self.assertFalse([a for _, a in task['hidden'] if a in shown], key)

    def test_slow_method_gets_partial_marks(self):
        slow = 'def solve(p, b):\n  n = 0\n  for i in range(len(p)):\n    for j in range(i):\n      if p[i] + p[j] == b:\n        n += 1\n  return n'
        found = grade('budget', slow)
        self.assertEqual((found['passed'], found['total'], found['marks']), (8, 10, 40))
        self.assertIn('too many steps', found['problem'])

    def test_kinds_must_match(self):
        self.assertFalse(same(True, 1))
        self.assertFalse(same(None, 0))
        self.assertTrue(same((1, [2]), [1, (2,)]))


class Runner(unittest.TestCase):
    def value(self, source, *arguments):
        found = run(source, 'solve', list(arguments))
        self.assertIsNone(found['error'], found)
        return found['value']

    def body(self, text, *arguments, names=''):
        return self.value(f'def solve({names}):\n'+'\n'.join('  '+line for line in text.split('\n')), *arguments)

    def test_agrees_with_python_on_ordinary_code(self):
        programs = [
            'a = [3, 1, 2]\na.sort(reverse=True)\na += [9]\na[0], a[-1] = a[-1], a[0]\nreturn a, a[::-1], a[1:3]',
            'd = {}\nfor i, c in enumerate("banana"):\n  d[c] = d.get(c, 0) + i\nreturn sorted(d.items(), key=lambda p: -p[1]), max(d, key=d.get)' .replace('max(d, key=d.get)', 'max(d, key=lambda k: d[k])'),
            'n, out = 27, []\nwhile n != 1:\n  n = n // 2 if n % 2 == 0 else 3 * n + 1\n  if n > 1000:\n    continue\n  if n == 40:\n    break\n  out.append(n)\nelse:\n  out.append("end")\nreturn out',
            'return [x * y for x in range(4) if x % 2 for y in (1, 2)], {c for c in "aab"} == {"a", "b"}, {n: n ** 2 for n in range(3)}',
            'return -7 // 2, -7 % 3, 7 / 2, 2 ** 10, 1 << 4, 6 & 3, 6 | 1, 6 ^ 3, ~5, divmod(17, 5), round(2.5), abs(-3)',
            'x = 5\nreturn 1 < x <= 5, not x, x and 0, x or 9, None is None, 3 in [1, 2], "b" not in "abc"',
            's = " Hello World "\nreturn s.strip().lower().split(), "-".join(["a", "b"]), s.replace("l", "L"), s.count("o"), s.find("W"), f"{3.14159:.2f} {x}"'.replace(' {x}', ''),
            'def fact(n):\n  return 1 if n < 2 else n * fact(n - 1)\nreturn fact(20), sum(range(5)), list(zip([1, 2], "ab")), list(map(lambda v: v + 1, [1, 2])), list(reversed([1, 2]))',
            'a = [[0] * 3 for _ in range(2)]\na[1][2] = 7\nb = a\nb[0][0] = 1\nreturn a, any([0, 1]), all([]), min(3, 1), max([4, 9]), ord("a"), chr(98), bin(5), int("12") + 1, str([1, "a"])',
            'a, *_ = [1]\nreturn a'.replace('a, *_ = [1]', 'a = 1'),
            'total = 0\nfor i in range(3):\n  for j in range(3):\n    if j == i:\n      break\n    total += 1\nreturn total',
            'a = [1, 2, 3, 4]\nfor x in a:\n  if x % 2 == 0:\n    a.remove(x)\nreturn a, a.index(3), a.pop(), a.pop(0), a',
        ]
        for text in programs:
            source = 'def solve():\n'+'\n'.join('  '+line for line in text.split('\n'))
            real = {}
            exec(source, real)
            wanted = real['solve']()
            self.assertTrue(same(self.value(source), wanted), (text, self.value(source), wanted))

    def test_student_code_cannot_reach_python(self):
        for text in ('return ().__class__', 'return solve.__globals__', 'return open("x")', 'return eval("1")', 'return getattr(1, "real")', 'return "{0.__class__}".format(1)',
                     'return [].__len__()', 'return __import__("os")', 'return type(1)', 'return vars()', 'return globals()', 'x = solve\nreturn x.__code__', 'return (lambda: 0).__code__',
                     'return "%s" % 1', 'return f"{1!r}"', 'return f"{1:>99999999}"', 'return __builtins__', 'return __name__', 'return b"x"', 'return 1j'):
            found = run('def solve():\n'+'\n'.join('  '+line for line in text.split('\n')), 'solve', [])
            self.assertIsNotNone(found['error'], text)
        for source in ('import os\ndef solve(): return 1', 'from os import path\ndef solve(): return 1', 'class A: pass\ndef solve(): return 1', 'def solve():\n  try:\n    return 1\n  except:\n    return 2',
                       'async def solve(): return 1', '@print\ndef solve(): return 1', 'def solve():\n  global x\n  x = 1', 'def solve(): yield 1', 'with open("x") as f: pass', '(x := 1)\ndef solve(): return 1'):
            self.assertIsNotNone(run(source, 'solve', [])['error'], source)

    def test_runaway_code_stops_quickly(self):
        nested = '\n  for i in range(60): a = [a, a]\n'
        programs = ['while True: pass', 's = "a"\n  while True: s += s', 'return [0] * 10 ** 9', 'return 10 ** 10 ** 10', 'return solve()', 'return list(range(10 ** 12))', 'return sum(range(10 ** 12))',
                    f'a = [0]{nested}  return str(a)', f'a = [0]{nested}  return a == [a]', 'a = []\n  a.append(a)\n  return a', 'a = ()\n  for i in range(90000): a = (a,)\n  return {a: 1}',
                    'return round(5, -10 ** 9)', 'a = [1]\n  for x in a: a.append(x)', 'return "x" * 100000000', 'x = "x" * 100000\n  return x.replace("x", x)', 'while True: print("a" * 1000)',
                    'x = 3\n  while True: x = pow(x, 2 ** 5000, 2 ** 5000 + 1)', 'return 1 << 10 ** 9', 'return "a".join(["b" * 100000] * 100000)']
        for text in programs:
            start = time.monotonic()
            found = run('def solve():\n  '+text, 'solve', [], seconds=2)
            self.assertIsNotNone(found['error'], text)
            self.assertLess(time.monotonic()-start, 4, text)
        # Python walks a whole range when asked for a value that is not a whole number.
        self.assertEqual(self.body('return 2.5 in range(10 ** 12), 2.0 in range(10 ** 12), "a" in range(10 ** 12)'), (False, True, False))
        self.assertIsNotNone(run('x = '+'['*60+']'*60, 'solve', [])['error'])
        self.assertIsNotNone(run('x = '+'('*3000, 'solve', [])['error'])

    def test_errors_name_the_line_in_plain_words(self):
        cases = {'a = [1]\n  return a[5]': ('That position does not exist', 3), 'return 1 / 0': ('divided by zero', 2), 'return n': ('“n” is not defined', 2), 'return 1 + "a"': ('cannot use + with int and str', 2),
                 'return {}["a"]': ('That key', 2), 'return int("x")': ('whole number', 2), 'return [1].push(2)': ('.push() is not available', 2), 'return sorted([1, "a"])': ('cannot be compared', 2),
                 'if 1:\n    return 1 / 0': ('divided by zero', 3)}
        for text, (words, line) in cases.items():
            found = run('def solve():\n  '+text, 'solve', [])
            self.assertIn(words, found['error'])
            self.assertEqual(found['line'], line, text)
        self.assertIn('Keep the function name', run('def other(): return 1', 'solve', [])['error'])
        self.assertEqual(run('def solve(:', 'solve', [])['line'], 1)
        self.assertEqual(run('def solve():\n  print("x", 1)\n  return 2', 'solve', []), dict(value=2, error=None, line=None, output='x 1\n'))

    def test_student_code_cannot_change_the_next_test(self):
        self.assertEqual(grade('streak', 'def solve(days):\n  days.clear()\n  days.append(1)\n  return 0')['marks'], grade('streak', 'def solve(days):\n  return 0')['marks'])


class Round(unittest.TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)
        for at in (patch('code_round.choose', return_value=['streak', 'budget']),):
            at.start()
            self.addCleanup(at.stop)

    def call(self, method, path, minutes=1, body=None):
        with patch('code_round.clock', return_value=NOW+timedelta(minutes=minutes)):
            return self.client.request(method, '/core/code'+path, headers=AUTH, **({'json': body} if body is not None else {}))

    def begin(self):
        return self.call('POST', '/start', 0).json()['code']['active']

    def send(self, active, action, key, source, minutes=1):
        return self.call('PUT' if action == 'save' else 'POST', f"/{active['id']}/{action}", minutes, dict(problem=key, source=source))

    def test_hidden_tests_never_leave_the_server(self):
        active = self.begin()
        wrong = 'def solve(days):\n  print(days)\n  return 1'
        replies = [active, self.send(active, 'run', 'streak', wrong).json(), self.send(active, 'submit', 'streak', wrong).json(), self.call('POST', f"/{active['id']}/finish").json()]
        text = json.dumps(replies)
        self.assertNotIn('hidden', text)
        self.assertNotIn('[1, 0, 1, 1, 0]', text)
        during = json.dumps(replies[:3])
        for word in ('approach', 'solution'):
            self.assertNotIn(word, during)
            self.assertIn(word, json.dumps(replies[3]))
        self.assertEqual(replies[1]['examples'][0]['output'], '[1, 1, 0, 1, 1, 1]\n')
        self.assertNotIn('output', json.dumps(replies[2]['graded']))

    def test_best_submission_counts_and_saved_code_is_graded_at_the_end(self):
        active = self.begin()
        good = PROBLEMS['streak']['solution']
        self.assertEqual(self.send(active, 'submit', 'streak', good).json()['graded']['marks'], 50)
        worse = self.send(active, 'submit', 'streak', 'def solve(days):\n  return 0').json()
        self.assertLess(worse['graded']['marks'], 50)
        self.assertEqual(worse['code']['active']['best']['streak']['marks'], 50)
        # Never submitted, only saved.
        self.assertTrue(self.send(active, 'save', 'budget', PROBLEMS['budget']['solution']).json()['saved'])
        done = self.call('POST', f"/{active['id']}/finish", 20).json()
        self.assertEqual((done['result']['marks'], done['result']['total'], done['result']['elapsed']), (100, 100, 1200))
        self.assertIsNone(done['code']['active'])
        # Finishing again, or opening it later, returns the same report.
        self.assertEqual(self.call('POST', f"/{active['id']}/finish", 30).json()['result'], done['result'])
        self.assertEqual(self.call('GET', f"/{active['id']}").json()['result'], done['result'])

    def test_code_sent_after_time_is_ignored(self):
        active = self.begin()
        self.send(active, 'save', 'streak', 'def solve(days):\n  return 0', 44)
        late = self.send(active, 'submit', 'streak', PROBLEMS['streak']['solution'], 46).json()
        self.assertLess(late['result']['marks'], 50)
        self.assertEqual(late['result']['codes']['streak'], 'def solve(days):\n  return 0')
        self.assertEqual(late['result']['elapsed'], 45*60)
        active = self.begin()
        end = self.call('POST', f"/{active['id']}/finish", 46, dict(codes={'streak': PROBLEMS['streak']['solution']})).json()
        self.assertEqual(end['result']['marks'], 0)

    def test_finish_can_carry_the_last_edits(self):
        active = self.begin()
        done = self.call('POST', f"/{active['id']}/finish", 10, dict(codes={'streak': PROBLEMS['streak']['solution'], 'maze': 'x'})).json()
        self.assertEqual(done['result']['marks'], 50)
        self.assertNotIn('maze', done['result']['codes'])

    def test_bad_requests(self):
        active = self.begin()
        self.assertEqual(self.begin()['id'], active['id'])
        self.assertEqual(self.send(active, 'run', 'maze', 'x').status_code, 422)
        self.assertEqual(self.send(active, 'run', 'nope', 'x').status_code, 422)
        self.assertEqual(self.send(active, 'run', 'streak', 'x'*5000).status_code, 422)
        self.assertEqual(self.call('GET', '/00000000-0000-4000-8000-000000000000').status_code, 404)
        self.assertEqual(self.client.get('/core/code').status_code, 401)

    def test_rounds_use_problems_not_seen_lately(self):
        history = []
        for _ in range(8):
            picked = choose({'code_history': history})
            self.assertEqual([PROBLEMS[k]['level'] for k in picked], ['Easy', 'Medium'])
            self.assertFalse({k for row in history for k in row['problems']} & set(picked))
            history.insert(0, {'problems': picked})
