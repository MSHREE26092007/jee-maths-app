import { applications } from "./applications";
// Class, chapter, coverage, recall question, rule and one parameterised application.
// Use a different ID space from the original six-chapter bank.
type Unit = [
  number,
  string,
  string,
  string,
  string,
  (a: number, b: number) => [string, number, string],
];
export const syllabus: Unit[] = [
  [
    11,
    "Sets",
    "Subsets, Venn diagrams, operations, power sets",
    "How do you count a union?",
    "|A ∪ B| = |A| + |B| − |A ∩ B|",
    (a, b) => [
      "Two sets have " +
        (a + b) +
        " and " +
        (a + 2 * b) +
        " elements with " +
        a +
        " in common. How many elements in their union?",
      a + 3 * b,
      "Add both sizes and subtract the overlap once.",
    ],
  ],
  [
    11,
    "Relations & functions",
    "Cartesian products, domain, range, inverse and composition",
    "How many ordered pairs are in a Cartesian product?",
    "|A × B| = |A| · |B|",
    (a, b) => [
      "A and B contain " +
        a +
        " and " +
        b +
        " elements respectively. Count ordered pairs in A × B.",
      a * b,
      "Each element of A pairs with every element of B.",
    ],
  ],
  [
    11,
    "Trigonometry",
    "Angles, identities, equations, triangles, periodicity",
    "How do you express the cosine of a double angle?",
    "cos(2x) = 1 − 2sin²(x)",
    (a, b) => [
      "For $0\\le x<2\\pi$, how many solutions does $\\cos(" +
        a +
        "x)=0$ have?",
      2 * a,
      "Each of " + a + " complete periods contains two zeros.",
    ],
  ],
  [
    11,
    "Complex numbers",
    "Argand plane, polar form, conjugates, roots of unity",
    "What is the squared modulus of a complex number?",
    "|x + iy|² = x² + y²",
    (a, b) => [
      "Find the squared modulus of " + a + " + " + b + "i.",
      a * a + b * b,
      "Multiply by the conjugate to get " + a * a + " + " + b * b + ".",
    ],
  ],
  [
    11,
    "Quadratics",
    "Roots, discriminant, signs and parameter ranges",
    "How do roots relate to coefficients?",
    "For ax² + bx + c, sum = −b/a and product = c/a",
    (a, b) => [
      "The roots of $x^2-" +
        (a + b) +
        "x+" +
        a * b +
        "=0$ are p and q. Evaluate $p^2+q^2$.",
      a * a + b * b,
      "Use the square of the sum minus twice the product.",
    ],
  ],
  [
    11,
    "Inequalities",
    "Linear inequalities, intervals, absolute values and AM–GM",
    "What is the arithmetic–geometric mean bound?",
    "x + y ≥ 2√(xy) for x,y ≥ 0",
    (a, b) => [
      "For positive x, find the minimum of $x+" + a * a + "/x$.",
      2 * a,
      "Apply AM–GM. Equality holds at x = " + a + ".",
    ],
  ],
  [
    11,
    "Permutations & combinations",
    "Counting, arrangements, selection, repetition",
    "How many unordered pairs are there?",
    "nC2 = n(n − 1)/2",
    (a, b) => [
      "Choose a team of two from " +
        (a + b) +
        " distinct students. Count the teams.",
      ((a + b) * (a + b - 1)) / 2,
      "Count ordered pairs and divide by two.",
    ],
  ],
  [
    11,
    "Binomial theorem",
    "Expansion, general term, middle terms and coefficients",
    "How is a term in a binomial expansion selected?",
    "Tᵣ₊₁ = nCr · xⁿ⁻ʳ · yʳ",
    (a, b) => [
      "Find the coefficient of $x^2$ in $(1+" + b + "x)^{" + a + "}$.",
      (a * (a - 1) * b * b) / 2,
      "Choose two factors for x and multiply by " + b + "².",
    ],
  ],
  [
    11,
    "Sequences & series",
    "AP, GP, means, sums, telescoping and infinite series",
    "How do you add the first n terms of an AP?",
    "Sₙ = n[2a + (n − 1)d]/2",
    (a, b) => [
      "Sum the first " +
        a +
        " terms of the arithmetic progression " +
        b +
        ", " +
        (b + 3) +
        ", " +
        (b + 6) +
        ", …",
      (a * (2 * b + 3 * (a - 1))) / 2,
      "Use first term " + b + " and common difference 3.",
    ],
  ],
  [
    11,
    "Straight lines",
    "Slopes, intercepts, angles, families and distance",
    "How far is a point from a line?",
    "d = |Ax + By + C| / √(A² + B²)",
    (a, b) => [
      "Find 5 times the distance of (" + a + ", " + b + ") from 3x + 4y = 0.",
      3 * a + 4 * b,
      "The normal has length 5, which cancels the multiplier.",
    ],
  ],
  [
    11,
    "Circles",
    "Standard form, chord, tangents, normals and intersections",
    "How can you calculate a chord length?",
    "L = 2√(r² − d²)",
    (a, b) => [
      "A circle of radius " +
        5 * a +
        " has a chord at distance " +
        3 * a +
        " from the centre. Find the chord length.",
      8 * a,
      "The half-chord is " + 4 * a + " by Pythagoras. Double it.",
    ],
  ],
  [
    11,
    "Parabola",
    "Focus, directrix, latus rectum, parametrisation and tangent",
    "What is the focus of y² = 4ax?",
    "Focus (a, 0), directrix x = −a",
    (a, b) => [
      "Find the distance from the focus of $y^2=" +
        4 * a +
        "x$ to its directrix.",
      2 * a,
      "Compare with the standard form. The separation is 2a.",
    ],
  ],
  [
    11,
    "Ellipse",
    "Foci, eccentricity, axes, tangents and area",
    "How are the axes related to the focal distance?",
    "c² = a² − b²",
    (a, b) => [
      "An ellipse has semi-axes " +
        (a + b) +
        " and " +
        b +
        ". Find the squared distance between its foci.",
      4 * ((a + b) ** 2 - b * b),
      "The two foci are 2c apart. Square that distance.",
    ],
  ],
  [
    11,
    "Hyperbola",
    "Conjugate axis, asymptotes, eccentricity, rectangular hyperbola",
    "What is the focal relation for a hyperbola?",
    "c² = a² + b²",
    (a, b) => [
      "For $x^2/" +
        a * a +
        "-y^2/" +
        b * b +
        "=1$, find the squared distance from the centre to a focus.",
      a * a + b * b,
      "Add the denominators in standard form.",
    ],
  ],
  [
    11,
    "Limits",
    "Standard limits, one-sided limits, algebraic simplification",
    "What is the standard sine limit in radians?",
    "lim sin(t)/t = 1 as t → 0",
    (a, b) => [
      "Evaluate $\\lim_{x\\to0}\\frac{\\sin(" + a + "x)}{x}$ in radians.",
      a,
      "Introduce " + a + "x in the denominator and multiply by " + a + ".",
    ],
  ],
  [
    11,
    "Statistics",
    "Mean, median, mode, mean deviation, variance, standard deviation",
    "How does scaling change variance?",
    "Var(aX + b) = a² Var(X)",
    (a, b) => [
      "The variance of X is " + b + ". Find the variance of " + a + "X + 5.",
      a * a * b,
      "Ignore the translation and multiply by the square of the scale.",
    ],
  ],
  [
    11,
    "Probability",
    "Sample spaces, events, addition rule and complements",
    "How do you find a complementary probability?",
    "P(not A) = 1 − P(A)",
    (a, b) => [
      "From " +
        a +
        " red and " +
        b +
        " blue balls draw one uniformly. Find " +
        (a + b) +
        " times the chance of blue.",
      b,
      "Divide the blue count by the total and cancel the multiplier.",
    ],
  ],
  [
    12,
    "Functions & inverses",
    "One-one, onto, binary operations, composite and inverse functions",
    "How do you invert a linear function?",
    "f⁻¹(y) = (y − b)/a when a ≠ 0",
    (a, b) => [
      "If f(x) = " +
        a +
        "x + " +
        b +
        ", find the inverse function at " +
        (a * b + b) +
        ".",
      b,
      "Subtract " + b + " then divide by " + a + ".",
    ],
  ],
  [
    12,
    "Inverse trigonometry",
    "Principal values, domains, ranges and identities",
    "Which principal values are complementary?",
    "arcsin x + arccos x = π/2 for |x| ≤ 1",
    (a, b) => [
      "Evaluate $(" +
        2 * a +
        "/\\pi)(\\arcsin(1/" +
        b +
        ")+\\arccos(1/" +
        b +
        "))$.",
      a,
      "The sum is π/2, which cancels with 2/π.",
    ],
  ],
  [
    12,
    "Matrices",
    "Operations, transpose, inverse, elementary operations and systems",
    "How do you calculate a matrix product entry?",
    "(AB)ᵢⱼ = Σ Aᵢₖ Bₖⱼ",
    (a, b) => [
      "For $A=\\begin{pmatrix}" +
        a +
        "&1\\\\" +
        b +
        "&2\\end{pmatrix}$, find the top left entry of $A^2$.",
      a * a + b,
      "Take the dot product of the first row with the first column.",
    ],
  ],
  [
    12,
    "Determinants",
    "Expansion, properties, minors, cofactors and Cramer's rule",
    "What is the determinant of a 2 × 2 matrix?",
    "det([[a,b],[c,d]]) = ad − bc",
    (a, b) => [
      "Find the determinant of $\\begin{pmatrix}" +
        a +
        "&2\\\\3&" +
        b +
        "\\end{pmatrix}$.",
      a * b - 6,
      "Subtract 6 from the diagonal product.",
    ],
  ],
  [
    12,
    "Continuity & differentiability",
    "Piecewise functions, implicit derivatives, Rolle and mean value theorems",
    "What is required for continuity at x = c?",
    "Left limit = right limit = f(c)",
    (a, b) => [
      "For x ≠ " +
        a +
        ", $f(x)=(x^2-" +
        a * a +
        ")/(x-" +
        a +
        ")$. Find the value at " +
        a +
        " making f continuous.",
      2 * a,
      "Cancel the common factor before substituting.",
    ],
  ],
  [
    12,
    "Differentiation",
    "Product, quotient, chain, logarithmic and higher derivatives",
    "What is the power rule?",
    "d(xⁿ)/dx = nxⁿ⁻¹",
    (a, b) => [
      "Evaluate the derivative of $" + a + "x^3+" + b + "x$ at x = 2.",
      12 * a + b,
      "The derivative is " + 3 * a + "x² + " + b + ". Substitute 2.",
    ],
  ],
  [
    12,
    "Applications of derivatives",
    "Tangents, rates, monotonicity, maxima and minima",
    "How does the second derivative classify a stationary point?",
    "f′ = 0, f″ > 0 implies a local minimum",
    (a, b) => [
      "Find the minimum value of $x^2-" +
        2 * a +
        "x+" +
        (a * a + b) +
        "$ over real x.",
      b,
      "Complete the square. The minimum occurs at x = " + a + ".",
    ],
  ],
  [
    12,
    "Indefinite integration",
    "Antiderivatives, substitutions, parts and partial fractions",
    "How do you integrate a power?",
    "∫xⁿ dx = xⁿ⁺¹/(n + 1) + C for n ≠ −1",
    (a, b) => [
      "If $F'(x)=" + 2 * a + "x+" + b + "$ and F(0) = 0, find F(1).",
      a + b,
      "Integrate each term and use the initial value to set C to zero.",
    ],
  ],
  [
    12,
    "Definite integration",
    "Fundamental theorem, properties, symmetry, limits of sums",
    "Which terms cancel over a symmetric interval?",
    "∫ from −a to a of any continuous odd function is zero",
    (a, b) => [
      "Evaluate $\\int_{-" + a + "}^{" + a + "}(x^3+" + b + ")\\,dx$.",
      2 * a * b,
      "The cubic cancels. Multiply the constant by the interval length.",
    ],
  ],
  [
    12,
    "Area under curves",
    "Bounded regions, intersections, areas between curves",
    "How do you calculate the area between two curves?",
    "Integrate the upper function minus the lower function",
    (a, b) => [
      "Find the area under y = " +
        2 * a +
        "x from x = 0 to x = " +
        b +
        " above the x-axis.",
      a * b * b,
      "Integrate the line or take half the base times the height.",
    ],
  ],
  [
    12,
    "Differential equations",
    "Order, degree, separation, homogeneous and linear equations",
    "What is the integrating factor for y′ + P(x)y = Q(x)?",
    "IF = exp(∫P(x) dx)",
    (a, b) => [
      "If dy/dx = " +
        a +
        "y and y(0) = " +
        b +
        ", find y(1) divided by $e^{" +
        a +
        "}$.",
      b,
      "Separate variables to obtain y = C exp(" +
        a +
        "x). Use the initial value.",
    ],
  ],
  [
    12,
    "Vectors",
    "Addition, projection, dot, cross and scalar triple products",
    "How do you find a scalar product?",
    "u · v = u₁v₁ + u₂v₂ + u₃v₃",
    (a, b) => [
      "Find the dot product of (" + a + ", 2, 3) and (1, " + b + ", −1).",
      a + 2 * b - 3,
      "Multiply corresponding components and add the three results.",
    ],
  ],
  [
    12,
    "3D geometry",
    "Direction cosines, lines, planes, skew lines and shortest distances",
    "How do you calculate squared distance in space?",
    "d² = Δx² + Δy² + Δz²",
    (a, b) => [
      "Find the squared distance between (1, 0, 1) and (" +
        (a + 1) +
        ", " +
        b +
        ", 2).",
      a * a + b * b + 1,
      "The displacement is (" +
        a +
        ", " +
        b +
        ", 1). Add its squared components.",
    ],
  ],
  [
    12,
    "Conditional probability",
    "Independence, Bayes' theorem, total probability and distributions",
    "How is conditional probability defined?",
    "P(A|B) = P(A ∩ B)/P(B) when P(B) > 0",
    (a, b) => [
      "Suppose P(B) = 1/" +
        a +
        " and P(A ∩ B) = 1/" +
        a * b +
        ". Find the reciprocal of P(A|B).",
      b,
      "Divide the intersection by P(B), then invert the ratio.",
    ],
  ],
];
export function exercise(index: number, a: number, b: number, applied = false) {
  const [, chapter, , , formula, make] = syllabus[index];
  const [front, answer, working] = make(a, b);
  if (applied) {
    const [front, answer, formula, solution] = applications[index](a, b);
    return {
      id: "applied-" + [index, a, b].join("-"),
      chapter,
      front,
      answer: String(answer),
      formula,
      solution,
    };
  }
  return {
    id: "unit-" + [index, a, b].join("-"),
    chapter,
    front,
    answer: String(answer),
    formula,
    solution: working,
  };
}
export function relatedUnit(text: string) {
  const q = text.toLowerCase();
  const words = [
    "sets?|union|subset",
    "cartesian product|relation",
    "trig|sin|cos|tan",
    "complex|modulus|argand",
    "quadratic|roots?|equation",
    "inequalit|minimum of|am.gm",
    "permutation|combination|choose|arrangements?|ways|diagonal",
    "binomial|coefficient",
    "sequence|progression|ap|gp|series",
    "line|slope",
    "circle|radius",
    "parabola",
    "ellipse",
    "hyperbola",
    "limit|lim",
    "variance|statistics|mean",
    "probability|balls?|dice|coins?",
    "inverse function",
    "arcsin|arccos",
    "matrix|matrices",
    "determinant",
    "continuous|continuity",
    "differentiate|derivative|differentiation",
    "maxima|minima",
    "integrate|integration|integral",
    "definite",
    "area",
    "differential equation",
    "vector|dot product",
    "3d|distance|triangle",
    "conditional|bayes",
  ];
  for (const i of [
    30,
    27,
    26,
    20,
    18,
    14,
    28,
    23,
    25,
    ...words.map((_, i) => i),
  ])
    if (new RegExp("\\b(?:" + words[i] + ")\\b", "i").test(q)) return i;
  if (/x\s*[\^²=]/.test(q)) return 4;
  return -1;
}
