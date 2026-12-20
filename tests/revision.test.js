import { expect, test } from "bun:test";
import { question, day } from "../src/data/jeeData";
import {
  cardFromQuestion,
  grade,
  recordMistake,
  scheduleRevision,
} from "../src/lib/learning-loop";

test("repeat errors, deferred reviews and mastery stay scoped to a student", () => {
  const db = { cards: [], mistakes: [], events: [], tasks: [], users: [] };
  const q = question(0);
  const u = { id: "learner" };
  for (const id of [u.id, u.id, "other"]) {
    recordMistake(db, id, q, "-2", "Practice");
    cardFromQuestion(db, id, q);
    scheduleRevision(db, id, "Review", [q.chapter]);
  }
  expect(db.cards.length).toBe(2);
  expect(db.tasks.length).toBe(2);
  expect(db.mistakes.length).toBe(2);
  const m = db.mistakes.find((x) => x.userId === u.id);
  expect(m.dueAt).toBe(day());
  grade(db, u, m, "again");
  expect(m.dueAt).toBe(day(1));
  grade(db, u, m, "hard");
  expect(m.intervalDays).toBe(2);
  for (let i = 0; i < 3; i++) grade(db, u, m, "good");
  expect(m.status).toBe("mastered");
  expect(m.intervalDays).toBe(21);
  expect(db.tasks[0].done).toBe(true);
  expect(db.tasks[1].done).toBeFalsy();
  expect(db.events.length).toBe(1);
});

test("all 240 numerical questions use their chapter's prompt, key and solution", () => {
  for (let n = 2; n <= 41; n++) {
    const expected =
      n % 2 === 0
        ? [
            n * (n * n - 3),
            4 * n,
            (3 * n) ** 2,
            1,
            3 * n * n,
            (n * (n - 1)) / 2,
          ]
        : [n + 1, n + 1, n, 2 * n + 3, 5 * n - 1, n - 1];
    const group = expected.map((_, i) => question((n - 2) * 6 + i));
    expect(group.map((q) => q.answer)).toEqual(expected);
    expect(new Set(group.map((q) => q.front)).size).toBe(6);
    expect(new Set(group.map((q) => q.solution)).size).toBe(6);
  }
});
