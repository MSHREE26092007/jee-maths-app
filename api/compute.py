"""Private symbolic tutor called after ApexJEE has authenticated and rate-limited the student."""

from http.server import BaseHTTPRequestHandler
import hmac
import json
import math
import os
import re

import sympy as s
from sympy.integrals.manualintegrate import integral_steps, manualintegrate

x, y, z = s.symbols("x y z", real=True)
symbols = dict(x=x, y=y, z=z, pi=s.pi, e=s.E, i=s.I)
functions = {
    "sin": s.sin,
    "cos": s.cos,
    "tan": s.tan,
    "sec": s.sec,
    "cot": s.cot,
    "csc": s.csc,
    "asin": s.asin,
    "acos": s.acos,
    "atan": s.atan,
    "ln": s.log,
    "log": s.log,
    "sqrt": s.sqrt,
    "exp": s.exp,
    "abs": s.Abs,
}
TRIG = r"(sin|cos|tan|cot|csc|sec|ln|log|exp|sqrt)"


def require(condition):
    if not condition:
        raise ValueError("Unsupported input")


def clean(q):
    q = re.sub(
        r"[⁰¹²³⁴⁵⁶⁷⁸⁹]+",
        lambda m: "^" + m[0].translate(str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹", "0123456789")),
        q.lower(),
    )
    q = q.translate(
        str.maketrans(
            {
                "π": "pi",
                "→": "->",
                "−": "-",
                "–": "-",
                "∫": "integrate ",
                "∞": "infinity",
                "×": "*",
                "·": "*",
                "÷": "/",
                "≤": "<=",
                "≥": ">=",
                "²": "^2",
                "$": None,
            }
        )
    )
    q = re.sub(r"\\(left|right|,|;|!)", "", q)
    q = q.replace(r"\to", "->").replace(r"\pi", "pi").replace(r"\cdot", "*")
    q = re.sub(r"\\int\b|\\int(?=_)", "integrate ", q)
    q = re.sub(r"\\(lim|sin|cos|tan|cot|sec|ln|log|exp|sqrt)", r"\1", q)
    for _ in range(3):
        q = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"((\1)/(\2))", q)
    q = q.replace("{", "(").replace("}", ")").replace("**", "^")
    q = re.sub(r"\b(?:step by step|with steps|please|show (?:all )?steps)\b", "", q)
    q = re.sub(r"\s+", " ", q).strip(" .?:,")
    q = re.sub(
        r"^(?:(?:can you|could you|find|what is|calculate|determine|evaluate|compute|the|value of|simplify|solve for x|solve|give me)[: ]+)+",
        "",
        q,
    )
    return q.strip()


# Deliberately avoid eval, parse_expr and sympify on student text. Only build
# whitelisted SymPy objects, with limits checked before exponentiation.
class Formula:
    def __init__(self, text):
        require(0 < len(text) <= 150)
        text = re.sub(
            r"\b" + TRIG + r"\s*\^([2-6])\s*(x|\([^()]+\))", r"(\1(\3))^\2", text
        )
        text = re.sub(r"\b" + TRIG + r"\s*(\d*x|pi|\d+)\b", r"\1(\2)", text)
        text = re.sub(r"√\s*(\d+|x)", r"sqrt(\1)", text).replace("√(", "sqrt(")
        text = text.replace("°", "*pi/180").replace(" ", "")
        self.tokens = re.findall(
            r"\d+(?:\.\d+)?|" + "|".join(functions) + "|pi|[xyzei]|[()+*/^-]", text
        )
        require("".join(self.tokens) == text and 0 < len(self.tokens) <= 58)
        require(self.tokens.count("^") <= 4 and self.tokens.count("(") <= 12)
        self.i = 0

    def peek(self):
        return self.tokens[self.i] if self.i < len(self.tokens) else ""

    def take(self):
        t = self.peek()
        require(t)
        self.i += 1
        return t

    def expr(self, minimum=0, depth=0):
        require(depth <= 14)
        t = self.take()
        if t in ("+", "-"):
            left = self.expr(3, depth + 1) * (-1 if t == "-" else 1)
        elif t == "(":
            left = self.expr(0, depth + 1)
            require(self.take() == ")")
        elif t in functions:
            require(self.take() == "(")
            arg = self.expr(0, depth + 1)
            require(self.take() == ")" and s.count_ops(arg) <= 14)
            left = functions[t](arg)
        elif t in symbols:
            left = symbols[t]
        else:
            require(len(t) <= 7 and t[0].isdigit())
            left = s.Rational(t)
        while self.peek() and self.peek() != ")":
            op = self.peek()
            prec = {"+": 1, "-": 1, "*": 2, "/": 2, "^": 4}.get(op, 2)
            if prec < minimum:
                break
            if op in ("+", "-", "*", "/", "^"):
                self.take()
            else:
                require(not op[0].isdigit())
                op = "*"
            right = self.expr(prec + 1 if op != "^" else prec, depth + 1)
            if op == "^":
                require(
                    (right.is_Rational and abs(right.p) <= 16 and right.q <= 8)
                    or (left in (2, 3, 5, s.E, x) and right in (x, -x))
                )
                require(not left.is_Pow and s.count_ops(left) <= 9)
                left = left**right
            elif op == "/":
                require(right != 0)
                left /= right
            elif op == "*":
                left *= right
            elif op == "+":
                left += right
            else:
                left -= right
            require(s.count_ops(left) < 36)
        return left


def parse(text):
    parser = Formula(text)
    out = parser.expr()
    require(not parser.peek() and not out.has(s.zoo, s.nan, s.oo, -s.oo))
    require(all(abs(n) < 10**70 for n in out.atoms(s.Integer)))
    return out


def tex(expr):
    return s.latex(expr, inv_trig_style="power")


def m(expr):
    return "$" + (expr if isinstance(expr, str) else tex(expr)) + "$"


def lesson(concept, formula, steps, answer, topic="None"):
    require(
        2 <= len(steps) <= 10 and all(len(t) < 1600 for t in [formula, *steps, answer])
    )
    return dict(
        concept=concept,
        formula=formula,
        steps=steps,
        answer=answer,
        topic=topic,
        a=1,
        b=0,
        c=0,
    )


def scalar(text):
    n = parse(text)
    require(not n.free_symbols and n.is_real and abs(n) <= 100000)
    return n


def limits(q):
    q = re.sub(r"^(limit|lim)\s*(?:of\s+)?_?", "", q)
    q = re.sub(r"\bas\b|\bwhen\b", " ", q)
    match = re.search(
        r"\(?\s*x\s*(?:->|tends to|approaches|→)\s*(-?(?:infinity|pi|\d+(?:\.\d+)?)(?:/\d+)?)\s*\)?",
        q,
    )
    require(match)
    loc = match[1]
    a = {"infinity": s.oo, "-infinity": -s.oo}.get(loc)
    if a is None:
        a = scalar(loc)
    text = (q[: match.start()] + q[match.end() :]).strip(" ,:")
    # The closing parenthesis may belong to the expression before "as".
    f = parse(text)
    require(f.free_symbols == {x})
    left = s.limit(f, x, a, dir="-" if a != -s.oo else "+")
    right = left if a in (s.oo, -s.oo) else s.limit(f, x, a, dir="+")
    require(not any(r.has(s.Limit, s.AccumBounds, s.zoo, s.nan) for r in (left, right)))
    formula = m(r"\lim_{x\to " + tex(a) + "}" + tex(f))
    p, d = s.fraction(f)
    steps = []
    if a.is_finite and p.subs(x, a) == 0 and d.subs(x, a) == 0:
        steps.append(
            "Direct substitution gives $0/0$, so simplify before taking the limit."
        )
        reduced = s.cancel(f)
        if reduced != f and reduced.subs(x, a).is_finite:
            steps.append(
                "Factor and cancel the common factor away from the point. This leaves "
                + m(reduced)
                + "."
            )
        else:
            for _ in range(3):
                if not (p.subs(x, a) == 0 and d.subs(x, a) == 0):
                    break
                p, d = s.diff(p, x), s.diff(d, x)
                if d == 0:
                    break
                steps.append(
                    "Apply L’Hôpital’s rule to the indeterminate quotient. The new ratio is "
                    + m(p / d)
                    + "."
                )
    elif not a.is_finite:
        steps.append(
            "Replace $x$ by "
            + m(("1" if a == s.oo else "-1") + "/t")
            + " and let $t$ approach zero from the right."
        )
        t = s.Symbol("t", positive=True)
        steps.append(
            "After substitution, simplify to "
            + m(s.cancel(f.subs(x, (1 if a == s.oo else -1) / t)))
            + "."
        )
    else:
        steps.append(
            "Check the expression near " + m("x=" + tex(a)) + " from both sides."
        )
    if a.is_finite:
        steps.append(
            "The left-hand limit is "
            + m(left)
            + " and the right-hand limit is "
            + m(right)
            + "."
        )
    else:
        steps.append("The transformed expression approaches " + m(left) + ".")
    return lesson(
        "Find the limiting value.",
        formula,
        steps,
        m(left) if left == right else "The two-sided limit does not exist.",
        "Calculus",
    )


def integral(q):
    text = re.sub(
        r"^(?:integrate|integration|(?:in)?definite integral|integral|antiderivative)\s*(?:of )?",
        "",
        q,
    )
    text = re.sub(r"\s*d\s*x\b", "", text).strip()
    # Normalise both conventional bounds and plain English.
    text = re.sub(
        r"^_\s*(\([^()]+\)|-?\d+)\s*\^\s*(\([^()]+\)|-?\d+|pi)\s*",
        r"from \1 to \2 ",
        text,
    )
    bounds = re.search(
        r"\b(?:from|between)\s+(\([^()]+\)|[0-9pi./-]+)\s+(?:to|and)\s+(\([^()]+\)|[0-9pi./-]+)",
        text,
    )
    if bounds:
        a, b = scalar(bounds[1]), scalar(bounds[2])
        text = (text[: bounds.start()] + text[bounds.end() :]).strip()
    f = parse(text)
    require(f.free_symbols <= {x} and s.count_ops(f) < 21)
    require(not f.has(s.Abs) and all(abs(n) <= 10000 for n in f.atoms(s.Integer)))
    if bounds:
        domain = s.calculus.util.continuous_domain(f, x, s.S.Reals)
        require(s.Interval(s.Min(a, b), s.Max(a, b)).is_subset(domain))
    rule = integral_steps(f, x)
    F = manualintegrate(f, x)
    require(not F.has(s.Integral, s.Piecewise, s.zoo) and s.count_ops(F) < 78)
    require(s.simplify(s.trigsimp(s.diff(F, x) - f)) == 0)
    steps = []
    # Give the method used for this particular integrand.
    parts = next(
        (u for u in getattr(rule, "alternatives", [rule]) if hasattr(u, "dv")), None
    )
    if parts is not None:
        u, dv = parts.u, parts.dv
        v = manualintegrate(dv, x)
        steps.extend(
            [
                "Use integration by parts. Choose "
                + m("u=" + tex(u))
                + " and "
                + m("dv=" + tex(dv) + r"\,dx")
                + ".",
                "Then "
                + m("du=" + tex(s.diff(u, x)) + r"\,dx")
                + ", "
                + m("v=" + tex(v))
                + ". Substitute into "
                + m(r"uv-\int v\,du")
                + " to get "
                + m(tex(u * v) + r"-\int " + tex(v * s.diff(u, x)) + r"\,dx")
                + ".",
            ]
        )
    elif getattr(rule, "u_func", None) is not None:
        u = rule.u_func
        steps.append(
            "Substitute "
            + m("u=" + tex(u))
            + " so "
            + m("du=" + tex(s.diff(u, x)) + r"\,dx")
            + "."
        )
        steps.append(
            "Rewrite the integral in u, integrate, and replace u by " + m(u) + "."
        )
    elif f.is_Add:
        steps.append("Integrate the sum term by term using linearity.")
        for term in f.as_ordered_terms()[:4]:
            steps.append(
                m(r"\int " + tex(term) + r"\,dx=" + tex(manualintegrate(term, x)))
            )
    elif f.is_rational_function(x) and s.apart(f, x) != f:
        steps.append(
            "Resolve into partial fractions. The integrand becomes "
            + m(s.apart(f, x))
            + "."
        )
    else:
        steps.append("Look for a function whose derivative is " + m(f) + ".")
    steps.append("An antiderivative is " + m("F(x)=" + tex(F)) + ".")
    steps.append(
        "Differentiate to check. " + m("F'(x)=" + tex(s.simplify(s.diff(F, x)))) + "."
    )
    answer = tex(F) + "+C"
    if bounds:
        hi, lo = s.simplify(F.subs(x, b)), s.simplify(F.subs(x, a))
        require(hi.is_finite and lo.is_finite)
        steps.append(
            "Evaluate at both endpoints. "
            + m("F(" + tex(b) + ")=" + tex(hi))
            + " and "
            + m("F(" + tex(a) + ")=" + tex(lo))
            + "."
        )
        answer = tex(s.simplify(hi - lo))
    return lesson(
        "Integrate " + m(f) + ".",
        (
            m(r"\int_{" + tex(a) + "}^{" + tex(b) + r"} f(x)\,dx=F(b)-F(a)")
            if bounds
            else m(r"F'(x)=f(x)")
        ),
        steps,
        m(answer),
        "Calculus",
    )


def matrices(q):
    rows = re.findall(r"[\[(]\s*(-?\d{1,4}(?:\s*,\s*-?\d{1,4}){1,2})\s*[\])]", q)
    require(len(rows) in (2, 3))
    a = s.Matrix([[int(v) for v in r.split(",")] for r in rows])
    require(a.is_square and len(rows) == a.cols)
    d = a.det()
    cof = a.cofactor_matrix()
    first = [a[0, j] * cof[0, j] for j in range(a.cols)]
    steps = [
        "Read the matrix as " + m("A=" + tex(a)) + ".",
        "The first-row cofactors are " + m(cof.row(0)) + ".",
        "Multiply by their entries and add. "
        + m(r"\det A=" + "+".join("(" + tex(v) + ")" for v in first) + "=" + tex(d))
        + ".",
    ]
    if "inverse" in q or "invert" in q:
        rule = m(r"A^{-1}=\frac{\operatorname{adj}(A)}{\det A}")
        if d == 0:
            answer = "No inverse exists because the determinant vanishes."
        else:
            steps.append(
                "Transpose the cofactor matrix to obtain the adjugate " + m(cof.T) + "."
            )
            steps.append(
                "Divide each entry by "
                + m(d)
                + ". Multiplication by A gives the identity."
            )
            answer = m(a.inv())
    else:
        rule = m(r"\det A=\sum_j a_{1j}(-1)^{1+j}\det M_{1j}")
        answer = m(d)
    return lesson(
        "Use cofactor expansion along the first row.", rule, steps, answer, "Matrices"
    )


def systems(q):
    equations = re.split(r"[,;]|\band\b", q)
    require(2 <= len(equations) <= 3)
    fs = []
    for line in equations:
        l, r = line.split("=")
        fs.append(parse(l) - parse(r))
    vars = sorted(set().union(*(f.free_symbols for f in fs)), key=str)
    require(len(vars) == len(fs))
    A, b = s.linear_eq_to_matrix(fs, vars)
    require(A.det() != 0)
    aug = A.row_join(b)
    reduced, _ = aug.rref()
    answer = reduced.col(-1)
    require(A * answer == b)
    steps = [
        "Use the column order "
        + ", ".join(map(str, vars))
        + " to form "
        + m(aug)
        + ".",
        "Eliminate one variable at a time with row operations. Scaling each pivot to 1 gives "
        + m(reduced)
        + ".",
        "Read the last column and substitute the values in the original equations. The left sides give "
        + m(A * answer)
        + ".",
    ]
    return lesson(
        "Solve the simultaneous linear equations.",
        m(r"A\mathbf{x}=\mathbf{b}"),
        steps,
        m(r",\quad ".join(str(v) + "=" + tex(t) for v, t in zip(vars, answer))),
        "Matrices",
    )


def equation(q):
    q = re.sub(r"^(?:the )?(?:real )?(?:roots?|solutions?|zeros?) (?:of|to) ", "", q)
    q = re.sub(r" (?:for x|over the reals)$", "", q)
    interval = re.search(
        r"(?:\b(?:in|on|for)\s*(?:x\s*in\s*)?)([\[(])\s*([-\d/pi.]+)\s*,\s*([-\d/pi.]+)\s*([\])])$",
        q,
    )
    domain = s.S.Reals
    if interval:
        domain = s.Interval(
            scalar(interval[2]),
            scalar(interval[3]),
            left_open=interval[1] == "(",
            right_open=interval[4] == ")",
        )
        q = q[: interval.start()].strip()
    elif re.search(r"[,;]|\band\b", q):
        return systems(q)
    bits = re.split(r"(<=|>=|=|<|>)", q)
    require(len(bits) == 3)
    l, op, r = bits
    lhs, rhs = parse(l), parse(r)
    f = lhs - rhs
    require(f.free_symbols == {x})
    require(s.count_ops(f) < 23)
    assert_no_poles = s.denom(s.together(f))
    original = m(tex(lhs) + {"<=": r"\le ", ">=": r"\ge "}.get(op, op) + tex(rhs))
    factored = s.factor(f)
    steps = [
        "Move the right side to the left to get " + m(f) + ".",
        "Write this expression as " + m(factored) + ".",
    ]
    if op != "=":
        require(f.is_rational_function(x))
        rel = {"<": s.Lt, ">": s.Gt, "<=": s.Le, ">=": s.Ge}[op](f, 0)
        res = s.solve_univariate_inequality(rel, x, relational=False, domain=domain)
        roots = s.solveset(s.numer(s.together(f)), x, domain=s.S.Reals)
        steps.append(
            "Split the real line at numerator zeros "
            + m(roots)
            + " and at any poles. Never include a pole."
        )
        if isinstance(roots, s.FiniteSet) and assert_no_poles == 1:
            pts = sorted(roots)
            samples = (
                [pts[0] - 1]
                + [(a + b) / 2 for a, b in zip(pts, pts[1:])]
                + [pts[-1] + 1]
            )
            steps.append(
                "Test a point in each open interval. "
                + ", ".join(
                    m("f(" + tex(t) + ")=" + tex(f.subs(x, t))) for t in samples
                )
                + "."
            )
        steps.append(
            "Keep intervals with the requested sign. "
            + (
                "Include allowed zeros."
                if "=" in op
                else "Exclude zeros for a strict inequality."
            )
        )
        return lesson(
            "Solve " + original + " using a sign chart.",
            m("f(x)=" + tex(factored)),
            steps,
            m(r"x\in " + tex(res)),
        )
    if f.is_polynomial(x):
        require(s.degree(f, x) <= 6)
    roots = s.solveset(f, x, domain=domain)
    require(not roots.has(s.ConditionSet, s.RootOf))
    if f.has(s.sin, s.cos, s.tan):
        steps.append(
            "Use the unit circle to find the reference angles, then include the repeats allowed in "
            + m(domain)
            + "."
        )
    elif isinstance(factored, s.Mul):
        steps.append(
            "Apply the zero-product rule to the numerator. Exclude points where the denominator vanishes."
        )
    else:
        steps.append(
            "Keep real solutions in "
            + m(domain)
            + " that satisfy the original equality."
        )
    if isinstance(roots, s.FiniteSet):
        for t in list(roots)[:5]:
            a, b = lhs.subs(x, t), rhs.subs(x, t)
            require(a.is_finite and b.is_finite and s.simplify(a - b) == 0)
            steps.append(
                "Check "
                + m("x=" + tex(t))
                + ". Both sides equal "
                + m(s.simplify(a))
                + "."
            )
    return lesson(
        "Solve " + original + " over the real numbers.",
        m("f(x)=" + tex(factored)),
        steps,
        (
            m(r"x\in " + tex(roots))
            if roots != s.EmptySet
            else "No real solution in the specified domain."
        ),
    )


def sequences(q):
    a = re.search(r"(?:first term(?: is)?|a)\s*=?\s*(-?\d+)", q)
    d = re.search(
        r"(?:(?:common )?(?:difference|ratio)(?: is)?|\b[dr])\s*=?\s*(-?\d+)", q
    )
    n = re.search(
        r"\b(?:n\s*=\s*|first\s+)?(\d+)\s*(?:st|nd|rd|th)?\s*terms?\b|\bn\s*=\s*(\d+)",
        q,
    )
    series = re.search(r"(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)", q)
    require(n)
    count = int(n[1] or n[2])
    require(1 <= count <= 500)
    geo = bool(re.search(r"\bg\.?p\b|geometric", q))
    if series:
        v, w, t = map(s.Integer, series.groups())
        diff = w / v if geo else w - v
        require(t == (w * diff if geo else w + diff))
    else:
        require(a and d)
        v, diff = s.Integer(a[1]), s.Integer(d[1])
    require(abs(diff) <= 1000 and abs(v) <= 100000 and (not geo or count <= 60))
    total = "sum" in q
    term = v * diff ** (count - 1) if geo else v + (count - 1) * diff
    value = (
        (v * count if diff == 1 else v * (1 - diff**count) / (1 - diff))
        if geo
        else count * (v + term) / 2
    )
    rule = r"a_n=ar^{n-1}" if geo else "a_n=a+(n-1)d"
    if total:
        rule += (
            r",\ S_n=na"
            if geo and diff == 1
            else r",\ S_n=a(1-r^n)/(1-r)" if geo else r",\ S_n=n(a+a_n)/2"
        )
    steps = [
        "Start at "
        + m(v)
        + " with common "
        + ("ratio " if geo else "difference ")
        + m(diff)
        + ".",
        "There are "
        + str(count - 1)
        + " changes to reach term "
        + str(count)
        + ". This gives "
        + m("a_{" + str(count) + "}=" + tex(term))
        + ".",
    ]
    if total:
        steps.append(
            "Use the geometric sum formula."
            if geo
            else "Average the first and last terms, then multiply by "
            + str(count)
            + "."
        )
    return lesson(
        "Use the " + ("geometric" if geo else "arithmetic") + " progression.",
        m(rule),
        steps,
        m(value if total else term),
    )


def counting(q):
    choice = re.fullmatch(r"(\d+)\s*([cp])\s*(\d+)", q)
    if choice:
        n, k = int(choice[1]), int(choice[3])
        require(0 <= k <= n <= 150)
        ordered = choice[2] == "p"
        perm = math.perm(n, k)
        return lesson(
            "Count "
            + ("ordered arrangements." if ordered else "unordered selections."),
            m(
                r"P(n,r)=\frac{n!}{(n-r)!}"
                if ordered
                else r"\binom{n}{r}=\frac{n!}{r!(n-r)!}"
            ),
            [
                "Use " + str(k) + " distinct choices from " + str(n) + " objects.",
                "There are "
                + str(perm)
                + " ordered possibilities."
                + (
                    ""
                    if ordered
                    else " Divide by " + str(k) + "! because the order does not matter."
                ),
            ],
            m(str(perm if ordered else math.comb(n, k))),
            "Probability",
        )
    coef = re.search(
        r"coefficient of x(?:\s*\^\s*\(?(\d+)\)?)?\s+(?:in|of)\s+(?:the expansion of )?\((.+)\)\s*\^\s*\(?(\d+)\)?$",
        q,
    )
    if coef:
        k, n = int(coef[1] or 1), int(coef[3])
        require(0 <= k <= n <= 80)
        f = parse(coef[2])
        require(f.is_polynomial(x) and s.degree(f, x) == 1 and f.free_symbols == {x})
        a, b = f.subs(x, 0), f.diff(x)
        return lesson(
            "Collect the coefficient of " + m(x**k) + ".",
            m(r"[x^k](a+bx)^n=\binom nk a^{n-k}b^k"),
            [
                "Choose the variable term from "
                + str(k)
                + " out of "
                + str(n)
                + " brackets. This gives "
                + str(math.comb(n, k))
                + " choices.",
                "The other factors contribute "
                + m(a ** (n - k))
                + " and the variable coefficients contribute "
                + m(b**k)
                + ".",
            ],
            m(s.binomial(n, k) * a ** (n - k) * b**k),
        )
    words = "zero one two three four five six seven eight nine ten".split()
    q = re.sub(r"\b(" + "|".join(words) + r")\b", lambda m: str(words.index(m[0])), q)
    if "coin" in q and not re.search(r"biased|unfair|given|conditional|and|or\b", q):
        n = re.search(r"(\d+)\s+(?:times|(?:fair )?coins|tosses|flips)", q)
        k = re.search(r"(?:(exactly|at least|at most)\s+)?(\d+)\s+(heads?|tails?)", q)
        require(n and k)
        n, r = int(n[1]), int(k[2])
        require(0 <= r <= n <= 60)
        items = (
            range(r, n + 1)
            if k[1] == "at least"
            else range(r + 1) if k[1] == "at most" else [r]
        )
        good = sum(math.comb(n, j) for j in items)
        return lesson(
            "Assume independent fair coin tosses.",
            m(r"P(X=k)=\binom nk/2^n"),
            [
                "Each toss has two outcomes. There are "
                + m("2^{" + str(n) + "}=" + str(2**n))
                + " equally likely sequences.",
                "Choose the positions of "
                + k[3]
                + ". The allowed counts run from "
                + str(items[0])
                + " to "
                + str(items[-1])
                + ".",
                "Adding their binomial coefficients gives "
                + str(good)
                + " favourable sequences.",
            ],
            m(s.Rational(good, 2**n)),
            "Probability",
        )
    if (
        re.search(r"\b(?:dice|die)\b", q)
        and "sum" in q
        and re.search(r"\b2 (?:fair )?dice\b", q)
    ):
        goal = re.search(r"sum (?:of |is |equals |equal to |being )?(\d+)", q)
        require(goal and not re.search(r"given|biased|unfair|or |and ", q))
        pairs = [
            (a, b) for a in range(1, 7) for b in range(1, 7) if a + b == int(goal[1])
        ]
        return lesson(
            "Use two independent fair six-sided dice.",
            m(r"P(E)=\frac{|E|}{36}"),
            [
                "There are 6 choices for each die and 36 ordered outcomes.",
                "Pairs with sum "
                + goal[1]
                + " are "
                + (", ".join(map(str, pairs)) or "absent")
                + ".",
            ],
            m(s.Rational(len(pairs), 36)),
            "Probability",
        )
    raise ValueError()


def diagonals(q):
    shape = re.fullmatch(
        r"(?:number of diagonals (?:in|of)|how many diagonals (?:are there in|does|in)) "
        r"(?:an? |the )?(?:regular |convex )?"
        r"(?:([a-z]+)|(\d{1,5})[ -](?:gon|sided polygon)|polygon (?:with|of) (\d{1,5}) (?:sides|vertices))(?: have)?",
        q,
    )
    require(shape)
    names = "triangle quadrilateral pentagon hexagon heptagon octagon nonagon decagon hendecagon dodecagon".split()
    known = {name: n for n, name in enumerate(names, 3)}
    known.update(square=4, rectangle=4, rhombus=4, undecagon=11)
    n = known.get(shape[1], 0) if shape[1] else int(shape[2] or shape[3])
    require(n >= 3)
    return lesson(
        "A diagonal joins two non-adjacent vertices of a polygon.",
        m(r"D=\frac{n(n-3)}{2}"),
        [
            f"The polygon has {n} vertices. From one vertex, exclude itself and its two neighbours. This leaves "
            + m(f"{n}-3={n-3}")
            + " choices.",
            "Count these choices at every vertex to get "
            + m(rf"{n}\times {n-3}={n*(n-3)}")
            + ".",
            "Every diagonal was counted from both ends. Divide by two to get "
            + m(rf"\frac{{{n*(n-3)}}}{{2}}={n*(n-3)//2}")
            + ".",
        ],
        m(n * (n - 3) // 2),
    )


def word_problem(q):
    pair = re.fullmatch(
        r"(?:find )?(?:two|2) (positive )?(?:real )?numbers (?:have|with|whose)(?: a)? sum(?: of| is)? (-?\d{1,5}),? (?:and )?(?:a |their )?product(?: of| is)? (-?\d{1,5})(?:[.,]? (?:find|what are) (?:the |these |both )?(?:numbers|them))?",
        q,
    )
    if pair:
        total, product = int(pair[2]), int(pair[3])
        d = total**2 - 4 * product
        formula = m(r"t^2-St+P=0")
        t = s.Symbol("t")
        steps = [
            "If one number is $t$, the other is $S-t$. Their product gives "
            + m(f"t({total}-t)={product}")
            + ".",
            "Rearrange to get " + m(tex(t**2 - total * t + product) + "=0") + ".",
            "Calculate the discriminant " + m(r"D=S^2-4P=" + str(d)) + ".",
        ]
        if d < 0:
            steps.append("A negative discriminant rules out real roots.")
            answer = "There is no real pair."
        else:
            a, b = (total - s.sqrt(d)) / 2, (total + s.sqrt(d)) / 2
            steps.append(
                "Apply the quadratic formula "
                + m(r"t=\frac{S\pm\sqrt{D}}{2}")
                + " to get "
                + m(a)
                + " and "
                + m(b)
                + "."
            )
            if pair[1] and a <= 0:
                steps.append("The smaller root is not positive.")
                answer = "There is no positive pair."
            else:
                steps.append(
                    "Check the sum "
                    + m(s.simplify(a + b))
                    + " and product "
                    + m(s.simplify(a * b))
                    + " against the question."
                )
                answer = m(a) + " and " + m(b)
        return lesson(
            "Recover two numbers from their sum $S$ and product $P$.",
            formula,
            steps,
            answer,
        )

    bag = re.fullmatch(
        r"(?:an? )?(?:bag|box|urn) (?:has|contains) (\d{1,5}) ([a-z]+)(?: balls?)? and (\d{1,5}) ([a-z]+) balls?[.,]? (?:what is |find |calculate )?(?:the )?probability of (?:drawing|picking|selecting) (?:a |one |an )?([a-z]+) ball(?: at random)?",
        q,
    )
    if bag:
        counts = {bag[2]: int(bag[1]), bag[4]: int(bag[3])}
        target = bag[5]
        total = sum(counts.values())
        require(len(counts) == 2 and total > 0 and target in counts)
        hits = counts[target]
        return lesson(
            "One random draw gives every ball the same chance.",
            m(r"P(E)=\frac{\text{favourable outcomes}}{\text{total outcomes}}"),
            [
                "Count all the balls. " + m(f"{bag[1]}+{bag[3]}={total}") + ".",
                f"There are {hits} {target} balls, so {hits} outcomes are favourable.",
                "Divide the two counts and simplify "
                + m(rf"\frac{{{hits}}}{{{total}}}={tex(s.Rational(hits,total))}")
                + ".",
            ],
            m(s.Rational(hits, total)),
            "Probability",
        )
    raise ValueError()


def solve(question):
    require(isinstance(question, str) and 0 < len(question) <= 420)
    q = clean(question)
    require(0 < len(q) <= 320 and not re.search(r"\d{8}|[^\x20-\x7e√°]", q))
    if re.match(
        r"^(?:(?:two|2) (?:positive )?(?:real )?numbers |(?:an? )?(?:bag|box|urn) )", q
    ):
        return word_problem(q)
    if "diagonals" in q:
        return diagonals(q)
    if re.match(r"^(limit|lim)\b|^lim_", q):
        return limits(q)
    if re.match(
        r"^(integrate|integration|integral|antiderivative|(?:in)?definite integral)\b",
        q,
    ):
        return integral(q)
    if re.search(r"\b(determinant|det|inverse|invert)\b", q) and "," in q:
        return matrices(q)
    if re.search(
        r"\b[ag]\.?p\b|(?:arithmetic|geometric) (?:progression|sequence|series)", q
    ):
        return sequences(q)
    if re.search(r"coefficient of x|\d\s*[pc]\s*\d|\b(?:coin|coins|dice|die)\b", q):
        return counting(q)
    if re.match(r"^(prove|show|verify)", q):
        lhs, rhs = re.sub(r"^(?:prove|show|verify)(?: that)? ", "", q).split("=")
        l, r = parse(lhs), parse(rhs)
        diff = s.trigsimp(l - r)
        require(diff == 0 or s.simplify(diff) == 0)
        return lesson(
            "Check the identity wherever both sides are defined.",
            m(tex(l) + "=" + tex(r)),
            [
                "Subtract the right side from the left. The difference is "
                + m(l - r)
                + ".",
                (
                    "Reduce trigonometric squares using "
                    + m(r"\sin^2 x+\cos^2 x=1")
                    + " and collect like terms."
                    if l.has(s.sin, s.cos)
                    else "Expand products and collect matching terms."
                ),
                "The difference reduces to zero.",
            ],
            "The identity holds on the common domain.",
        )
    if re.search(r"[=<>]", q):
        return equation(q)
    if re.match(r"^(?:factor|factorise|factorize|expand)\b", q):
        op, src = q.split(" ", 1)
        f = parse(src)
        require(f.is_polynomial(x) and s.degree(f, x) <= 12 and f.free_symbols == {x})
        out = s.expand(f) if op == "expand" else s.factor(f)
        return lesson(
            "Rewrite the polynomial " + m(f) + ".",
            "Use the distributive law and collect like powers.",
            [
                "Arrange terms by degree. The highest power is "
                + str(s.degree(f, x))
                + ".",
                "Multiply out to check. The expanded form is " + m(s.expand(out)) + ".",
            ],
            m(out),
        )
    if re.fullmatch(r"(?:modulus|absolute value) of .+", q):
        val = parse(q.split(" of ", 1)[1])
        require(not val.free_symbols)
        return lesson(
            "Find the distance to the origin in the complex plane.",
            m(r"|a+bi|=\sqrt{a^2+b^2}"),
            [
                "The real and imaginary parts are "
                + m(s.re(val))
                + " and "
                + m(s.im(val))
                + ".",
                "The sum of their squares is "
                + m(s.expand_complex(val * s.conjugate(val)))
                + ".",
            ],
            m(s.Abs(val)),
        )
    raise ValueError()


def check_algebra(question, work, answer):
    """Compare bounded polynomial equations, independently of the tutor's explanation."""

    def polynomial(line):
        line = clean(line).replace(r"\quad", " ").strip()
        require(0 < len(line) < 110 and re.fullmatch(r"[-+ 0-9x^().=*]+", line))
        a, b = line.split("=")
        value = parse(a) - parse(b)
        require(value.is_polynomial(x) and s.degree(value, x) in [1, 2, 3, 4])
        return s.Poly(value, x).monic()

    report = []
    try:
        base = polynomial(question)
    except (ValueError, TypeError, IndexError):
        base = None
    if base:
        try:
            roots = []
            for field in answer.replace(r"\quad", "").split(","):
                match = re.fullmatch(
                    r"x\s*=\s*(-?\d+(?:\.\d+)?(?:/\d+)?)", clean(field)
                )
                require(match)
                roots.append(s.Rational(match[1]))
            if roots and all(base.eval(r) == 0 for r in roots):
                report.append(
                    "Checked each listed root by substitution in the original equation."
                )
            elif roots:
                report.append(
                    "Warning · A listed value fails substitution. Ask your teacher to review the answer."
                )
        except (ValueError, TypeError, ZeroDivisionError):
            pass

    def truth(line):
        line = clean(line).replace(r"\times", "*")
        require(len(line) < 110 and re.fullmatch(r"[-+ 0-9^().=*/]+", line))
        sides = line.split("=")
        require(2 <= len(sides) <= 4)
        return len(set(scalar(v) for v in sides)) == 1

    if work:
        for i, line in enumerate(work.splitlines()[:10], 1):
            if not line.strip():
                continue
            try:
                if base and "x" in clean(line):
                    same = base == polynomial(line)
                    if not same:
                        report.append(
                            f"Line {i} · The equation changed. Check signs, factors and operations on both sides before continuing."
                        )
                        break
                    report.append(
                        f"Line {i} · Equivalent after moving terms to one side and removing a constant factor."
                    )
                elif "=" in line:
                    report.append(
                        f"Line {i} · Arithmetic "
                        + (
                            "checks out."
                            if truth(line)
                            else "does not balance. Recalculate both sides."
                        )
                    )
                else:
                    a = clean(answer)
                    v = clean(line)
                    require(re.fullmatch(r"[-+ 0-9^().*/]+", a + v) and len(a + v) < 90)
                    report.append(
                        f"Line {i} · "
                        + (
                            "Matches the final value."
                            if scalar(a) == scalar(v)
                            else "Differs from the final value. Check your working below."
                        )
                    )
            except Exception:
                report.append(
                    f"Line {i} · Could not check this notation. Compare with the worked solution."
                )
    if not report and not work:
        try:
            if truth(clean(question) + "=" + clean(answer)):
                report.append(
                    "The arithmetic result matches an independent calculation."
                )
        except Exception:
            pass
    return {"review": report}


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        key = os.getenv("TUTOR_COMPUTE_KEY")
        if not key or not hmac.compare_digest(
            self.headers.get("Authorization", ""), "Bearer " + key
        ):
            self.send_error(403)
            return
        try:
            size = int(self.headers.get("Content-Length", 0))
            require(0 < size <= 12000)
            data = json.loads(self.rfile.read(size))
            if data.get("audit"):
                require(
                    len(data["question"]) <= 420
                    and len(data["work"]) <= 1600
                    and len(data["answer"]) <= 1600
                )
                result = check_algebra(data["question"], data["work"], data["answer"])
            else:
                result = solve(data["question"])
        except Exception:
            # Unsupported notation or an undecidable result must never become an answer.
            result = None
        content = json.dumps(result).encode()
        self.send_response(200 if result else 422)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)
