import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { valid } from "../src/lib/tutor";
import { algebra } from "../src/lib/teacher/algebra";
import { teach, coach } from "../src/lib/teacher/student";
import lessons from "../src/lib/teacher/lessons.json";
import katex from "katex";

test("the indexed lessons are complete and render as maths", () => {
  for (const entry of lessons) {
    expect(valid({ ...entry, a: 1, b: 0, c: 0 })).toBe(true);
    for (const line of [
      entry.concept,
      entry.formula,
      ...entry.steps,
      entry.answer,
    ]) {
      for (const m of line.matchAll(/\$([^$]+)\$/g))
        katex.renderToString(m[1], { throwOnError: true });
    }
  }
});

test("works with supplied coefficients, bounds, roots and board values", () => {
  for (const [q, ans] of [
    ["Solve x² - 7x + 12 = 0", "x=3,\\quad x=4"],
    ["Solve 3x+6=0", "x=-2"],
    ["Solve x²+1=0", "i"],
    ["Solve (x-2)^2=0", "x=2"],
    ["Integrate x^2 from 0 to 1", "\\frac{1}{3}"],
    ["Integrate 3x² + 2x from 1 to 4", "78"],
    ["Integrate sin x", "-\\cos x+C"],
    ["Find the derivative of sin(x^2)", "2x"],
    ["Differentiate x³ + 2x at x = 3", "f'(3)=29"],
    [
      "For y = x^2 + 3x + 4, what is the numerical value of the derivative at x=5?",
      "f'(5)=13",
    ],
  ]) {
    const result = algebra(q);
    expect(result?.answer).toContain(ans);
    expect(valid(result)).toBe(true);
  }
  expect(algebra("Differentiate 2x^2 - 5x + 1")).toMatchObject({
    topic: "Differentiation",
    a: 2,
    b: -5,
    c: 1,
  });
  expect(algebra("Differentiate x^3").topic).toBe("Calculus");
});
test("symbolic evaluation is restricted to small, supported expressions", () => {
  for (const q of [
    "x=2; x=3",
    "import()",
    "x^9999999",
    "sin.constructor(2)",
    "x!",
    "2/0",
    "2^2^2^2",
    "x^13=0",
    "Differentiate 1/x at x=0",
    "Integrate x from 0 to infinity",
    "1+foo()",
    "a[0]",
    "x=1,000",
  ]) {
    expect(algebra(q)).toBeUndefined();
  }
});
test("student follow-ups recompute the original problem and ignore fabricated answers", async () => {
  const h = [
    JSON.stringify({
      question: "Differentiate 2x² + 3x at x=5",
      lesson: { answer: "100" },
    }),
  ];
  expect((await teach("What about at x=4?", h)).answer).toBe("$f'(4)=19$");
  expect((await teach("Explain step 2", h)).steps.length).toBeGreaterThan(0);
  expect(
    (await teach("Dot product of (2,3,4) and (1,0,-1)", [])).answer,
  ).toContain("-2");
  expect(
    (await teach("Distance between (2,3) and (5,7)", [])).answer,
  ).toContain("5");
  expect((await teach("determinant of [[1,2],[3,4]]", [])).answer).toContain(
    "-2",
  );
  expect(valid(await coach("plan", "Quadratics"))).toBe(true);
  expect(valid(await coach("practice", "Calculus"))).toBe(true);
  expect(await coach("practice", "unknown")).toBeNull();
});
test("the local neural model maps paraphrases and rejects unrelated questions", async () => {
  // Fresh CI checkouts run tests before the production build.
  if (!existsSync(".tutor/index.json")) {
    execFileSync("node", ["scripts/prepare-tutor.mjs"], {
      env: { ...process.env, NODE_USE_ENV_PROXY: "1" },
      stdio: "inherit",
      timeout: 110000,
    });
  }
  const result = await teach(
    "How does knowing one event has happened change the probability of another?",
    [],
  );
  expect(result?.topic).toBe("Probability");
  expect((await teach("Explain Bayes’ theorem", [])).concept).toContain(
    "Bayes",
  );
  expect(
    (await teach("What do we mean by instantaneous rate of change?", []))
      .formula,
  ).toContain("lim");
  expect(await teach("What is photosynthesis?", [])).toBeNull();
}, 120000);
