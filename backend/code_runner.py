"""Runs a beginner's Python subset without ever giving student code to Python.

The source is parsed to a syntax tree and each allowed node is turned into our own
function. Nothing is passed to eval, exec or compile, there is no attribute access
apart from a fixed list of methods, and values can only be plain data. Steps, data
size, whole-run time and nesting are all capped, so a bad program stops with a message.
"""
import ast
import operator
import sys
import time

STEPS = 300_000
SECONDS = 3.0
NODES = 1500
DEPTH = 40           # nesting inside one expression or block
CALLS = 150          # nested function calls
SOURCE = 4000
DIGITS = 12_000      # bits in one integer
PRINTED = 2000
LAYERS = 60          # lists inside lists; deeper data can crash Python's own hashing

# Student calls use several of our frames each. The cap above is what stops them.
sys.setrecursionlimit(max(sys.getrecursionlimit(), 4000))


class CodeError(Exception):
    """A message meant for the student."""
    def __init__(self, message, line=None):
        super().__init__(message)
        self.message, self.line = message, line


class Break(Exception):
    pass


class Continue(Exception):
    pass


class Return(Exception):
    def __init__(self, value):
        self.value = value


class Meter:
    """Counts work for one run. Large data costs more steps, so memory is bounded too."""
    def __init__(self, steps=STEPS, seconds=SECONDS):
        self.left, self.depth, self.out, self.end, self.tick = steps, 0, [], time.monotonic()+seconds, 0
        self.printed = 0

    def pay(self, cost=1):
        self.left -= cost
        self.tick += 1
        if self.left < 0 or ((cost > 500 or not self.tick % 512) and time.monotonic() > self.end):
            raise CodeError('Your code took too many steps. Look for a loop that never ends, or a slower method than you need.')

    def weigh(self, value):
        """Pay for everything a built-in operation may touch, including nested data."""
        stack, count = [(value, 0)], 0
        while stack:
            item, layer = stack.pop()
            count += 1
            if layer > LAYERS:
                raise CodeError('This data is nested too deeply.')
            kind = type(item)
            if kind is str:
                count += len(item)//64
            elif kind is int:
                count += item.bit_length()//512
            elif kind in (list, tuple, set):
                stack.extend((part, layer+1) for part in item)
            elif kind is dict:
                stack.extend((part, layer+1) for pair in item.items() for part in pair)
            if count >= 256:
                self.pay(count//4)
                count = 0
        self.pay(1+count//4)
        return value


class Function:
    def __init__(self, name, names, defaults, body, env, expression=False):
        self.name, self.names, self.defaults, self.body, self.env, self.expression = name, names, defaults, body, env, expression


class Builtin:
    def __init__(self, name, call, keywords=()):
        self.name, self.call, self.keywords = name, call, keywords


class Scope:
    __slots__ = ('names', 'parent')

    def __init__(self, parent=None):
        self.names, self.parent = {}, parent

    def get(self, name, line):
        scope = self
        while scope:
            if name in scope.names:
                return scope.names[name]
            scope = scope.parent
        raise CodeError(f'“{name}” is not defined. Check the spelling, or give it a value first.', line)


NUMBER = (int, float)
COLLECTION = (str, list, tuple, dict, set, range)


def kind(value):
    return 'None' if value is None else 'function' if isinstance(value, (Function, Builtin)) else type(value).__name__


def fits(value):
    if type(value) is int and value.bit_length() > DIGITS:
        raise CodeError('A number grew too large.')
    return value


def binary(name, meter):
    plain = {'Add': operator.add, 'Sub': operator.sub, 'Mult': operator.mul, 'Div': operator.truediv, 'FloorDiv': operator.floordiv,
             'Mod': operator.mod, 'BitAnd': operator.and_, 'BitOr': operator.or_, 'BitXor': operator.xor}.get(name)

    def run(a, b):
        numeric = isinstance(a, NUMBER) and isinstance(b, NUMBER)
        if name == 'Pow':
            if not numeric:
                raise CodeError(f'You cannot use ** with {kind(a)} and {kind(b)}.')
            if type(a) is not float and type(b) is not float and b > 0 and a.bit_length()*b > DIGITS:
                raise CodeError('A number grew too large.')
            result = a**b
            if type(result) is complex:
                raise CodeError('This power has no real answer.')
            return fits(result)
        if name in ('LShift', 'RShift'):
            if not (isinstance(a, int) and isinstance(b, int)):
                raise CodeError(f'You cannot shift {kind(a)} by {kind(b)}.')
            if name == 'LShift' and (b > DIGITS or a.bit_length()+b > DIGITS):
                raise CodeError('A number grew too large.')
            return a << b if name == 'LShift' else a >> b
        if numeric:
            return fits(plain(a, b))
        if name == 'Mult' and (isinstance(a, int) or isinstance(b, int)):
            items, times = (b, a) if isinstance(a, int) else (a, b)
            if isinstance(items, (str, list, tuple)):
                size = len(items)*max(0, times)
                if size > 200_000:
                    raise CodeError('This would make too much data.')
                meter.pay(1+(size//64 if isinstance(items, str) else size//4))
                return items*times
        sets = isinstance(a, set) and isinstance(b, set) and name in ('Sub', 'BitAnd', 'BitOr', 'BitXor')
        if sets or (name == 'Add' and type(a) is type(b) and isinstance(a, (str, list, tuple))):
            size = len(a)+len(b)
            meter.pay(1+(size//64 if isinstance(a, str) else size//4))
            return plain(a, b)
        if name == 'Mod' and isinstance(a, str):
            raise CodeError('% formatting is not available. Use an f-string or str().')
        sign = {'Add': '+', 'Sub': '-', 'Mult': '*', 'Div': '/', 'FloorDiv': '//', 'Mod': '%', 'BitAnd': '&', 'BitOr': '|', 'BitXor': '^'}[name]
        raise CodeError(f'You cannot use {sign} with {kind(a)} and {kind(b)}.')
    return run


def compare(name, meter):
    plain = {'Eq': operator.eq, 'NotEq': operator.ne, 'Lt': operator.lt, 'LtE': operator.le, 'Gt': operator.gt, 'GtE': operator.ge,
             'Is': operator.is_, 'IsNot': operator.is_not}.get(name)

    def run(a, b):
        if name in ('In', 'NotIn'):
            if not isinstance(b, COLLECTION):
                raise CodeError(f'You cannot look inside {kind(b)}.')
            meter.weigh(a)
            if isinstance(b, range):
                # Python would walk the whole range for anything but a whole number.
                found = isinstance(a, NUMBER) and a == a and abs(a) != float('inf') and a == int(a) and int(a) in b
                return found is (name == 'In')
            if isinstance(b, (dict, set)) and isinstance(a, (list, dict, set)):
                raise CodeError(f'A {kind(a)} cannot be a dictionary key or a set item.')
            if isinstance(b, (list, tuple, str)):
                meter.weigh(b)
            return (a in b) is (name == 'In')
        if name not in ('Is', 'IsNot') and not (isinstance(a, NUMBER) and isinstance(b, NUMBER)):
            meter.weigh(a)
            meter.weigh(b)
        return plain(a, b)
    return run


METHODS = {
    str: 'lower upper strip lstrip rstrip split join replace find index count startswith endswith isdigit isalpha isalnum isupper islower isspace title capitalize swapcase',
    list: 'append pop insert remove reverse sort index count extend copy clear',
    tuple: 'index count',
    dict: 'get keys values items pop setdefault update copy clear',
    set: 'add remove discard pop union intersection difference symmetric_difference issubset issuperset update copy clear',
}
METHODS = {kind_: set(names.split()) for kind_, names in METHODS.items()}


class Program:
    def __init__(self, source, meter=None):
        if not source.strip():
            raise CodeError('Write some code first.')
        if len(source) > SOURCE:
            raise CodeError(f'Use at most {SOURCE:,} characters.')
        try:
            tree = ast.parse(source.replace('\t', '    '))
        except SyntaxError as error:
            message = 'The spaces at the start of this line do not match the lines around it.' if isinstance(error, IndentationError) else \
                'Python cannot read this line. Check colons, brackets and quotes, here and on the line above.'
            raise CodeError(message, error.lineno) from None
        except (ValueError, RecursionError, MemoryError, OverflowError):
            raise CodeError('Python cannot read this code. Remove unusual characters or very deep brackets.') from None
        self.meter = meter or Meter()
        self.check(tree)
        self.globals = Scope(Scope())
        self.globals.parent.names.update(self.builtins())
        self.body = self.block(tree.body, top=True)

    def check(self, tree):
        stack, count = [(tree, 0)], 0
        while stack:
            node, depth = stack.pop()
            count += 1
            if count > NODES:
                raise CodeError('This code is too long for the practice runner. Look for a simpler approach.')
            if depth > DEPTH:
                raise CodeError('This code is nested too deeply.', getattr(node, 'lineno', None))
            stack.extend((child, depth+1) for child in ast.iter_child_nodes(node))

    # Running -----------------------------------------------------------------
    def start(self):
        self.guard(lambda: self.body(self.globals))

    def call(self, name, arguments):
        return self.guard(lambda: self.invoke(self.globals.get(name, None), list(arguments), {}, None))

    def guard(self, action):
        try:
            return action()
        except RecursionError:
            raise CodeError('Your function calls itself too many times. Check that it stops.') from None
        except MemoryError:
            raise CodeError('This would make too much data.') from None

    def invoke(self, function, values, named, line):
        if isinstance(function, Builtin):
            unknown = set(named)-set(function.keywords)
            if unknown:
                raise CodeError(f'{function.name}() does not take “{sorted(unknown)[0]}” here.', line)
            self.meter.pay()
            return function.call(*values, **named)
        if not isinstance(function, Function):
            raise CodeError(f'You cannot call {kind(function)} like a function.', line)
        scope = Scope(function.env)
        if len(values) > len(function.names):
            raise CodeError(f'{function.name}() takes {len(function.names)} values but got {len(values)}.', line)
        scope.names.update(zip(function.names, values))
        for key, value in named.items():
            if key not in function.names or key in scope.names:
                raise CodeError(f'{function.name}() cannot take “{key}” here.', line)
            scope.names[key] = value
        for key in function.names:
            if key not in scope.names:
                if key not in function.defaults:
                    raise CodeError(f'{function.name}() is missing a value for “{key}”.', line)
                scope.names[key] = function.defaults[key]
        self.meter.pay(2)
        self.meter.depth += 1
        try:
            if self.meter.depth > CALLS:
                raise CodeError(f'Your function calls itself more than {CALLS} levels deep. Check that it stops, or use a loop.', line)
            if function.expression:
                return function.body(scope)
            function.body(scope)
            return None
        except Return as found:
            return found.value
        finally:
            self.meter.depth -= 1

    # Statements --------------------------------------------------------------
    def block(self, nodes, top=False):
        steps = [(self.statement(node), node.lineno) for node in nodes
                 if not (isinstance(node, ast.Expr) and isinstance(node.value, ast.Constant))]
        pay = self.meter.pay

        def run(scope):
            for step, line in steps:
                pay()
                try:
                    step(scope)
                except CodeError as error:
                    if error.line is None:
                        error.line = line
                    raise
                except ZeroDivisionError:
                    raise CodeError('You divided by zero.', line) from None
                except IndexError:
                    raise CodeError('That position does not exist. Check the index against the length.', line) from None
                except KeyError:
                    raise CodeError('That key or item is not there.', line) from None
                except OverflowError:
                    raise CodeError('A number grew too large.', line) from None
                except (TypeError, ValueError) as error:
                    raise CodeError(explain(error), line) from None
        return run

    def statement(self, node):
        method = getattr(self, 'do_'+type(node).__name__, None)
        if method is None:
            hints = {'Import': 'Imports are not available here. Everything you need is built in.', 'ImportFrom': 'Imports are not available here. Everything you need is built in.',
                     'ClassDef': 'Classes are not available here. Use a function.', 'Try': 'try/except is not available here. Check for the problem with an if.',
                     'With': '“with” is not available here.', 'Global': '“global” is not available here. Pass the value in and return it.',
                     'Nonlocal': '“nonlocal” is not available here. Pass the value in and return it.'}
            raise CodeError(hints.get(type(node).__name__, 'This kind of statement is not available here.'), node.lineno)
        return method(node)

    def do_Expr(self, node):
        value = self.expression(node.value)
        return lambda scope: value(scope)

    def do_Pass(self, node):
        return lambda scope: None

    def do_Break(self, node):
        def run(scope):
            raise Break
        return run

    def do_Continue(self, node):
        def run(scope):
            raise Continue
        return run

    def do_Return(self, node):
        value = self.expression(node.value) if node.value else (lambda scope: None)

        def run(scope):
            raise Return(value(scope))
        return run

    def do_FunctionDef(self, node):
        if node.decorator_list:
            raise CodeError('Decorators are not available here.', node.lineno)
        names, defaults = self.parameters(node.args, node.lineno)
        body = self.block(node.body)

        def run(scope):
            self.bind(scope, node.name, Function(node.name, names, {k: v(scope) for k, v in defaults.items()}, body, scope))
        return run

    def parameters(self, args, line):
        if args.vararg or args.kwarg or args.kwonlyargs or args.posonlyargs:
            raise CodeError('Use plain parameter names here, without * or /.', line)
        names = [a.arg for a in args.args]
        defaults = args.defaults
        return names, {name: self.expression(value) for name, value in zip(names[len(names)-len(defaults):], defaults)}

    def bind(self, scope, name, value):
        scope.names[name] = value

    def do_Assign(self, node):
        value, targets = self.expression(node.value), [self.target(t) for t in node.targets]

        def run(scope):
            result = value(scope)
            for target in targets:
                target(scope, result)
        return run

    def do_AnnAssign(self, node):
        target, value = self.target(node.target), self.expression(node.value) if node.value else None
        return (lambda scope: target(scope, value(scope))) if value else (lambda scope: None)

    def do_AugAssign(self, node):
        op, value, meter = binary(type(node.op).__name__, self.meter), self.expression(node.value), self.meter
        if isinstance(node.target, ast.Name):
            name, line = node.target.id, node.lineno

            def run(scope):
                old, extra = scope.get(name, line), value(scope)
                if type(old) is list and isinstance(node.op, ast.Add) and isinstance(extra, COLLECTION):
                    meter.pay(1+len(extra)//4)
                    old.extend(list(extra))
                    extra = None
                scope.names[name] = old if extra is None and type(old) is list else op(old, extra)
            return run
        if not isinstance(node.target, ast.Subscript) or isinstance(node.target.slice, ast.Slice):
            raise CodeError('You cannot update this with an operator.', node.lineno)
        holder, key = self.expression(node.target.value), self.expression(node.target.slice)

        def change(scope):
            box, position = holder(scope), key(scope)
            self.store(box, position, op(self.fetch(box, position), value(scope)))
        return change

    def target(self, node):
        if isinstance(node, ast.Name):
            name = node.id
            return lambda scope, value: self.bind(scope, name, value)
        if isinstance(node, (ast.Tuple, ast.List)):
            parts = [self.target(n) for n in node.elts]

            def unpack(scope, value):
                if not isinstance(value, COLLECTION):
                    raise CodeError(f'You cannot split {kind(value)} into parts.', node.lineno)
                if len(value) != len(parts):
                    raise CodeError(f'There are {len(parts)} names but {len(value)} values.', node.lineno)
                for part, item in zip(parts, list(value)):
                    part(scope, item)
            return unpack
        if isinstance(node, ast.Subscript) and not isinstance(node.slice, ast.Slice):
            holder, key = self.expression(node.value), self.expression(node.slice)
            return lambda scope, value: self.store(holder(scope), key(scope), value)
        raise CodeError('You cannot assign to this.', node.lineno)

    def do_Delete(self, node):
        parts = []
        for target in node.targets:
            if not isinstance(target, ast.Subscript) or isinstance(target.slice, ast.Slice):
                raise CodeError('del works only for one item of a list or dictionary here.', node.lineno)
            parts.append((self.expression(target.value), self.expression(target.slice)))

        def run(scope):
            for holder, key in parts:
                box, position = holder(scope), key(scope)
                if not isinstance(box, (list, dict)):
                    raise CodeError(f'You cannot remove items from {kind(box)}.')
                self.meter.weigh(position)
                if isinstance(box, list):
                    self.meter.pay(1+len(box)//64)
                del box[position]
        return run

    def do_If(self, node):
        test, body, other = self.expression(node.test), self.block(node.body), self.block(node.orelse)
        return lambda scope: body(scope) if test(scope) else other(scope)

    def do_While(self, node):
        test, body, other, pay = self.expression(node.test), self.block(node.body), self.block(node.orelse), self.meter.pay

        def run(scope):
            while test(scope):
                pay()
                try:
                    body(scope)
                except Break:
                    return
                except Continue:
                    continue
            other(scope)
        return run

    def do_For(self, node):
        target, values, body, other, pay = self.target(node.target), self.expression(node.iter), self.block(node.body), self.block(node.orelse), self.meter.pay

        def run(scope):
            for item in self.items(values(scope), live=True):
                pay()
                target(scope, item)
                try:
                    body(scope)
                except Break:
                    return
                except Continue:
                    continue
            other(scope)
        return run

    def items(self, value, live=False):
        if not isinstance(value, COLLECTION):
            raise CodeError(f'You cannot loop over {kind(value)}.'+(' Use range() to count.' if isinstance(value, int) else ''))
        if live and isinstance(value, (list, range, str, tuple)):
            return value
        self.meter.pay(1+len(value)//4)
        if live:
            size = len(value)
            return self.steady(value, size)
        return value

    def steady(self, value, size):
        for item in list(value):
            if len(value) != size:
                raise CodeError('You changed a dictionary or set while looping over it. Loop over list(...) instead.')
            yield item

    # Expressions -------------------------------------------------------------
    def expression(self, node):
        method = getattr(self, 'get_'+type(node).__name__, None)
        if method is None:
            raise CodeError('This kind of expression is not available here.', getattr(node, 'lineno', None))
        return method(node)

    def get_Constant(self, node):
        value = node.value
        if value is not None and type(value) not in (int, float, str, bool):
            raise CodeError('This kind of value is not available here.', node.lineno)
        fits(value)
        return lambda scope: value

    def get_Name(self, node):
        name, line = node.id, node.lineno

        def run(scope):
            if name in scope.names:
                return scope.names[name]
            return scope.get(name, line)
        return run

    def get_BinOp(self, node):
        left, right = self.expression(node.left), self.expression(node.right)
        if type(node.op).__name__ == 'MatMult':
            raise CodeError('@ is not available here.', node.lineno)
        op = binary(type(node.op).__name__, self.meter)
        return lambda scope: op(left(scope), right(scope))

    def get_UnaryOp(self, node):
        value, name = self.expression(node.operand), type(node.op).__name__
        if name == 'Not':
            return lambda scope: not value(scope)

        def run(scope):
            number = value(scope)
            if not isinstance(number, NUMBER) or (name == 'Invert' and isinstance(number, float)):
                raise CodeError(f'You cannot use this sign with {kind(number)}.', node.lineno)
            return -number if name == 'USub' else +number if name == 'UAdd' else ~int(number)
        return run

    def get_BoolOp(self, node):
        parts, stop = [self.expression(v) for v in node.values], isinstance(node.op, ast.Or)

        def run(scope):
            for part in parts:
                value = part(scope)
                if bool(value) is stop:
                    break
            return value
        return run

    def get_Compare(self, node):
        first = self.expression(node.left)
        rest = [(compare(type(op).__name__, self.meter), self.expression(value)) for op, value in zip(node.ops, node.comparators)]

        def run(scope):
            left = first(scope)
            for test, value in rest:
                right = value(scope)
                if not test(left, right):
                    return False
                left = right
            return True
        return run

    def get_IfExp(self, node):
        test, yes, no = self.expression(node.test), self.expression(node.body), self.expression(node.orelse)
        return lambda scope: yes(scope) if test(scope) else no(scope)

    def get_Lambda(self, node):
        names, defaults = self.parameters(node.args, node.lineno)
        body = self.expression(node.body)
        return lambda scope: Function('lambda', names, {k: v(scope) for k, v in defaults.items()}, body, scope, True)

    def many(self, node, build):
        parts = [(self.expression(n.value), True) if isinstance(n, ast.Starred) else (self.expression(n), False) for n in node.elts]
        meter = self.meter

        def run(scope):
            out = []
            for part, spread in parts:
                if spread:
                    out.extend(self.items(part(scope)))
                else:
                    out.append(part(scope))
            meter.pay(1+len(out)//4)
            return self.unique(out) if build is set else build(out)
        return run

    def unique(self, values):
        for value in values:
            self.hashed(value)
        return set(values)

    def hashed(self, key):
        """Only plain values can be dictionary keys or set items."""
        if isinstance(key, (list, dict, set)):
            raise CodeError(f'A {kind(key)} cannot be a dictionary key or a set item. Use a tuple or a string.')
        if isinstance(key, tuple):
            self.meter.weigh(key)
        return key

    def get_List(self, node):
        return self.many(node, list)

    def get_Tuple(self, node):
        return self.many(node, tuple)

    def get_Set(self, node):
        return self.many(node, set)

    def get_Dict(self, node):
        if any(key is None for key in node.keys):
            raise CodeError('** is not available here.', node.lineno)
        pairs = [(self.expression(k), self.expression(v)) for k, v in zip(node.keys, node.values)]

        def run(scope):
            self.meter.pay(1+len(pairs)//4)
            return {self.hashed(k(scope)): v(scope) for k, v in pairs}
        return run

    def comprehension(self, node, element):
        """Shared by list, set and dictionary comprehensions. Returns a flat list."""
        loops = [(self.target(g.target), self.expression(g.iter), [self.expression(t) for t in g.ifs]) for g in node.generators]
        pay = self.meter.pay

        def run(scope):
            inner, out = Scope(scope), []

            def walk(depth):
                if depth == len(loops):
                    out.append(element(inner))
                    return
                target, values, tests = loops[depth]
                for item in self.items(values(inner), live=True):
                    pay(2)
                    target(inner, item)
                    if all(test(inner) for test in tests):
                        walk(depth+1)
            walk(0)
            return out
        return run

    def get_ListComp(self, node):
        return self.comprehension(node, self.expression(node.elt))

    get_GeneratorExp = get_ListComp

    def get_SetComp(self, node):
        values = self.comprehension(node, self.expression(node.elt))
        return lambda scope: self.unique(values(scope))

    def get_DictComp(self, node):
        key, value = self.expression(node.key), self.expression(node.value)
        pairs = self.comprehension(node, lambda scope: (self.hashed(key(scope)), value(scope)))
        return lambda scope: dict(pairs(scope))

    def get_JoinedStr(self, node):
        parts = []
        for piece in node.values:
            if isinstance(piece, ast.Constant):
                parts.append(lambda scope, text=piece.value: text)
                continue
            if piece.conversion != -1:
                raise CodeError('Use a plain value inside an f-string here.', node.lineno)
            digits = None
            if piece.format_spec:
                spec = ''.join(p.value for p in piece.format_spec.values if isinstance(p, ast.Constant))
                if len(spec) != 3 or spec[0] != '.' or spec[1] not in '0123456789' or spec[2] != 'f':
                    raise CodeError('Only formats such as :.2f are available in an f-string here.', node.lineno)
                digits = int(spec[1])
            parts.append(lambda scope, value=self.expression(piece.value), digits=digits: self.text(value(scope), digits))

        def run(scope):
            out = ''.join(part(scope) for part in parts)
            self.meter.pay(1+len(out)//64)
            return out
        return run

    def text(self, value, digits=None):
        if digits is not None:
            if not isinstance(value, NUMBER):
                raise CodeError('This format needs a number.')
            return f'{float(value):.{digits}f}'
        self.meter.weigh(value)
        return show(value) if not isinstance(value, str) else value

    def get_Subscript(self, node):
        holder = self.expression(node.value)
        if isinstance(node.slice, ast.Slice):
            low, high, step = (self.expression(p) if p else None for p in (node.slice.lower, node.slice.upper, node.slice.step))

            def cut(scope):
                box = holder(scope)
                if not isinstance(box, (str, list, tuple, range)):
                    raise CodeError(f'You cannot slice {kind(box)}.', node.lineno)
                result = box[slice(*(p(scope) if p else None for p in (low, high, step)))]
                self.meter.pay(1+(len(result)//64 if isinstance(result, str) else 0 if isinstance(result, range) else len(result)//4))
                return result
            return cut
        key = self.expression(node.slice)
        return lambda scope: self.fetch(holder(scope), key(scope))

    def fetch(self, box, key):
        if isinstance(box, dict):
            return box[self.hashed(key)]
        if not isinstance(box, (str, list, tuple, range)):
            raise CodeError(f'You cannot use [ ] with {kind(box)}.')
        if not isinstance(key, int):
            raise CodeError(f'A position must be a whole number, not {kind(key)}.')
        return box[key]

    def store(self, box, key, value):
        if isinstance(box, dict):
            box[self.hashed(key)] = value
        elif isinstance(box, list):
            if not isinstance(key, int):
                raise CodeError(f'A position must be a whole number, not {kind(key)}.')
            box[key] = value
        else:
            raise CodeError(f'You cannot change an item inside {kind(box)}.'+(' Build a new string instead.' if isinstance(box, str) else ''))

    def get_Call(self, node):
        if any(isinstance(a, ast.Starred) for a in node.args) or any(k.arg is None for k in node.keywords):
            spread = [(self.expression(a.value), True) if isinstance(a, ast.Starred) else (self.expression(a), False) for a in node.args]
            if any(k.arg is None for k in node.keywords):
                raise CodeError('** is not available here.', node.lineno)
        else:
            spread = [(self.expression(a), False) for a in node.args]
        named = {k.arg: self.expression(k.value) for k in node.keywords}

        def values(scope):
            out = []
            for part, many in spread:
                if many:
                    out.extend(self.items(part(scope)))
                else:
                    out.append(part(scope))
            return out
        if isinstance(node.func, ast.Attribute):
            owner, name, line = self.expression(node.func.value), node.func.attr, node.lineno
            if not any(name in names for names in METHODS.values()):
                raise CodeError(f'.{name}() is not available here.', line)

            def use(scope):
                box = owner(scope)
                if name not in METHODS.get(type(box), ()):
                    raise CodeError(f'{kind(box)} has no .{name}() here.', line)
                return self.method(box, name, values(scope), {k: v(scope) for k, v in named.items()})
            return use
        function = self.expression(node.func)
        return lambda scope: self.invoke(function(scope), values(scope), {k: v(scope) for k, v in named.items()}, node.lineno)

    def method(self, box, name, values, named):
        meter = self.meter
        if name == 'sort':
            if values or set(named)-{'key', 'reverse'}:
                raise CodeError('sort() takes only key and reverse.')
            box[:] = self.ordered(box, **named)
            return None
        if named:
            raise CodeError(f'.{name}() does not take named values here.')
        for value in values:
            if isinstance(value, (Function, Builtin)):
                raise CodeError(f'.{name}() needs a value, not a function.')
        if name in ('append', 'get') or (name == 'pop' and not values):
            meter.pay()
        elif name == 'pop' and isinstance(box, list):
            meter.pay(1+len(box)//64)
        else:
            if not (isinstance(box, (dict, set)) and name in ('add', 'discard', 'remove', 'pop', 'setdefault')):
                meter.weigh(box)
            for value in values:
                meter.weigh(value)
        if isinstance(box, (dict, set)) and name in ('get', 'pop', 'setdefault', 'add', 'discard', 'remove') and values:
            self.hashed(values[0])
        if isinstance(box, set) and name in ('union', 'intersection', 'difference', 'symmetric_difference', 'update', 'issubset', 'issuperset'):
            values = [self.unique(list(self.items(v))) for v in values]
        if isinstance(box, dict) and name == 'update' and not (len(values) == 1 and isinstance(values[0], dict)):
            raise CodeError('.update() needs one dictionary here.')
        if name == 'extend' and values:
            values = [list(self.items(values[0])), *values[1:]]
        if name == 'replace' and len(values) >= 2 and all(isinstance(v, str) for v in values[:2]):
            size = len(box)+(len(box) if not values[0] else box.count(values[0]))*len(values[1])
            if size > 200_000:
                raise CodeError('This would make too much data.')
            meter.pay(size//64)
        if name == 'join' and values:
            values = [list(self.items(values[0]))]
            if not all(isinstance(v, str) for v in values[0]):
                raise CodeError('join() needs a list of strings. Turn each item into text with str() first.')
            if len(box)*len(values[0]) > 200_000:
                raise CodeError('This would make too much data.')
            meter.pay(1+len(box)*len(values[0])//64)
        result = getattr(box, name)(*values)
        if name in ('keys', 'values', 'items'):
            return list(result)
        if isinstance(result, (list, str)) and name != 'pop':
            meter.pay(1+len(result)//(4 if isinstance(result, list) else 64))
        return result

    # Built-in functions ------------------------------------------------------
    def ordered(self, values, key=None, reverse=False):
        values = list(self.items(values))
        keys = [self.invoke(key, [v], {}, None) for v in values] if key is not None else values
        self.meter.weigh(keys)
        self.meter.pay(len(values)//2)
        if any(isinstance(k, (set, Function, Builtin)) for k in keys):
            raise CodeError('These values cannot be put in order.')
        order = sorted(range(len(values)), key=keys.__getitem__, reverse=bool(reverse))
        return [values[i] for i in order]

    def builtins(self):
        meter, items = self.meter, self.items

        def flat(value):
            """A checked list of the items in one collection."""
            out = list(items(value))
            meter.weigh(out)
            return out

        def pick(chooser):
            def run(*values, **named):
                key, missing = named.get('key'), 'default' not in named
                found = flat(values[0]) if len(values) == 1 else list(values)
                if not found:
                    if missing:
                        raise CodeError(f'{chooser.__name__}() needs at least one value.')
                    return named['default']
                if key is None:
                    meter.weigh(found)
                    return chooser(found)
                keys = [self.invoke(key, [v], {}, None) for v in found]
                meter.weigh(keys)
                return found[chooser(range(len(found)), key=keys.__getitem__)]
            return run

        def number(value=0, base=10):
            if isinstance(value, str):
                if len(value) > 1000:
                    raise CodeError('This number is too long.')
                try:
                    return int(value, base) if base != 10 else int(value)
                except ValueError:
                    raise CodeError('int() needs text that is a whole number.') from None
            if not isinstance(value, NUMBER):
                raise CodeError(f'int() cannot read {kind(value)}.')
            return int(value)

        def real(value=0):
            if isinstance(value, str) and len(value) > 100 or not isinstance(value, (str, *NUMBER)):
                raise CodeError('float() needs a number.')
            return float(value)

        def size(value):
            if not isinstance(value, COLLECTION):
                raise CodeError(f'len() does not work with {kind(value)}.')
            return len(value)

        def add(values, start=0):
            total = start
            plus = binary('Add', meter)
            for value in flat(values):
                total = plus(total, value)
            return total

        def span(*values):
            if not values or not all(isinstance(v, int) for v in values):
                raise CodeError('range() needs whole numbers.')
            result = range(*values)
            try:
                len(result)
            except OverflowError:
                raise CodeError('This range is too long.') from None
            return result

        def write(*values, sep=' ', end='\n'):
            if not isinstance(sep, str) or not isinstance(end, str):
                raise CodeError('sep and end must be text.')
            line = sep.join(self.text(v) for v in values)+end
            meter.pay(1+len(line)//16)
            if meter.printed < PRINTED:
                meter.out.append(line[:PRINTED-meter.printed])
                meter.printed += len(line)

        def numbers(call, name):
            def run(*values):
                if not values or not all(isinstance(v, NUMBER) for v in values):
                    raise CodeError(f'{name}() needs numbers.')
                return fits(call(*values))
            return run

        def power(a, b, modulus=None):
            if modulus is None:
                return binary('Pow', meter)(a, b)
            if not all(isinstance(v, int) for v in (a, b, modulus)) or b < 0:
                raise CodeError('pow() with three values needs whole numbers.')
            meter.pay(1+b.bit_length()*(1+modulus.bit_length()//64))
            return pow(a, b, modulus)

        def group(build):
            def run(*values):
                if len(values) > 1:
                    raise CodeError('This needs one collection.')
                out = list(items(values[0])) if values else []
                meter.pay(1+len(out)//4)
                return self.unique(out) if build is set else build(out)
            return run

        def dictionary(value=()):
            if isinstance(value, dict):
                meter.pay(1+len(value)//4)
                return dict(value)
            pairs = list(items(value))
            if not all(isinstance(p, (list, tuple)) and len(p) == 2 for p in pairs):
                raise CodeError('dict() needs pairs.')
            meter.pay(1+len(pairs)//4)
            return {self.hashed(k): v for k, v in pairs}

        def letter(value):
            if not isinstance(value, str) or len(value) != 1:
                raise CodeError('ord() needs one character.')
            return ord(value)

        def character(value):
            if not isinstance(value, int) or not 0 <= value < 0xD800:
                raise CodeError('chr() needs a valid character number.')
            return chr(value)

        def pairs(*values):
            columns = [list(items(v)) for v in values]
            meter.pay(1+sum(map(len, columns))//2)
            return list(zip(*columns))

        def each(function, *values):
            rows = pairs(*values)
            return [self.invoke(function, list(row), {}, None) for row in rows]

        def keep(function, values):
            return [v for v in list(items(values)) if (v if function is None else self.invoke(function, [v], {}, None))]

        calls = dict(
            len=size, range=span, sum=add, min=pick(min), max=pick(max), sorted=self.ordered, int=number, float=real, print=write, pow=power,
            abs=numbers(abs, 'abs'), round=numbers(rounded, 'round'),
            divmod=numbers(divmod_checked, 'divmod'), str=lambda value='': self.text(value), bool=lambda value=False: bool(value),
            list=group(list), tuple=group(tuple), set=group(set), dict=dictionary, ord=letter, chr=character, zip=pairs, map=each, filter=keep,
            enumerate=lambda values, start=0: [(start+i, v) for i, v in enumerate(flat(values))], reversed=lambda values: flat(values)[::-1],
            any=lambda values: any(flat(values)), all=lambda values: all(flat(values)),
            bin=lambda value: bin(whole(value)), hex=lambda value: hex(whole(value)))
        named = dict(min=('key', 'default'), max=('key', 'default'), sorted=('key', 'reverse'), print=('sep', 'end'), enumerate=('start',), sum=('start',))
        return {name: Builtin(name, call, named.get(name, ())) for name, call in calls.items()}


def whole(value):
    if not isinstance(value, int):
        raise CodeError('This needs a whole number.')
    return value


def divmod_checked(a, b):
    return divmod(a, b)


def rounded(value, digits=None):
    if digits is not None and (not isinstance(digits, int) or abs(digits) > 15):
        raise CodeError('round() needs a small whole number of digits.')
    return round(value, digits)


def explain(error):
    text = str(error)
    if 'not supported between' in text:
        return 'These two kinds of value cannot be compared. Check that both are numbers or both are text.'
    if 'substring not found' in text or 'not in list' in text or 'not in tuple' in text:
        return 'That item was not found. Check with “in” first.'
    if 'argument' in text or 'expected' in text:
        return 'This function or method was given the wrong number or kind of values.'
    return 'This operation does not work with these values.'


def show(value, depth=0):
    """Our own display, so functions and deep nesting print safely."""
    if depth > 12:
        return '…'
    if isinstance(value, (Function, Builtin)):
        return f'<function {value.name}>'
    if isinstance(value, dict):
        return '{'+', '.join(f'{show(k, depth+1)}: {show(v, depth+1)}' for k, v in value.items())+'}'
    if isinstance(value, (list, tuple)):
        inside = ', '.join(show(v, depth+1) for v in value)
        return f'[{inside}]' if isinstance(value, list) else f'({inside}{"," if len(value) == 1 else ""})'
    if isinstance(value, set):
        return '{'+', '.join(show(v, depth+1) for v in value)+'}' if value else 'set()'
    return repr(value)


def run(source, name, arguments, steps=STEPS, seconds=SECONDS):
    """Call one student function. Returns value, output and a friendly error."""
    meter = Meter(steps, seconds)
    try:
        program = Program(source, meter)
        program.start()
        if name not in program.globals.names:
            raise CodeError(f'Keep the function name “{name}”, so the tests can call it.')
        value = program.call(name, arguments)
        meter.weigh(value)
        return dict(value=value, error=None, line=None, output=''.join(meter.out))
    except (Break, Continue, Return):
        return dict(value=None, error='break, continue or return is in the wrong place.', line=None, output=''.join(meter.out))
    except CodeError as error:
        return dict(value=None, error=error.message, line=error.line, output=''.join(meter.out))
    except RecursionError:
        return dict(value=None, error='This code is nested too deeply.', line=None, output=''.join(meter.out))
