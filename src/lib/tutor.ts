export const topics = [
  "3D geometry",
  "Differentiation",
  "Integration",
  "Vectors",
  "Matrices",
  "Calculus",
  "Coordinate geometry",
  "Probability",
];
export type Lesson = {
  review?: string[];
  translated?: boolean;
  language?: string;
  source?: "generated" | "example";
  concept: string;
  formula: string;
  steps: string[];
  answer: string;
  topic: string;
  a: number;
  b: number;
  c: number;
};
export function valid(x: Lesson) {
  return (
    x &&
    [x.concept, x.formula, x.answer].every(
      (s) => typeof s === "string" && s.trim(),
    ) &&
    Array.isArray(x.steps) &&
    x.steps.length > 0 &&
    x.steps.length <= 12 &&
    x.steps.every((s) => typeof s === "string" && s.trim()) &&
    [...topics, "None"].includes(x.topic) &&
    [x.a, x.b, x.c].every((n) => Number.isFinite(n) && Math.abs(n) <= 10)
  );
}
