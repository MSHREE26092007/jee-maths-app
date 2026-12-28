import { question } from "@/data/jeeData";
import { archive } from "../exams";
import { normalize, worked } from "./algebra";

// Match the full problem, including every number and condition. A similar
// problem with different data must go through the general solvers.
const key = (text: string) =>
  normalize(text)
    .replace(/\\(?=sin|cos|cdot|times|int|pi|circ)/g, "")
    .replace(/\s+/g, " ");
const practice = new Map(
  Array.from({ length: 240 }, (_, id) => {
    const item = question(id);
    return [key(item.front), item] as const;
  }),
);

function practiceSteps(id: number) {
  const n = 2 + Math.floor(id / 6);
  const even = n % 2 === 0;
  switch (id % 6) {
    case 0:
      return even
        ? [
            "$a^3+b^3=(a+b)^3-3ab(a+b)$",
            "By Viète’s formulas, the roots have sum $" +
              n +
              "$ and product $1$.",
            "Substitute to get $" +
              n +
              "^3-3(" +
              n +
              ")=" +
              n ** 3 +
              "-" +
              3 * n +
              "$.",
          ]
        : [
            "$x^2-(a+b)x+ab=(x-a)(x-b)$",
            "Look for two numbers with sum $" +
              (2 * n + 1) +
              "$ and product $" +
              n * (n + 1) +
              "$.",
            "The pair is $" +
              n +
              "$ and $" +
              (n + 1) +
              "$. Both solve the equation, so choose the greater one.",
          ];
    case 1:
      return even
        ? [
            "$2\\cos^2 t-1=\\cos(2t)$",
            "Rewrite the equation as $\\cos(" + 2 * n + "x)=0$.",
            "There are $" +
              2 * n +
              "$ complete periods on $[0,2\\pi)$. Each has two zeros, giving $2\\times " +
              2 * n +
              "$ solutions.",
          ]
        : [
            "$\\sin(30^\\circ)=1/2$",
            "Multiply the sine by its coefficient to get $" +
              2 * n +
              "/2=" +
              n +
              "$.",
            "Now add the constant $1$ to $" + n + "$.",
          ];
    case 2:
      return even
        ? [
            "$d=|Ax_0+By_0+C|/\\sqrt{A^2+B^2}$",
            "Insert $(" +
              n +
              ",1)$ into $3x+4y-4$ to get $" +
              3 * n +
              "$. The normal has length $5$.",
            "The distance is $" +
              3 * n +
              "/5$. Its square times $25$ simplifies to $" +
              3 * n +
              "^2$.",
          ]
        : [
            "$m=(y_2-y_1)/(x_2-x_1)$",
            "The rise is $" + (2 * n + 2) + "-2=" + 2 * n + "$.",
            "Divide by the run $3-1=2$, giving $" + 2 * n + "/2$.",
          ];
    case 3:
      return even
        ? [
            "$\\int_0^1 x^k\\,dx=1/(k+1)$ for $k>-1$.",
            "Expand the integrand to $x^{" + n + "}-x^{" + (n + 1) + "}$.",
            "The difference $1/" +
              (n + 1) +
              "-1/" +
              (n + 2) +
              "$ equals $1/" +
              (n + 1) * (n + 2) +
              "$. The prefactor cancels this denominator.",
          ]
        : [
            "$\\frac{d}{dx}x^k=kx^{k-1}$",
            "Differentiate the two terms separately to get $2x+3$.",
            "At $x=" + n + "$ this becomes $" + 2 * n + "+3$.",
          ];
    case 4:
      return even
        ? [
            "$|a\\times b|^2=|a|^2|b|^2\\sin^2\\theta$",
            "The square of the product of the lengths is $(" +
              n +
              "\\times 2)^2=" +
              4 * n * n +
              "$.",
            "Multiply by $\\sin^2(60^\\circ)=3/4$.",
          ]
        : [
            "$a\\cdot b=a_1b_1+a_2b_2+a_3b_3$",
            "Multiply corresponding components to get $" +
              2 * n +
              "$, $" +
              3 * n +
              "$ and $-1$.",
            "Add these products to obtain $" + 5 * n + "-1$.",
          ];
    default:
      return even
        ? [
            "$P(X=2)=\\binom{n}{2}/2^n$",
            "A fair coin has $2^{" +
              n +
              "}$ equally likely sequences. Choose the two head positions in $\\binom{" +
              n +
              "}{2}$ ways.",
            "The multiplier cancels the denominator. Evaluate $" +
              n +
              "\\times " +
              (n - 1) +
              "/2$.",
          ]
        : [
            "$P(R_1\\cap R_2)=P(R_1)P(R_2\\mid R_1)$",
            "The first red has probability $1/2$. After it, $" +
              (n - 1) +
              "$ red balls remain among $" +
              (2 * n - 1) +
              "$ balls.",
            "Multiply $\\frac12\\times\\frac{" +
              (n - 1) +
              "}{" +
              (2 * n - 1) +
              "}$ by $" +
              (4 * n - 2) +
              "$ to cancel the denominator.",
          ];
  }
}

const guides: Record<string, string[]> = {
  "adv-2025-8": [
    "$\\binom{n}{r}=n!/(r!(n-r)!)$",
    "Reflexivity fixes all six diagonal entries. This leaves $10-6=4$ off-diagonal entries.",
    "Symmetry pairs each $(a,b)$ with $(b,a)$. Select two pairs from $\\binom62=15$ unordered pairs.",
    "Compute $\\binom{15}{2}=15\\times14/2$.",
  ],
  "adv-2025-10": [
    "$|A\\cup B|=|A|+|B|-|A\\cap B|$",
    "Two zeros must be placed after the first digit. The remaining digits can be 1 or 2, so there are $\\binom62 2^5=480$ choices.",
    "For exactly two ones, split by whether the first digit is 1 or 2. This gives $6\\times2^5+\\binom62 2^4=432$.",
    "With two zeros and two ones, the remaining digits are three twos. The first digit can be 1 or 2, giving $6!/(2!3!)+6!/(2!2!2!)=150$ overlaps.",
    "Subtract the repeated cases to get $480+432-150$.",
  ],
  "adv-2024-2": [
    "$P(G\\mid C)=P(G\\cap C)/P(C)$",
    "Write $p$ for the chance of knowing. A correct guess has probability $(1-p)/2$.",
    "The chance of a correct answer is $p+(1-p)/2=(1+p)/2$.",
    "Set $(1-p)/(1+p)=1/6$. Rearranging gives $7p=5$.",
  ],
  "adv-2024-11": [
    "$|\\overline{A\\cup B}|=N-|A|-|B|+|A\\cap B|$",
    "Choose teams X and Y successively. There are $\\binom92\\binom73=1260$ assignments.",
    "Putting student 1 in X gives $8\\binom73=280$ exclusions. Putting student 2 in Y gives $\\binom82\\binom62=420$.",
    "Both violations occur in $7\\binom62=105$ assignments. Add them back once to obtain $1260-280-420+105$.",
  ],
  "adv-2023-1": [
    "A continuous image of a connected interval is connected.",
    "Choosing where a function changes its value gives infinitely many maps. A strictly increasing map would need infinitely many distinct outputs.",
    "Each interval must map to a single value for continuity, since the target is finite. There are $4^3=64$ choices.",
    "Each continuous map is locally constant on the open intervals, so its derivative is zero everywhere in the domain.",
  ],
  "adv-2023-13": [
    "$T_{r+1}=\\binom nr u^{n-r}v^r$",
    "On the left the power of $x$ is $8-3r$. Set it to 5 to get $r=1$, giving coefficient $280a^3/(27b)$.",
    "On the right solve $7-3r=-5$ to obtain $r=4$. The coefficient is $35a^3/b^4$.",
    "Equate the coefficients and cancel the nonzero factors to get $b^3=27/8$. Thus $b=3/2$.",
  ],
  "adv-2022-3": [
    "$|A\\cap B|=|A|+|B|-|A\\cup B|$",
    "The intersections AB, BC and AC have sizes $190+220-330=80$, $220+220-350=90$ and $190+220-340=70$.",
    "The triple intersection was included three times. Counting it once gives $80+90+70-2(30)=180$ people with at least two events.",
    "Take the complement and divide by the population to get $(900-180)/900$.",
  ],
  "adv-2022-7": [
    "Count the independent choices for each digit, then add the disjoint cases.",
    "For leading digit 2 there are $6^3$ possibilities. Remove the six starting with 200 and the number 2020, leaving 209.",
    "All $6^3=216$ choices work with leading digit 3.",
    "After 4 the next digit must be 0, 2, 3 or 4. The last two digits give $6^2$ choices. Add $209+216+4\\times36$.",
  ],
};

export function bankLesson(q: string) {
  const normalized = key(q);
  const item = practice.get(normalized);
  if (item) {
    const [formula, ...steps] = practiceSteps(item.id);
    return worked(
      item.chapter + " practice",
      formula,
      steps,
      "$" + item.answer + "$",
    );
  }
  const problem = archive.find((p) => key(p.front) === normalized);
  if (!problem || !guides[problem.id]) return;
  const [formula, ...steps] = guides[problem.id];
  const answer = problem.options
    ? [...problem.answer]
        .map(
          (letter) =>
            letter + ". " + problem.options![letter.charCodeAt(0) - 65],
        )
        .join(" · ")
    : problem.answer;
  return worked(
    "JEE Advanced " + problem.year + " · " + problem.chapter,
    formula,
    steps,
    answer,
  );
}
