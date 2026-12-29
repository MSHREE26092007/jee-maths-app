import { expect, test } from "bun:test";
import {
  access,
  addClass,
  attendance,
  operate,
  view,
  invited,
} from "../src/lib/studio";
import { newExam, saveExam, analysis } from "../src/lib/exams";
import { validInk } from "../src/lib/ink";
import { begin } from "../src/lib/recordings";

const teacher = { id: "teacher", role: "teacher", name: "Teacher", studentIds: ["a", "b"] };
const learner = { id: "a", name: "Learner", role: "student" };
const peer = { id: "b", name: "Second", role: "student" };
const outsider = { id: "c", name: "Outside", role: "student" };
function room() {
  const db = {
    users: [teacher, learner, peer, outsider],
    rooms: [],
    messages: [],
    notifications: [],
    mistakes: [],
    events: [],
    tasks: [],
  };
  const r = addClass(db, teacher, { title: "Vectors", roster: ["a", "b"] });
  const now = Date.now();
  const run = (u, act, data = {}, offset = 0) =>
    operate(db, r, u, { act, tab: u.id, ...data }, now + offset * 1000);
  run(teacher, "join");
  run(learner, "join");
  return { r, run, db, now };
}
test("restricted classes check role, roster, state and host permissions", () => {
  const { db, r, run } = room();
  expect(invited(r, outsider)).toBeFalse();
  expect(invited(r, { ...teacher, id: "other" })).toBeFalse();
  expect(() => run(outsider, "join")).toThrow();
  expect(access(db, r.id, learner)).toBeFalse();
  expect(() => run(learner, "admit", { target: "a" })).toThrow();
  run(teacher, "admit", { target: "a" });
  expect(access(db, r.id, learner)).toBeTrue();
  run(teacher, "speak", { target: "a", value: true });
  expect(view(db, r, learner, "a").canSpeak).toBeTrue();
  run(teacher, "mute");
  expect(view(db, r, learner, "a").canSpeak).toBeFalse();
  run(teacher, "lock", { value: true });
  expect(() => run(peer, "join")).toThrow();
  run(teacher, "remove", { target: "a" });
  expect(access(db, r.id, learner)).toBeFalse();
  expect(() => run(learner, "join")).toThrow();
});
test("attendance excludes waiting, expired intervals and late exits from another tab", () => {
  const { db, r, run } = room();
  run(teacher, "admit", { target: "a" }, 10);
  run(learner, "beat", {}, 20);
  run(learner, "join", { tab: "new" }, 25);
  run(learner, "exit", {}, 26);
  run(learner, "exit", { tab: "new" }, 30);
  run(learner, "join", {}, 32);
  run(teacher, "admit", { target: "a" }, 33);
  run(learner, "beat", {}, 43);
  expect(() => run(learner, "beat", {}, 110)).toThrow();
  expect(attendance(db, r)[0]).toMatchObject({ seconds: 30, visits: 2 });
  expect(attendance(db, r)[1].seconds).toBe(0);
});
test("a heartbeat racing with the end of class returns the recap without adding time", () => {
  const { db, r, run } = room();
  run(teacher, "admit", { target: "a" }, 2);
  run(learner, "beat", {}, 12);
  run(teacher, "end", {}, 18);
  const final = attendance(db, r);
  expect(final[0]).toMatchObject({ present: false, seconds: 16, visits: 1 });
  run(learner, "beat", {}, 19);
  run(teacher, "beat", {}, 20);
  expect(view(db, r, learner, learner.id)).toMatchObject({
    ended: r.ended,
    joined: false,
    seconds: 16,
  });
  expect(attendance(db, r)).toEqual(final);
  expect(() => run(learner, "beat", { tab: "another" }, 21)).toThrow();
  expect(() => run(outsider, "beat", {}, 21)).toThrow();
  expect(() => run(learner, "join", {}, 21)).toThrow();
});
test("private doubts, answers, roster and active recordings are protected", () => {
  const { db, r, run } = room();
  run(teacher, "admit", { target: "a" });
  run(peer, "join");
  run(teacher, "admit", { target: "b" });
  run(learner, "doubt", { text: "Private", private: true });
  run(teacher, "poll", {
    text: "2 times 2",
    options: ["3", "4"],
    answer: 1,
    seconds: 20,
    chapter: "Quadratics",
  });
  const q = view(db, r, peer, "b");
  expect(q.doubts).toHaveLength(0);
  expect(q.people).toBeUndefined();
  expect(q.polls[0].answer).toBeUndefined();
  const vote = { poll: q.polls[0].id, choice: 0 };
  run(learner, "vote", vote);
  expect(() => run(learner, "vote", vote)).toThrow();
  expect(() => run(peer, "vote", vote, 21)).toThrow();
  expect(() => run(peer, "end")).toThrow();
  begin(r, "video/webm", "teacher");
  expect(() => run(teacher, "end")).toThrow();
  r.records[0].done = Date.now();
  run(teacher, "end", {}, 20);
  expect(access(db, r.id, learner)).toBeFalse();
  expect(db.mistakes[0].userId).toBe("a");
  expect(db.tasks).toHaveLength(1);
  expect(() => run(teacher, "join")).toThrow();
});
test("timed papers enforce saved answers at expiry, skip blanks, and grade exactly once", () => {
  const { db } = room();
  const paper = { ...newExam("main", [], 0), userId: "a" };
  const [first, second, third] = paper.items;
  expect(paper.items).toHaveLength(25);
  expect(newExam("advanced").items.filter((x) => x.multiple)).toHaveLength(6);
  expect(() => saveExam(db, peer, paper, {}, 1)).toThrow();
  saveExam(
    db,
    learner,
    paper,
    {
      answers: {
        [first.id]: first.answer,
        [second.id]: second.answer === "A" ? "B" : "A",
      },
    },
    100,
  );
  expect(
    saveExam(
      db,
      learner,
      paper,
      { answers: { [third.id]: third.answer } },
      paper.deadline,
    ),
  ).toBeTrue();
  saveExam(db, learner, paper, {}, paper.deadline + 1);
  expect(paper.result.score).toBe(3);
  expect(db.scores).toHaveLength(2);
  expect(analysis(db, "a").weak).toBe(second.chapter);
});
test("reject malformed board geometry and unsafe page coordinates", () => {
  const line = {
    points: [[10, 12]],
    page: 0,
    tool: "Line",
    width: 2,
    color: "#112255",
    group: "stroke",
  };
  expect(validInk(line)).toBeTrue();
  for (const bad of [
    { points: [[NaN, 1]] },
    { points: [[1, 1e10]] },
    { page: -1 },
    { tool: "HTML" },
  ])
    expect(validInk({ ...line, ...bad })).toBeFalsy();
});
