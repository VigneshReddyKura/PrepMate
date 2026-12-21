"""Small integer-only interpreter. Student source is never compiled to executable code."""
import ast
import operator
import re

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field

PATHS = {
    'software': ('Software engineering', ['tracing', 'arrays', 'capacity']),
    'data': ('Data analysis', ['metrics', 'sql', 'python']),
    'qa': ('QA automation', ['testing', 'practice', 'systems']),
}
EXTRA = {'software':['even','balance'], 'data':['spread','latest'], 'qa':['invalid','switches']}
# Each row pairs a quiz topic with one exercise, two examples and extra checks.
TASKS = {
    'even': ('Sum even entries', 'Sum the even integers including negative ones.',
             'Check the remainder after division by two.',
             [[1,2,4], [], [-4,-3], [3,3], [0,6,-2], [2,2,2]], [6,0,-4,0,4,6]),
    'balance': ('First overdraft', 'Start with zero. Return the first one-based position where the running sum is negative, or zero if this never happens.',
                'Keep a running sum and return early when it drops below zero.',
                [[2,-3,4], [], [0], [-1], [2,-2,3], [3,-2,-2]], [2,0,0,1,0,3]),
    'spread': ('Reading range', 'Return the largest reading minus the smallest, or zero for no readings.',
               'Use a first-item flag to initialise the minimum and maximum.',
               [[3,9,4], [], [-4,-2], [7], [0,-2,5], [4,4]], [6,0,2,0,7,0]),
    'latest': ('Last valid reading', 'Return the last non-negative entry, or -1 if none qualify.',
               'Initialise the answer to -1. Replace it for every valid reading.',
               [[3,1,-1], [], [-4,-2], [0], [2,5,0,-1], [4,-1,6]], [1,-1,-1,0,0,6]),
    'invalid': ('Invalid status codes', 'Count values outside the inclusive range 100 to 599.',
                'Use if and elif for the two invalid regions.',
                [[99,100,599,600], [], [-1], [200,500], [600,601], [50,99,500]], [2,0,1,0,2,2]),
    'switches': ('Flaky results', 'Count adjacent changes between pass (1) and fail (0).',
                 'Skip the comparison for the first result. Keep the previous result.',
                 [[0,1,1,0], [], [1], [0,0], [1,0,1,0], [0,1]], [2,0,0,0,3,1]),
    'tracing': ('Sum positive values', 'Return the sum of values strictly above zero.',
                'Start a total at zero. Only add x inside the positive branch.',
                [[2,-1,4], [], [-4,-1], [0,5,0], [1,1,2], [7,-8,2]], [6,0,0,5,4,9]),
    'arrays': ('Count adjacent increases', 'Count values strictly greater than their immediate predecessor. The first has no predecessor.',
               'Track the previous number and a flag for whether you have seen one.',
               [[1,3,2,5], [2,2], [], [-4,-2,-1], [5], [4,1,1,2,0,1]], [2,0,0,2,0,2]),
    'capacity': ('Peak backlog', 'Each value is a net change to a queue starting at zero. Clamp the queue to zero after every change. Return the highest size reached.',
                 'Track the current queue and a separate record high.',
                 [[3,-6,4], [1,3,-2], [], [-5,-2], [2,-1,5,-3], [-3,2,-5,1,4]], [4,4,0,0,6,5]),
    'metrics': ('Count valid ratings', 'Count ratings between 1 and 5 inclusive. Other numbers represent invalid records.',
                'Use a chained comparison to include both boundaries.',
                [[0,1,3,6], [], [5,5,1], [-1,0,9], [2,3,4,6], [1,5,0,-3]], [2,0,3,0,3,2]),
    'sql': ('Average recorded sales', 'Ignore negative entries. Return the whole-number average rounded down, or zero if no entries qualify. Zeros count.',
            'Maintain both sum and count. Guard against division by zero before using //.',
            [[1,-1,4], [-2], [], [0,6,-3], [4,6,8], [10,0,0,-1]], [2,0,0,3,6,3]),
    'python': ('Above average', 'Count entries strictly above the exact arithmetic mean. Return zero for empty input.',
               'Sum first, then loop again. Compare x times len(values) with the sum.',
               [[2,2,8], [], [-3,-2], [3,3], [1,2,3], [-5,0,1,1]], [1,0,1,0,1,3]),
    'testing': ('Flag timeouts', 'Return the number of requests taking at least 500 ms.',
                'Include the threshold itself.',
                [[499,500,501], [], [0,1], [500], [600,700,800], [499,499,500,999]], [2,0,0,1,3,2]),
    'practice': ('First failure', 'Results are 1 for pass and 0 for fail. Return the one-based position of the first failure, or zero if none.',
                 'Increment a counter on each iteration and return as soon as a failure appears.',
                 [[1,0,0], [1,1], [], [0,1], [1,1,0], [1,1,1,0,1]], [2,0,0,1,3,4]),
    'systems': ('Longest failure streak', 'Return the longest consecutive run of zeroes. A 1 ends a run. Return zero when there are no failures.',
                'Reset your current streak on a pass and update the longest streak on every failure.',
                [[0,0,1,0], [1], [], [0,0,0], [1,0,1,0,0], [0,1,0,1]], [2,0,0,3,2,1]),
}


def selected_path(settings):
    role = settings.get('target_role', '').lower()
    suggested = ('data' if 'data' in role or 'analyst' in role else
                 'qa' if re.search(r'\bqa\b|test|quality', role) else 'software')
    return settings.get('core_path', suggested)


def curriculum(settings):
    return dict(extra=EXTRA, selected=selected_path(settings),
                passed=settings.get('core_passed', []),
                paths={key: dict(title=title, steps=steps) for key,(title,steps) in PATHS.items()},
                labs={key: dict(title=title, prompt=prompt, hint=hint,
                                examples=list(zip(inputs[:2], outputs[:2])))
                      for key,(title,prompt,hint,inputs,outputs) in TASKS.items()})


class Solution(BaseModel):
    model_config = ConfigDict(extra='forbid')
    source: str = Field(min_length=1, max_length=1500)
    submit: bool = Field(strict=True)


OPS = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
       ast.FloorDiv: operator.floordiv, ast.Mod: operator.mod}
CMP = {ast.Lt: operator.lt, ast.LtE: operator.le, ast.Eq: operator.eq,
       ast.NotEq: operator.ne, ast.Gt: operator.gt, ast.GtE: operator.ge}


def require(condition, message='Use only the operations in the Python guide.'):
    if not condition:
        raise HTTPException(422, message)


def parse(source):
    require(source.isascii() and source.count('\n') < 80, 'Use plain ASCII and fewer than 80 lines.')
    try:
        tree = ast.parse(source)
    except (SyntaxError, ValueError, RecursionError, OverflowError) as error:
        raise HTTPException(422, f"Check syntax and indentation near line {getattr(error,'lineno',1)}.") from None
    nodes = list(ast.walk(tree))
    require(len(nodes) <= 200, 'Simplify your solution to fewer operations.')
    for node in nodes:
        if isinstance(node, ast.Assign):
            require(len(node.targets) == 1 and isinstance(node.targets[0], ast.Name))
        elif isinstance(node, ast.AugAssign):
            require(isinstance(node.target, ast.Name))
        elif isinstance(node, ast.For):
            require(isinstance(node.target, ast.Name) and isinstance(node.iter, ast.Name)
                    and node.iter.id == 'values' and not node.orelse, 'Loop with for x in values:')
        elif isinstance(node, ast.Call):
            require(isinstance(node.func, ast.Name) and node.func.id == 'len' and not node.keywords
                    and len(node.args) == 1 and isinstance(node.args[0], ast.Name)
                    and node.args[0].id == 'values', 'Only len(values) is available.')
        elif isinstance(node, ast.Name):
            require(not isinstance(node.ctx, ast.Store) or node.id not in ('values','len'),
                    'Keep values and len unchanged.')
        elif isinstance(node, ast.Constant):
            require(type(node.value) is int and abs(node.value) <= 1000000, 'Use small integer constants.')
        else:
            require(type(node) in (ast.Module, ast.Load, ast.Store, ast.If, ast.Return,
                                   ast.UnaryOp, ast.USub, ast.BinOp, ast.Compare, *OPS, *CMP))
    return tree.body


def interpret(body, values):
    env = {}
    remaining = 2500

    def tick():
        nonlocal remaining
        remaining -= 1
        require(remaining >= 0, 'Step limit reached. Try fewer nested loops.')

    def number(value):
        require(type(value) is int and abs(value) < 2**53, 'Use integers below 2^53 in magnitude.')
        return value

    def lookup(name):
        require(name in env, f'Initialize {name} before using it.')
        return env[name]

    def calculate(op, a, b):
        require(b != 0 or type(op) not in (ast.FloorDiv, ast.Mod), 'Cannot divide by zero.')
        return number(OPS[type(op)](a, b))

    def expr(node):
        tick()
        if isinstance(node, ast.Name):
            return lookup(node.id)
        if isinstance(node, ast.Constant):
            return node.value
        if isinstance(node, ast.Call):
            return len(values)
        if isinstance(node, ast.UnaryOp):
            return -expr(node.operand)
        if isinstance(node, ast.BinOp):
            return calculate(node.op, expr(node.left), expr(node.right))
        if isinstance(node, ast.Compare):
            left = expr(node.left)
            for op, right in zip(node.ops, node.comparators):
                value = expr(right)
                if not CMP[type(op)](left, value):
                    return 0
                left = value
            return 1
        raise HTTPException(422, 'Expected an integer expression.')

    def block(lines):
        for line in lines:
            tick()
            if isinstance(line, ast.Return):
                return expr(line.value)
            if isinstance(line, ast.Assign):
                env[line.targets[0].id] = expr(line.value)
            elif isinstance(line, ast.AugAssign):
                name = line.target.id
                env[name] = calculate(line.op, lookup(name), expr(line.value))
            elif isinstance(line, ast.If):
                result = block(line.body if expr(line.test) else line.orelse)
                if result is not None:
                    return result
            elif isinstance(line, ast.For):
                for value in values:
                    env[line.target.id] = value
                    result = block(line.body)
                    if result is not None:
                        return result
            else:
                raise HTTPException(422, 'Unsupported statement.')
    result = block(body)
    require(result is not None, 'Return an integer for every input, including an empty list.')
    return result


def assess(key, solution):
    if key not in TASKS:
        raise HTTPException(404, 'Exercise not found.')
    body = parse(solution.source)
    inputs, expected = TASKS[key][-2:]
    results = []
    for values, answer in list(zip(inputs, expected))[:6 if solution.submit else 2]:
        actual = interpret(body, values)
        results.append(dict(values=values, expected=answer, actual=actual, ok=actual == answer))
    return dict(results=results, passed=solution.submit and all(row['ok'] for row in results))
