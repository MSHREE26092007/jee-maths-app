// A second, applied question family for each chapter. Inputs a,b are integers >= 2.
type Family = (a: number, b: number) => [string, number, string, string];
export const applications: Family[] = [
  (a, b) => [
    "Of " +
      (5 * a + b) +
      " students, " +
      3 * a +
      " like algebra and " +
      4 * a +
      " like geometry. Exactly " +
      b +
      " like neither. How many like both?",
    2 * a,
    "|A ∩ B| = |A| + |B| − |A ∪ B|",
    "Subtract those who like neither from the class size. This gives " +
      5 * a +
      " in the union. Subtract it from " +
      7 * a +
      ".",
  ],
  (a, b) => [
    "On a set of " +
      a +
      " elements, how many unordered off-diagonal pairs can be freely chosen when constructing a reflexive symmetric relation?",
    (a * (a - 1)) / 2,
    "nC2 = n(n−1)/2",
    "Reflexivity fixes the diagonal. Each off-diagonal choice forces its reverse, so select two distinct elements without ordering.",
  ],
  (a, b) => [
    "Count solutions to $2\\sin^2(" + a + "x)=1$ for $0\\le x<2\\pi$.",
    4 * a,
    "1 − 2sin²(t) = cos(2t)",
    "The cosine of " +
      2 * a +
      "x must be zero. There are " +
      2 * a +
      " complete periods with two zeros each.",
  ],
  (a, b) => [
    "For $z=" + a + "+" + b + "i$, find the real part of $z^2$.",
    a * a - b * b,
    "i² = −1",
    "Expand the square. The middle term is imaginary, leaving " +
      a * a +
      " − " +
      b * b +
      ".",
  ],
  (a, b) => [
    "The roots of $t^2-" + a + "t+" + b + "=0$ are p and q. Find $p^3+q^3$.",
    a ** 3 - 3 * a * b,
    "p³ + q³ = (p + q)³ − 3pq(p + q)",
    "The sum is " +
      a +
      " and product is " +
      b +
      ". Substitute in the identity, allowing complex roots.",
  ],
  (a, b) => [
    "How many integers satisfy $|x-" + b + "|<" + a + "$?",
    2 * a - 1,
    "|x − b| < a means b − a < x < b + a",
    "Exclude both endpoints. Count the integers from " +
      (b - a + 1) +
      " through " +
      (b + a - 1) +
      ".",
  ],
  (a, b) => [
    "Choose two captains from " +
      (a + b) +
      " pupils. Exactly one must come from a specified group of " +
      a +
      ". How many pairs are possible?",
    a * b,
    "Independent choices multiply",
    "Choose one from the group and one of the remaining " +
      b +
      ". The groups already distinguish the choices.",
  ],
  (a, b) => [
    "Find the coefficient of $x$ in $(1+x)^{" + a + "}(1-" + b + "x)^2$.",
    a - 2 * b,
    "[x](AB) = A₀B₁ + A₁B₀",
    "Either take x from the first factor or the second. Both constants are one, so add " +
      a +
      " and −" +
      2 * b +
      ".",
  ],
  (a, b) => [
    "An infinite GP starts at " +
      a +
      " and has common ratio " +
      (b - 1) +
      "/" +
      b +
      ". Find its sum.",
    a * b,
    "S = a/(1 − r) for |r| < 1",
    "The ratio is below one. Subtract the ratio from one to obtain 1/" +
      b +
      ", then divide the first term by this fraction.",
  ],
  (a, b) => [
    "A line cuts the positive axes at " +
      2 * a +
      " and " +
      b +
      ". Find the area of the triangle bounded by the axes and this line.",
    a * b,
    "Area = base × height / 2",
    "The intercepts are perpendicular lengths. Multiply them and halve.",
  ],
  (a, b) => [
    "A circle is $x^2+y^2-" +
      2 * a +
      "x-" +
      2 * b +
      "y=0$. Find the square of its radius.",
    a * a + b * b,
    "(x − h)² + (y − k)² = r²",
    "Complete the two squares by adding " +
      a * a +
      " and " +
      b * b +
      " to both sides.",
  ],
  (a, b) => [
    "On $y^2=" +
      4 * a +
      "x$, find the distance from the point with parameter t = " +
      b +
      " to the focus.",
    a * (1 + b * b),
    "Point (at², 2at), directrix x = −a",
    "Distance to the focus equals distance to the directrix. The x coordinate is " +
      a * b * b +
      ". Add " +
      a +
      ".",
  ],
  (a, b) => [
    "An ellipse has foci at (±" +
      a +
      ",0) and semi-major axis " +
      (a + b) +
      ". Find the product of the focal distances at a minor-axis vertex.",
    (a + b) ** 2,
    "PF₁ + PF₂ = 2A",
    "Both distances are equal by symmetry. Each equals the semi-major axis. Square that length.",
  ],
  (a, b) => [
    "The asymptotes of $x^2/" +
      a * a +
      "-y^2/k=1$ have slopes ±" +
      b +
      ". Find k.",
    a * a * b * b,
    "Asymptote slopes = ±√k / a",
    "Multiply the positive slope by " + a + " and square to recover k.",
  ],
  (a, b) => [
    "Evaluate $\\lim_{x\\to0}2(1-\\cos(" + a + "x))/x^2$.",
    a * a,
    "1 − cos(t) = 2sin²(t/2)",
    "Rewrite as four times a squared sine divided by x². Use the standard sine limit with argument " +
      a +
      "x/2.",
  ],
  (a, b) => [
    "A list of " +
      a +
      " numbers has mean " +
      b +
      ". Which single number must be added to raise the mean by one?",
    a + b + 1,
    "Sum = count × mean",
    "The new sum is " +
      (a + 1) * (b + 1) +
      ". Subtract the original sum " +
      a * b +
      ".",
  ],
  (a, b) => [
    "Two fair dice each have faces numbered 1 to " +
      a +
      ". How many ordered outcomes have sum " +
      (a + 1) +
      "?",
    a,
    "For a fixed sum, the second value is determined by the first.",
    "Every first roll from 1 through " +
      a +
      " has a valid complementary second roll.",
  ],
  (a, b) => [
    "Let f(x) = " +
      a +
      "x + " +
      b +
      " and g(x) = x − " +
      b +
      ". Find f(g(1)) − g(f(1)).",
    b * (1 - a),
    "Composition applies the inner function first",
    "The two values are " +
      (a * (1 - b) + b) +
      " and " +
      a +
      ". The order matters.",
  ],
  (a, b) => [
    "Find $(" + 4 * a + "/\\pi)\\tan^{-1}(1)$ using the principal value.",
    a,
    "arctan(1) = π/4",
    "The angle lies in (−π/2, π/2). Multiply its value by the given factor.",
  ],
  (a, b) => [
    "A 2 × 2 matrix has trace " +
      a +
      " and determinant " +
      b +
      ". Find the trace of its square.",
    a * a - 2 * b,
    "tr(A²) = tr(A)² − 2det(A)",
    "Apply Cayley–Hamilton and take the trace. The identity matrix contributes two.",
  ],
  (a, b) => [
    "A 3 × 3 matrix has determinant " +
      a +
      ". Find the determinant of its adjugate.",
    a * a,
    "det(adj A) = det(A)ⁿ⁻¹",
    "Take determinants of A adj(A) = det(A) I. Cancel the nonzero determinant once.",
  ],
  (a, b) => [
    "For x ≤ 0 let f(x) = " +
      a +
      "x + " +
      b +
      ". For x > 0 let f(x) = kx + " +
      b +
      ". Find k for differentiability at 0.",
    a,
    "Left and right derivatives must agree.",
    "The values agree at zero by continuity. Equate the two slopes.",
  ],
  (a, b) => [
    "Find the second derivative of $x^3+" +
      a +
      "x^2+" +
      b +
      "$ at x = " +
      b +
      ".",
    6 * b + 2 * a,
    "d²(xⁿ)/dx² = n(n − 1)xⁿ⁻²",
    "The constant vanishes. The second derivative is 6x + " +
      2 * a +
      ". Substitute the given x.",
  ],
  (a, b) => [
    "A rectangle has perimeter " + 4 * a + ". Find its maximum possible area.",
    a * a,
    "For fixed sum, the product is largest for equal positive terms.",
    "Length plus breadth is " +
      2 * a +
      ". Set them equal. Both sides have length " +
      a +
      ".",
  ],
  (a, b) => [
    "If $F'(x)=2x/(x^2+" +
      a +
      ")$ and F(0) = 0, evaluate $" +
      a +
      "e^{F(" +
      b +
      ")}$.",
    a + b * b,
    "∫f′(x)/f(x) dx = ln|f(x)| + C",
    "Use substitution and the initial condition to obtain F(x) = ln((x² + " +
      a +
      ")/" +
      a +
      "). Exponentiate and simplify.",
  ],
  (a, b) => [
    "Evaluate $\\int_0^{" + a + "}\\frac{2x^2}{x^2+(" + a + "-x)^2}\\,dx$.",
    a,
    "∫f(x) dx = ∫f(a − x) dx on [0,a]",
    "Reflect the variable. The two integrands add to 2. Divide their combined integral by two.",
  ],
  (a, b) => [
    "Find six times the area enclosed by y = " + a + "x and y = x².",
    a ** 3,
    "Area = ∫(upper − lower) dx",
    "The curves meet at 0 and " +
      a +
      ". Integrate the line minus the parabola to get " +
      a +
      "³/6, then scale.",
  ],
  (a, b) => [
    "If $y'+y=" +
      a +
      "$ and y(0) = " +
      (a + b) +
      ", evaluate $e(y(1)-" +
      a +
      ")$.",
    b,
    "For z = y − a, z′ = −z",
    "The initial excess is " +
      b +
      ". It decays by the factor 1/e over one unit, which the multiplier cancels.",
  ],
  (a, b) => [
    "Two vectors have lengths " +
      2 * a +
      " and " +
      b +
      " and included angle 60°. Find their dot product.",
    a * b,
    "u · v = |u| |v| cos θ",
    "Multiply both lengths and use cos 60° = 1/2.",
  ],
  (a, b) => [
    "Find three times the distance of (" +
      a +
      ",0," +
      b +
      ") from the plane x + 2y + 2z = 0.",
    a + 2 * b,
    "Distance = |Ax + By + Cz + D| / √(A² + B² + C²)",
    "The plane normal has length 3. The multiplier cancels it. Substitute the point.",
  ],
  (a, b) => [
    "A bag has " +
      a +
      " red and " +
      b +
      " blue balls. Two are drawn without replacement. Multiply the probability of two reds by " +
      (a + b) * (a + b - 1) +
      ".",
    a * (a - 1),
    "P(R₁ ∩ R₂) = P(R₁)P(R₂ | R₁)",
    "After one red draw both the red count and total fall by one. The multiplier cancels both denominators.",
  ],
];
