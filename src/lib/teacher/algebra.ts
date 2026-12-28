import { parse, derivative, type MathNode } from "mathjs";
import type { Lesson } from "../tutor";

export function worked(
  concept: string,
  formula: string,
  steps: string[],
  answer: string,
  topic = "None",
): Lesson {
  return { concept, formula, steps, answer, topic, a: 1, b: 0, c: 0 };
}
const math = (s: string) => "$" + s + "$";
const fmt = (x: number) => String(+x.toPrecision(10));
function ratio(n: number, d: number) {
  if (!d) throw Error("Division by zero");
  if (d < 0) return ratio(-n, -d);
  if (Number.isInteger(n) && Number.isInteger(d)) {
    let a = Math.abs(n),
      b = d;
    while (b) [a, b] = [b, a % b];
    if (a !== d)
      return (
        (n < 0 ? "-" : "") + "\\frac{" + Math.abs(n / a) + "}{" + d / a + "}"
      );
  }
  return fmt(n / d);
}

// Only inspect small expression trees. No assignments, arbitrary calls,
// property access, user functions or evaluation of the source text.
const unary: Record<string, (n: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log,
  sqrt: Math.sqrt,
  exp: Math.exp,
};
function expression(src: string) {
  if (
    !src ||
    src.length > 96 ||
    !/^[\d.xa-z()+*/^ -]+$/.test(src) ||
    /\d{8}|[a-z]{5}|\d[eE]\d|\*\*/.test(src)
  )
    throw Error();
  const tree = parse(src);
  let size = 0,
    powers = 0,
    functions = 0;
  tree.traverse((node: any, path, parent) => {
    if (++size > 36) throw Error();
    if (node.isConstantNode && Number.isFinite(node.value) && node.value <= 1e6)
      return;
    if (
      node.isSymbolNode &&
      (["x", "e", "pi"].includes(node.name) ||
        (path === "fn" && parent?.type === "FunctionNode"))
    )
      return;
    if (
      node.isFunctionNode &&
      Object.hasOwn(unary, node.name) &&
      node.args.length === 1 &&
      ++functions <= 4
    )
      return;
    if (node.isParenthesisNode) return;
    if (node.isOperatorNode && ["+", "-", "*", "/", "^"].includes(node.op)) {
      if (node.op === "^") {
        const exponent = node.args[1];
        if (
          ++powers > 5 ||
          !(
            (exponent.isConstantNode &&
              Number.isInteger(exponent.value) &&
              exponent.value <= 12) ||
            (node.args[0].name === "e" && exponent.name === "x")
          )
        )
          throw Error();
        if (
          node.args[0].filter((n) => n.type === "OperatorNode" && n.op === "^")
            .length
        )
          throw Error();
      }
      return;
    }
    throw Error();
  });
  return tree;
}
function value(node: any, x: number): number {
  if (node.isParenthesisNode) return value(node.content, x);
  if (node.isConstantNode) return node.value;
  if (node.isSymbolNode)
    return node.name === "x" ? x : node.name === "pi" ? Math.PI : Math.E;
  const [a, b] = node.args.map((n) => value(n, x));
  const result = node.isFunctionNode
    ? unary[node.name](a)
    : node.op === "+"
      ? a + (b ?? 0)
      : node.op === "-"
        ? b === undefined
          ? -a
          : a - b
        : node.op === "*"
          ? a * b
          : node.op === "/"
            ? a / b
            : node.op === "^"
              ? a ** b
              : NaN;
  if (!Number.isFinite(result) || Math.abs(result) > 1e12) throw Error();
  return result;
}

// Expand an integer polynomial in ascending powers. Reject overflows and
// non-polynomial inputs instead of inferring coefficients from samples.
type Poly = number[];
function checked(p: Poly) {
  while (p.length > 1 && p.at(-1) === 0) p.pop();
  if (
    p.length > 13 ||
    p.some((v) => !Number.isSafeInteger(v) || Math.abs(v) > 1e7)
  )
    throw Error();
  return p;
}
function product(a: Poly, b: Poly) {
  const p = Array(a.length + b.length - 1).fill(0);
  a.forEach((x, i) => b.forEach((y, j) => (p[i + j] += x * y)));
  return checked(p);
}
function expand(node: any): Poly {
  if (node.isParenthesisNode) return expand(node.content);
  if (node.isConstantNode) return checked([node.value]);
  if (node.isSymbolNode && node.name === "x") return [0, 1];
  if (!node.isOperatorNode) throw Error();
  const [a, b] = node.args.map(expand) as Poly[];
  if (node.op === "*") return product(a, b);
  if (node.op === "^" && b.length === 1) {
    let out = [1];
    for (let i = 0; i < b[0]; i++) out = product(out, a);
    return out;
  }
  if (node.op === "/" && b.length === 1) return checked(a.map((v) => v / b[0]));
  if (node.op === "+" || node.op === "-") {
    if (!b) return node.op === "+" ? a : a.map((v) => -v);
    return checked(
      Array.from(
        { length: Math.max(a.length, b.length) },
        (_, i) => (a[i] || 0) + (node.op === "+" ? 1 : -1) * (b[i] || 0),
      ),
    );
  }
  throw Error();
}
function polynomial(p: Poly, integral = false) {
  return (
    p
      .map((n, i) => {
        if (!n) return "";
        const k = i + (integral ? 1 : 0);
        const coeff = ratio(Math.abs(n), integral ? k : 1);
        return (
          (n < 0 ? "-" : "+") +
          (k && coeff === "1" ? "" : coeff) +
          (k ? "x" + (k > 1 ? "^{" + k + "}" : "") : "")
        );
      })
      .reverse()
      .join("")
      .replace(/^\+/, "") || "0"
  );
}
const tex = (n: MathNode) =>
  n.toTex({ parenthesis: "auto" }).replace(/\\cdot\s* x/g, "x");
function roots(tree: MathNode, method: string) {
  const p = expand(tree);
  if (p.length > 3) return;
  const [c, b = 0, a = 0] = p;
  const steps = [
    "Collect all terms on one side to get " + math(polynomial(p) + "=0") + ".",
  ];
  if (!a) {
    if (!b)
      return worked(
        "Check whether the equation is an identity.",
        "$0x+c=0$",
        steps,
        c ? "No solution." : "Every real x is a solution.",
      );
    steps.push(
      "Move the constant to the right to get " +
        math(b + "x=" + -c) +
        ". Divide both sides by " +
        b +
        ".",
    );
    return worked(
      "Undo addition before dividing by the coefficient of x.",
      "$bx+c=0\\Rightarrow x=-c/b$",
      steps,
      math("x=" + ratio(-c, b)),
    );
  }
  const d = b * b - 4 * a * c;
  const r = Math.sqrt(Math.abs(d));
  steps.push(
    math("a=" + a + ",\\ b=" + b + ",\\ c=" + c) +
      ". The discriminant is " +
      math("D=(" + b + ")^2-4(" + a + ")(" + c + ")=" + d) +
      ".",
  );
  let answer = math(
    "x=\\frac{" +
      -b +
      "\\pm " +
      (d < 0 ? "i" : "") +
      "\\sqrt{" +
      Math.abs(d) +
      "}}{" +
      2 * a +
      "}",
  );
  if (Number.isInteger(r) && d >= 0)
    answer = math(
      "x=" +
        ratio(-b - r, 2 * a) +
        (d ? ",\\quad x=" + ratio(-b + r, 2 * a) : ""),
    );
  steps.push(
    d < 0
      ? "The discriminant is negative, so there are no real roots. Use $i^2=-1$."
      : d
        ? "The positive discriminant gives two real roots. Use both signs of the square root."
        : "The square root vanishes, giving one repeated root.",
  );
  if (method === "discriminant") answer = math("D=" + d);
  return worked(
    "Use the quadratic formula to solve " + math(polynomial(p) + "=0") + ".",
    "$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$",
    steps,
    answer,
  );
}

function calculus(
  tree: MathNode,
  integrate: boolean,
  at: number | undefined,
  bounds: number[] | null,
) {
  let p: Poly;
  try {
    p = expand(tree);
  } catch {}
  const src = p ? polynomial(p) : tex(tree);
  let lesson: Lesson;
  if (integrate) {
    const basic: Record<string, string> = {
      "sin(x)": "-\\cos x",
      "cos(x)": "\\sin x",
      "exp(x)": "e^x",
      "e^x": "e^x",
      "1/x": "\\ln|x|",
    };
    const F = p
      ? polynomial(p, true)
      : basic[tree.toString().replace(/\s/g, "")];
    if (!F || (!p && bounds)) return;
    const steps = [
      p
        ? "Raise each power by one and divide its coefficient by that new power."
        : "Choose a function whose derivative is the integrand.",
      "An antiderivative is " + math("F(x)=" + F) + ".",
    ];
    let answer = math(F + "+C");
    if (bounds) {
      const [a, b] = bounds;
      const delta = p.map((c, i) => c * (b ** (i + 1) - a ** (i + 1)));
      if (delta.some((x) => !Number.isSafeInteger(x) || Math.abs(x) > 1e10))
        return;
      const denominator = p.reduce((v, _, i) => v * (i + 1), 1);
      const numerator = delta.reduce(
        (v, x, i) => v + x * (denominator / (i + 1)),
        0,
      );
      if (!Number.isSafeInteger(numerator)) return;
      steps.push(
        "Subtract the lower endpoint from the upper endpoint using " +
          math("F(" + b + ")-F(" + a + ")") +
          ".",
      );
      answer = math(ratio(numerator, denominator));
    } else steps.push("Include a constant because its derivative is zero.");
    lesson = worked(
      "Find an antiderivative of " + math(src) + ".",
      p
        ? "$\\int x^n\\,dx=\\frac{x^{n+1}}{n+1}+C\\quad(n\\ne-1)$"
        : "$F'(x)=f(x)$",
      steps,
      answer,
    );
  } else {
    const d = p ? checked(p.slice(1).map((v, i) => v * (i + 1))) : null;
    const derived = p ? null : derivative(tree, "x");
    const result = p ? polynomial(d) : tex(derived);
    let formula = "$\\frac{d}{dx}x^n=nx^{n-1}$";
    const steps: string[] = [];
    if (p) {
      p.forEach((n, i) => {
        if (!n || steps.length >= 8) return;
        const term = polynomial([...Array(i).fill(0), n]);
        steps.push(
          i
            ? "Apply the power rule to " +
                math(term) +
                " to get " +
                math(polynomial([...Array(i - 1).fill(0), n * i])) +
                "."
            : "The constant " + math(term) + " has derivative zero.",
        );
      });
    } else {
      const op = (tree as any).op;
      formula =
        op === "*"
          ? "$(uv)'=u'v+uv'$"
          : op === "/"
            ? "$(u/v)'=(u'v-uv')/v^2$"
            : "$[f(g(x))]'=f'(g(x))g'(x)$";
      steps.push(
        "Differentiate each part, keeping the inner derivative for nested functions. Use radians for trigonometry.",
      );
      if (op === "*" || op === "/") {
        const [u, v] = (tree as any).args;
        steps.push(
          "Here " +
            math(
              "u'=" +
                tex(derivative(u, "x")) +
                ",\\quad v'=" +
                tex(derivative(v, "x")),
            ) +
            ".",
        );
      }
    }
    steps.push("Combining terms gives " + math("f'(x)=" + result) + ".");
    let answer = math("f'(x)=" + result);
    if (at !== undefined) {
      value(tree, at);
      const n = p ? d.reduceRight((v, c) => v * at + c, 0) : value(derived, at);
      if (!Number.isFinite(n) || Math.abs(n) > 1e12) return;
      steps.push(
        "The slope at a point comes from the derivative. Substitute " +
          math("x=" + at) +
          " into " +
          math(result) +
          ".",
      );
      answer = math(
        "f'(" + at + ")" + (Number.isInteger(n) ? "=" : "\\approx ") + fmt(n),
      );
    }
    lesson = worked(
      "Find the slope of " + math("f(x)=" + src) + ".",
      formula,
      steps,
      answer,
    );
  }
  if (p && p.length <= 3 && p.every((n) => Math.abs(n) <= 10)) {
    const [c, b = 0, a = 0] = p;
    Object.assign(lesson, {
      a,
      b,
      c,
      topic: integrate ? "Integration" : "Differentiation",
    });
  } else lesson.topic = "Calculus";
  return lesson;
}

export function normalize(q: string) {
  return q
    .toLowerCase()
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (s) => "^" + s.normalize("NFKC"))
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/[?$]/g, "")
    .replace(/[.]\s*$/, "")
    .replace(/\s+/g, " ")
    .trim();
}
export function algebra(question: string): Lesson | undefined {
  const q = normalize(question);
  if (q.length > 300 || /[!]|\bwhy\b|[0-9]\s*,\s*[0-9]/.test(q)) return;
  const integrate = /integrat|integral|antiderivative|∫/.test(q);
  const differentiate =
    !integrate &&
    /differentiat|derivative|d\s*\/\s*dx|slope|gradient|dy\/dx/.test(q);
  if (/second derivative|partial derivative|twice|differentiability/.test(q))
    return;
  const point = q.match(/\b(?:at|when|for)\s*(?:x\s*=\s*)?(-?\d+(?:\.\d+)?)$/);
  const range = q.match(/\b(?:from|between)\s*(-?\d+)\s*(?:to|and)\s*(-?\d+)/);
  const bounds = range ? [+range[1], +range[2]] : null;
  if (
    (integrate && point) ||
    (!integrate && range) ||
    (point && !Number.isFinite(+point[1]))
  )
    return;
  let src = q
    .replace(/\bfor x$/, "")
    .replace(/^solve for x[ :,]+/, "")
    .replace(point?.[0] || "", "")
    .replace(range?.[0] || "", "")
    .replace(/\\(sin|cos|tan|ln|sqrt)/g, "$1")
    .replace(
      /(?:\b(?:please|find|what|is|the|of|for|calculate|compute|evaluate|solve|equation|quadratic|linear|roots?|real|values?|numerical|differentiate|differentiation|derivative|slope|gradient|integrate|integral|antiderivative|definite|indefinite|function|with respect to x|wrt x|step by step|show steps|and|discriminant|to|equal)\b|∫|d\s*\/\s*dx|dy\/dx|[,;:])/g,
      " ",
    )
    .replace(/\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/, "")
    .replace(/\s*d\s*x\s*$/, "")
    .trim()
    .replace(/\bln\b/g, "log")
    .replace(/\b(sin|cos|tan|log|exp|sqrt)\s*(x|\d+)\b/g, "$1($2)")
    .replace(/\{\s*(\d+)\s*\}/g, "$1");
  if (!src) return;
  try {
    if (integrate || differentiate)
      return calculus(
        expression(src),
        integrate,
        point ? +point[1] : undefined,
        bounds,
      );
    const sides = src.split("=");
    if (sides.length > 2) return;
    if (
      sides.length === 2 ||
      (/\b(roots?|solve|discriminant)\b/.test(q) && src.includes("x"))
    ) {
      const eq =
        sides.length === 2 ? "(" + sides[0] + ")-(" + sides[1] + ")" : src;
      return roots(
        expression(eq),
        q.includes("discriminant") ? "discriminant" : "solve",
      );
    }
    const tree = expression(src);
    if (
      tree.filter((n: any) => n.isSymbolNode && n.name === "x").length &&
      !point
    )
      return;
    const result = value(tree, point ? +point[1] : 0);
    return worked(
      "Evaluate " + math(tex(tree)) + ".",
      "Use parentheses first, then powers, products and sums.",
      [
        point
          ? "Substitute " + math("x=" + point[1]) + " before simplifying."
          : "Work from the innermost operation outwards. Trigonometric inputs are in radians.",
      ],
      math((Number.isInteger(result) ? "" : "\\approx ") + fmt(result)),
    );
  } catch {
    return;
  }
}
