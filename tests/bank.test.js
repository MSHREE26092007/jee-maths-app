import { expect, test } from "bun:test";
import katex from "katex";
import { question } from "../src/data/jeeData";
import { archive } from "../src/lib/exams";
import { valid } from "../src/lib/tutor";
import { bankLesson } from "../src/lib/teacher/bank";

test("the tutor walks through each practice variation and archived paper question", () => {
  for (const item of [
    ...Array.from({ length: 240 }, (_, id) => question(id)),
    ...archive,
  ]) {
    const lesson = bankLesson(item.front);
    expect(valid(lesson)).toBe(true);
    expect(lesson.steps.length).toBeGreaterThanOrEqual(2);
    if (item.options) {
      for (const letter of item.answer) {
        expect(lesson.answer).toContain(
          item.options[letter.charCodeAt(0) - 65],
        );
      }
    } else expect(lesson.answer.replaceAll("$", "")).toBe(String(item.answer));
    for (const line of [lesson.formula, ...lesson.steps, lesson.answer]) {
      for (const m of line.matchAll(/\$([^$]+)\$/g)) {
        katex.renderToString(m[1], { throwOnError: true });
      }
    }
  }
  expect(bankLesson(archive[0].front.replace("ten", "twelve"))).toBeUndefined();
});
