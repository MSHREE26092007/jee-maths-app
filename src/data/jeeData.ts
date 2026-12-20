export const courses = [
  [
    "11",
    "Class 11",
    "Algebra, trigonometry and coordinate geometry",
    "Build a strong foundation",
  ],
  [
    "12",
    "Class 12",
    "Calculus, vectors and probability",
    "Prepare for Main & Advanced",
  ],
  [
    "revision",
    "Revision course",
    "Mixed practice across both years",
    "Sharpen your exam technique",
  ],
];
export const chapters = [
  "Quadratics",
  "Trigonometry",
  "Straight lines",
  "Calculus",
  "Vectors",
  "Probability",
];
export function question(id: number) {
  const c = id % 6,
    n = 2 + (Math.floor(id / 6) % 40);
  const variants: [string, number, string][] =
    n % 2 === 0
      ? [
          [
            "The roots of $x^2-" + n + "x+1=0$ are $a,b$. Find $a^3+b^3$.",
            n ** 3 - 3 * n,
            "Use $a+b=" + n + "$, $ab=1$ and $a^3+b^3=(a+b)^3-3ab(a+b)$.",
          ],
          [
            "How many solutions does $2\\cos^2(" +
              n +
              "x)=1$ have for $0\\le x<2\\pi$?",
            4 * n,
            "The double-angle identity gives $\\cos(" +
              2 * n +
              "x)=0$. Each of the " +
              2 * n +
              " full periods contributes two zeros.",
          ],
          [
            "Find the squared distance from $(" +
              n +
              ",1)$ to $3x+4y=4$, multiplied by 25.",
            9 * n * n,
            "Square the distance formula $|3x+4y-4|/5$ and multiply by 25.",
          ],
          [
            "Evaluate $" +
              (n + 1) * (n + 2) +
              "\\int_0^1 x^{" +
              n +
              "}(1-x)\\,dx$.",
            1,
            "Integrate term by term to get $1/" +
              (n + 1) +
              "-1/" +
              (n + 2) +
              "$. Multiply by the prefactor.",
          ],
          [
            "Vectors $a,b$ have lengths " +
              n +
              " and 2 with included angle $60^\\circ$. Find $|a\\times b|^2$.",
            3 * n * n,
            "Square $|a||b|\\sin(60^\\circ)$ and use $\\sin^2(60^\\circ)=3/4$.",
          ],
          [
            "A fair coin is tossed " +
              n +
              " times. Find $2^{" +
              n +
              "}P(\\text{exactly two heads})$.",
            (n * (n - 1)) / 2,
            "Each sequence has probability $2^{-" +
              n +
              "}$. Choose two positions out of " +
              n +
              " for the heads.",
          ],
        ]
      : [
          [
            "Find the larger root of $x^2-" +
              (2 * n + 1) +
              "x+" +
              n * (n + 1) +
              "=0$.",
            n + 1,
            "Factor as $(x-" +
              n +
              ")(x-" +
              (n + 1) +
              ")=0$. Take the larger factor root.",
          ],
          [
            "Evaluate $" + 2 * n + " \\sin(30^\\circ) + 1$.",
            n + 1,
            "Use $\\sin(30^\\circ)=1/2$, then add one.",
          ],
          [
            "Find the slope through $(1,2)$ and $(3," + (2 * n + 2) + ")$.",
            n,
            "Divide the change in y (" + 2 * n + ") by the change in x (2).",
          ],
          [
            "Evaluate the derivative of $x^2+3x$ at $x=" + n + "$.",
            2 * n + 3,
            "By the power rule the derivative is $2x+3$. Substitute " + n + ".",
          ],
          [
            "Compute $(2," + n + ",1)\\cdot(" + n + ",3,-1)$.",
            5 * n - 1,
            "Sum the component products: $2(" + n + ")+3(" + n + ")-1$.",
          ],
          [
            "A bag has " +
              n +
              " red and " +
              n +
              " blue balls. What is the probability of two reds without replacement, multiplied by " +
              (4 * n - 2) +
              "?",
            n - 1,
            "Multiply $1/2$ by $(" +
              (n - 1) +
              ")/" +
              (2 * n - 1) +
              "$, then scale by " +
              (4 * n - 2) +
              ".",
          ],
        ];
  const [front, answer, solution] = variants[c];
  return {
    id,
    chapter: chapters[c],
    front,
    answer,
    solution,
  };
}
export const day = (n = 0) =>
  new Date(Date.now() + 19800000 + n * 86400000).toISOString().slice(0, 10);
export const plans = ["Essential", "Plus", "Complete"];
