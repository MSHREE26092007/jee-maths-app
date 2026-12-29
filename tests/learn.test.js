import { test, expect } from "bun:test";
import { act, schoolView, activate } from "../src/lib/learn/school";
import { roundAction, roundView, week, paper } from "../src/lib/learn/rounds";
import { syllabus, exercise } from "../src/lib/learn/topics";
import {
  addClass,
  operate,
  view,
  invited,
  attendance,
} from "../src/lib/studio";
import katex from "katex";

function setup() {
  const [faculty, a, b, other] = [
    "teacher",
    "student",
    "student",
    "teacher",
  ].map((role, id) => ({
    id: String(id),
    role,
    name: "Account " + id,
    email: id + "@example.test",
  }));
  faculty.studentIds = [a.id, b.id];
  const db = {
    users: [faculty, a, b, other],
    messages: [],
    rooms: [],
    events: [],
    tasks: [],
    mistakes: [],
    notifications: [],
  };
  return { db, faculty, a, b, other };
}
test("all curriculum drills render with numerical keys and the correct question formats", () => {
  expect(syllabus.length).toBe(31);
  for (let i = 0; i < syllabus.length; i++) {
    for (const applied of [false, true])
      for (const n of [2, 7, 49]) {
        const q = exercise(i, n, 5, applied);
        expect(Number.isInteger(+q.answer)).toBeTrue();
        for (const m of q.front.matchAll(/\$([^$]+)\$/g))
          katex.renderToString(m[1], { throwOnError: true });
      }
  }
  const main = paper("Main", -1, 25),
    adv = paper("Advanced", -1, 18);
  expect(main.filter((q) => q.options).length).toBe(20);
  expect(adv.filter((q) => q.multiple).length).toBe(6);
  expect(() => paper("Main", 32, 5)).toThrow();
});
test("student papers hide keys, time each question and grade once at expiry", () => {
  const { db, a, b } = setup(),
    t = Date.now();
  roundAction(db, a, { action: "start", mode: "Main" }, t);
  const r = db.rounds[0];
  expect(roundView(db, a, t).active.items[0].answer).toBeUndefined();
  expect(roundView(db, b, t).active).toBeNull();
  const save = {
    action: "save",
    id: r.id,
    at: 0,
    answer: r.items[0].answer,
    next: 1,
  };
  roundAction(db, a, save, t + 5300);
  expect(r.seconds[0]).toBe(5.3);
  roundAction(
    db,
    a,
    { ...save, at: 1, answer: r.items[1].answer },
    r.until + 12,
  );
  expect(r.result.score).toBe(4);
  roundAction(db, a, { action: "expire" }, r.until + 500);
  expect(db.scores.length).toBe(1);
});
test("duels have a shared clock and weekly standings require opt-in", () => {
  const { db, a, b } = setup(),
    t = Date.now();
  roundAction(db, a, { action: "start", mode: "Duel" }, t);
  const one = db.rounds[0];
  expect(roundView(db, a, t).active.items).toHaveLength(0);
  roundAction(
    db,
    b,
    { action: "start", mode: "Duel", code: one.code },
    t + 1500,
  );
  const two = db.rounds[0];
  expect(one.until).toBe(two.until);
  expect(one.items).toEqual(two.items);
  expect(roundView(db, a, t + 1500).active.items).toHaveLength(0);
  for (const [u, r] of [
    [a, one],
    [b, two],
  ])
    roundAction(
      db,
      u,
      { action: "finish", at: 0, id: r.id, answer: r.items[0].answer },
      t + 8000,
    );
  expect(roundView(db, a).results[0].opponent).toBe(4);
  const monday = Date.parse(week() + "T11:00:00+05:30");
  roundAction(db, a, { action: "start", mode: "Weekly" }, monday);
  const r = db.rounds[0];
  roundAction(
    db,
    a,
    { action: "finish", at: 0, id: r.id, answer: r.items[0].answer },
    monday + 1000,
  );
  expect(roundView(db, a).board).toHaveLength(0);
  a.ranked = true;
  expect(roundView(db, b).board[0].name).not.toBe(a.name);
  expect(() =>
    roundAction(db, a, { action: "start", mode: "Weekly" }, monday + 3000),
  ).toThrow();
});
test("rosters, private graded work, one-time invitations and linked reports", () => {
  const { db, a, b, faculty, other } = setup();
  const { selected: batch } = act(db, faculty, {
    action: "batch",
    name: "Evening",
    year: "Repeater",
  });
  act(db, faculty, {
    action: "import",
    batch,
    rows: [{ email: a.email }],
  });
  const inviteRows = [{ name: "New learner", email: "new@example.test" }];
  expect(() => act(db, faculty, {action:"import", batch, rows:inviteRows})).toThrow();
  act(db, {id:"owner",role:"admin"}, {
    action:"import",batch,rows:inviteRows,
  });
  const token = db.batches[0].pending[0].token;
  const invite = {
    token,
    email: "new@example.test",
    password: "test-login-only",
  };
  activate(db, invite);
  expect(() => activate(db, invite)).toThrow();
  expect(() =>
    act(db, other, { action: "import", batch, rows: [{ email: b.email }] }),
  ).toThrow();
  act(db, faculty, {
    action: "assign",
    batch,
    title: "Example",
    task: "Evaluate x",
    due: "2099-01-01",
  });
  const id = db.homework[0].id;
  expect(schoolView(db, b).work).toHaveLength(0);
  expect(() => act(db, b, { action: "answer", id, text: "1" })).toThrow();
  act(db, a, { action: "answer", id, text: "4" });
  expect(() =>
    act(db, other, { action: "grade", id, student: a.id, score: 100 }),
  ).toThrow();
  act(db, faculty, { action: "grade", id, student: a.id, score: 95 });
  expect(schoolView(db, a).work[0].submission.score).toBe(95);
  expect(schoolView(db, a).work[0].entries).toBeUndefined();
  expect(schoolView(db, { role: "parent", child: a.id }).reports[0].name).toBe(
    a.name,
  );
  expect(schoolView(db, { role: "parent" }).reports).toHaveLength(0);
  expect(() =>
    act(db, b, { action: "note", owner: a.id, text: "a", id: "a".repeat(36) }),
  ).toThrow();
});
test("anonymous view and separate breakouts preserve learner privacy and count time once", () => {
  const { db, a, b, faculty } = setup(),
    now = Date.now();
  const r = addClass(db, faculty, {
    title: "Angles",
    roster: [a.id, b.id],
    waiting: false,
  });
  const run = (u, act, fields = {}, room = r, t = 0) =>
    operate(db, room, u, { act, tab: u.id, ...fields }, now + 1000 * t);
  for (const u of [faculty, a, b]) run(u, "join");
  run(a, "pulse", { value: "Understood" });
  expect(view(db, r, faculty, faculty.id).counts[0]).toBe(1);
  run(a, "doubt", { anonymous: true, text: "How?" });
  const anon = view(db, r, b, b.id).doubts[0];
  expect(anon.name).toBe("Anonymous");
  expect(anon.by).toBeUndefined();
  expect(view(db, r, faculty, faculty.id).doubts[0].by).toBe(a.id);
  run(faculty, "groups", { count: 2 });
  const g = db.rooms.find((x) => x.parent && invited(x, a));
  expect(invited(g, b)).toBeFalse();
  expect(() => run(b, "join", {}, g)).toThrow();
  run(a, "join", {}, g, 5);
  run(a, "beat", {}, g, 15);
  run(faculty, "closeGroups", {}, r, 20);
  expect(g.ended).toBeTruthy();
  expect(attendance(db, r)[0].seconds).toBe(20);
  r.records = [{ id: "clip", started: now, done: now + 10000 }];
  run(faculty, "end", {}, r, 21);
  run(faculty, "chapter", { record: "clip", text: "Area", seconds: 1 });
  run(a, "timeDoubt", { record: "clip", text: "Please explain", seconds: 4 });
  expect(view(db, r, b, b.id).doubts).toHaveLength(1);
  expect(view(db, r, a, a.id).records[0].chapters[0].title).toBe("Area");
  expect(() =>
    run(a, "chapter", { record: "clip", text: "Other", seconds: 0 }),
  ).toThrow();
});
