import { day, question, chapters } from "@/data/jeeData";
import { DB, Row, logEvent, notify, uid } from "./db";
import { recordMistake, scheduleRevision } from "./learning-loop";
import { requireRoom } from "./studio";

type Problem = {
  id: string;
  front: string;
  chapter: string;
  solution: string;
  answer: string;
  options?: string[];
  multiple?: boolean;
  year?: number;
  number?: number;
  level?: string;
};
export const archiveURL = (year: number) =>
  `https://jeeadv.ac.in/past_qps/${year}_1_English.pdf`;
// Condensed statements. Question numbers refer to the mathematics section of English Paper 1.
function past(
  year: number,
  number: number,
  chapter: string,
  level: string,
  front: string,
  answer: string,
  solution: string,
  options?: string[],
  multiple = false,
): Problem {
  return {
    year,
    number,
    chapter,
    level,
    front,
    answer,
    solution,
    options,
    multiple,
    id: "adv-" + year + "-" + number,
  };
}
export const archive = [
  past(
    2025,
    8,
    "Combinatorics",
    "Medium",
    "How many reflexive symmetric relations on a six-element set have exactly ten ordered pairs?",
    "105",
    "The diagonal contributes six pairs. Pick two unordered off-diagonal pairs among 15 possibilities. Each supplies two entries, so the count is 15 × 14 / 2.",
  ),
  past(
    2025,
    10,
    "Combinatorics",
    "Hard",
    "Count seven-digit numbers made of 0, 1 and 2 in which 0 or 1 (possibly both) occurs exactly twice.",
    "762",
    "Exactly two zeros gives 480 choices. Exactly two ones gives 432. In the overlap there are 60 arrangements starting with 1 and 90 starting with 2. Subtract 150.",
  ),
  past(
    2024,
    2,
    "Probability",
    "Medium",
    "On a true/false test a learner either knows an answer or guesses fairly. One sixth of correct answers were guesses. Find the probability of knowing an answer.",
    "C",
    "For probability p of knowing, the conditional probability is $(1-p)/(1+p)=1/6$. Hence $p=5/7$. ",
    ["1/12", "1/7", "5/7", "5/12"],
  ),
  past(
    2024,
    11,
    "Combinatorics",
    "Hard",
    "Split nine distinct students into teams X, Y, Z of sizes 2, 3, 4. Student 1 cannot join X and student 2 cannot join Y. How many assignments work?",
    "665",
    "There are 1260 unrestricted assignments. Exclude 280 with student 1 in X and 420 with student 2 in Y. Restore the 105 counted in both exclusions.",
  ),
  past(
    2023,
    1,
    "Calculus",
    "Medium",
    "Let $S=(0,1)\\cup(1,2)\\cup(3,4)$ and $T=\\{0,1,2,3\\}$. Select all true statements for maps from S to T.",
    "ACD",
    "Any continuous map is constant on each of three intervals, giving 64 possibilities, all differentiable. Infinitely many arbitrary maps exist, but no strictly increasing map can have a finite range.",
    [
      "Infinitely many functions exist",
      "Infinitely many strictly increasing maps exist",
      "At most 120 are continuous",
      "All continuous maps are differentiable",
    ],
    true,
  ),
  past(
    2023,
    13,
    "Binomial theorem",
    "Hard",
    "For nonzero real a and b, the coefficient of $x^5$ in $(ax^2+70/(27bx))^4$ equals that of $x^{-5}$ in $(ax-1/(bx^2))^7$. Find $2b$.",
    "3",
    "Choose the second term once on the left and four times on the right. Equating gives $280a^3/(27b)=35a^3/b^4$, hence $b^3=27/8$.",
  ),
  past(
    2022,
    3,
    "Probability",
    "Medium",
    "Of 900 people, events A, B, C have counts 190, 220, 220. Pairwise unions AB, BC, AC have counts 330, 350, 340. All three occur 30 times. Find the probability of at most one event.",
    "0.8",
    "The pair intersections have sizes 80, 90 and 70. Exactly 80 + 90 + 70 − 2 × 30 = 180 people meet at least two conditions. Take the complement.",
  ),
  past(
    2022,
    7,
    "Combinatorics",
    "Medium",
    "How many integers from 2022 through 4482 use only the digits 0, 2, 3, 4, 6 and 7?",
    "569",
    "Starting with 2 gives 216 − 7 choices. Starting with 3 gives 216. With 4, there are four choices for the hundreds place and 36 for the rest.",
  ),
];
export function newExam(mode: string, ids: string[] = [], now = Date.now()) {
  let items: Problem[] = [];
  if (mode === "archive") {
    items = archive.filter((q) => ids.includes(q.id));
    requireRoom(items.length, "Select at least one question");
  } else {
    requireRoom(mode === "main" || mode === "advanced");
    const advanced = mode === "advanced";
    const base = Math.floor(Math.random() * 40) * 6;
    items = Array.from({ length: advanced ? 18 : 25 }, (_, i) => {
      const q = question((base + i) % 240);
      const item: Problem = {
        ...q,
        id: "mock-" + q.id,
        answer: String(q.answer),
      };
      if (i >= (advanced ? 10 : 20)) return item;
      const a = q.answer;
      const multiple = advanced && i >= 4;
      const choices = multiple
        ? [
            { v: "The result is even", ok: a % 2 === 0 },
            { v: "The result is odd", ok: a % 2 !== 0 },
            {
              v:
                "The result is " +
                (a % 3 === 0 ? "" : "not ") +
                "divisible by 3",
              ok: true,
            },
            {
              v: "The result is greater than " + (a + (i % 2 ? 1 : -1)),
              ok: i % 2 === 0,
            },
          ]
        : [a, a + 1, a - 1, a + 3].map((n) => ({ v: String(n), ok: n === a }));
      for (let j = 3; j > 0; j--) {
        const k = Math.floor(Math.random() * (j + 1));
        [choices[j], choices[k]] = [choices[k], choices[j]];
      }
      return {
        ...item,
        multiple,
        front:
          q.front +
          (multiple ? " Select every true statement about the result." : ""),
        options: choices.map((x) => x.v),
        answer: choices.map((x, j) => (x.ok ? "ABCD"[j] : "")).join(""),
        solution: q.solution + " The numerical result is " + a + ".",
      };
    });
  }
  return {
    id: uid(),
    mode,
    items,
    answers: {},
    started: now,
    deadline: now + (mode === "archive" ? items.length * 4 : 60) * 60000,
  };
}
export function saveExam(db: DB, u: Row, t: Row, b: Row, now = Date.now()) {
  requireRoom(t?.mode && t.userId === u.id);
  if (t.result) return true;
  const expired = now >= t.deadline;
  if (!expired) {
    for (const q of t.items) {
      const value = b.answers?.[q.id];
      if (typeof value !== "string") continue;
      requireRoom(
        value.length <= 30 &&
          (!value ||
            (q.options
              ? /^[A-D]{1,4}$/.test(value)
              : Number.isFinite(+value) && !!value.trim())),
        "Check your answer",
      );
      t.answers[q.id] = value;
    }
  }
  if (!expired && b.action !== "finish-exam") return false;
  let score = 0;
  const wrong: string[] = [];
  for (const q of t.items) {
    const v = t.answers[q.id];
    if (!v) continue;
    const correct = q.options ? v === q.answer : +v === +q.answer;
    score += correct ? 4 : q.multiple ? -2 : -1;
    (db.scores ??= []).push({
      userId: u.id,
      chapter: q.chapter,
      correct,
      date: day(),
      source: t.mode,
    });
    if (!correct) {
      wrong.push(q.chapter);
      recordMistake(
        db,
        u.id,
        {
          ...q,
          front:
            q.front +
            (q.options
              ? " " +
                q.options
                  .map((v: string, i: number) => "ABCD"[i] + ". " + v)
                  .join(" · ")
              : ""),
        },
        v,
        "Timed test",
      );
    }
  }
  if (wrong.length) scheduleRevision(db, u.id, "Review timed test", wrong);
  t.result = { score, wrong, expired };
  logEvent(db, u, "mock", "Timed maths · " + score + "/" + 4 * t.items.length);
  notify(
    db,
    u.id,
    "Paper ready to review · " + score + "/" + 4 * t.items.length,
  );
  return true;
}
export function analysis(db: DB, id: string) {
  const rows = (db.scores || []).filter((x) => x.userId === id);
  const report = [...new Set([...chapters, ...rows.map((x) => x.chapter)])].map(
    (chapter) => {
      const attempts = rows.filter((x) => x.chapter === chapter),
        n = attempts.length,
        hits = attempts.filter((x) => x.correct).length;
      return {
        chapter,
        n,
        hits,
        rate: n ? Math.round((100 * hits) / n) : null,
      };
    },
  );
  const weak =
    report
      .filter((x) => x.n > 0)
      .sort((a, b) => a.rate - b.rate || b.n - a.n)[0]?.chapter ||
    chapters[new Date(day()).getUTCDate() % 6];
  return { report, weak };
}
