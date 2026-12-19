"""Independent worked checks for Phase 5 answer keys. Never execute bank text."""
import sqlite3
import unittest
from fractions import Fraction
from math import comb

from adaptive_learning import BANK


class CoreAnswerChecks(unittest.TestCase):
    def check(self, key, expected):
        question = BANK[key]
        self.assertEqual(question['options'][question['answer']], str(expected), key)

    def test_python(self):
        self.check('python-1', list(range(2, 8, 2)))
        self.check('python-3', 'campus'[1:4])
        self.check('python-4', {}.get('score', 7))
        original = [1]
        alias = original
        alias.append(2)
        self.check('python-5', original)
        self.check('python-6', [x*x for x in range(5) if x % 2])
        self.check('python-8', str(-7 // 3).replace('-', '−'))

        def add(x, items=[]):
            items.append(x)
            return len(items)
        add(1)
        self.check('python-9', add(2))
        rows = [[0]] * 3
        rows[0][0] = 7
        self.check('python-10', sum(row[0] == 7 for row in rows))

    def test_sql(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        self.check('sql-5', db.execute('select count(column1) from (values(8),(NULL),(10))').fetchone()[0])
        self.check('sql-9', db.execute('with a(x) as (values(1),(1)), b(x) as (values(1),(1),(1)) '
                                      'select count(*) from a join b using(x)').fetchone()[0])
        ranks = db.execute('select rank() over(order by column1 desc) from (values(95),(95),(90))')
        self.check('sql-10', ', '.join(str(row[0]) for row in ranks))

    def test_aptitude(self):
        self.check('aptitude-1', f'{36/45:.0%}')
        self.check('aptitude-2', 40*3//8)
        self.check('aptitude-3', 3*15-10-16)
        self.check('aptitude-4', f'{150/2.5:g} km/h')
        self.check('aptitude-5', str(1/(Fraction(1,6)+Fraction(1,3)))+' hours')
        self.check('aptitude-6', Fraction(3,5)*Fraction(2,4))
        self.check('aptitude-7', f'{1-1.2*.8:.0%} decrease')
        self.check('aptitude-8', comb(6,2))
        self.check('aptitude-9', (10*60+30*80)//40)
        dice = [(x,y) for x in range(1,7) for y in range(1,7) if x+y == 8]
        self.check('aptitude-10', Fraction(sum(3 in pair for pair in dice),len(dice)))
