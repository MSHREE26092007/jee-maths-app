import { test, expect } from "bun:test";
import { issueCode, finishCode } from "../src/lib/account-codes";
import { canTeach, canReadNotice, setStudents } from "../src/lib/permissions";
import { schoolView, act } from "../src/lib/learn/school";
import { addClass, host } from "../src/lib/studio";
import { logEvent } from "../src/lib/db";

const email = "person@example.test";
const base = {
  email,
  password: "test-strong-pass",
  name: "Student QA",
  kind: "signup",
};
const example = () => ({
  users: [],
  events: [],
  rooms: [],
  sessions: [],
  notifications: [],
  tasks: [],
  mistakes: [],
});
test("verification creates just one student and binds a code to the email and action", () => {
  const db = example();
  const { code } = issueCode(db, email, "signup", "local");
  expect(db.users).toHaveLength(0);
  expect(db.mailCodes[0].code).toBeUndefined();
  expect(issueCode(db, email, "signup", "local")).toBeNull();
  expect(
    finishCode(db, { ...base, code, email: "other@example.test" }),
  ).toBeTruthy();
  expect(finishCode(db, { ...base, code, kind: "recover" })).toBeTruthy();
  expect(finishCode(db, { ...base, code, role: "admin" })).toBeNull();
  expect(db.users[0].role).toBe("student");
  expect(db.users[0].verifiedAt).toBeTruthy();
  expect(finishCode(db, { ...base, code })).toBeTruthy();
});
test("recovery preserves owner role, revokes every owner session, and consumes the code", () => {
  const db = example();
  db.users.push({ id: "a", email, role: "admin", devices: [{}] });
  db.sessions = [{ userId: "a" }, { userId: "b" }, { userId: "a" }];
  const { code } = issueCode(db, email, "recover", "local");
  const b = { ...base, kind: "recover", code };
  expect(finishCode(db, b)).toBeNull();
  expect(db.users[0].role).toBe("admin");
  expect(db.sessions).toEqual([{ userId: "b" }]);
  expect(db.users[0].devices).toEqual([]);
  expect(finishCode(db, b)).toBeTruthy();
});
test("expired, superseded and repeatedly mistyped codes are refused", () => {
  const db = example();
  const first = issueCode(db, email, "signup", "local", undefined, 0);
  expect(finishCode(db, { ...base, code: first.code }, 600000)).toBeTruthy();
  const next = issueCode(db, email, "signup", "local", undefined, 600000);
  expect(db.mailCodes[0].id).not.toBe(first.id);
  for (let i = 0; i < 5; i++)
    expect(finishCode(db, { ...base, code: "00000000" }, 601000)).toBeTruthy();
  expect(finishCode(db, { ...base, code: next.code }, 601100)).toBeTruthy();
  expect(db.users).toHaveLength(0);
});
test("teacher access requires owner approval, including imports, past work, notifications and rooms", () => {
  const db = example();
  const t = { id: "t", role: "teacher" },
    s = { id: "s", role: "student", email, name: "Student" },
    a = { id: "owner", role: "admin" };
  db.users = [t, s, a];
  expect(setStudents(db, t, t, ["s"])).toBeFalse();
  expect(setStudents(db, a, t, ["owner"])).toBeFalse();
  expect(canTeach(t, s)).toBeFalse();
  const { selected: batch } = act(db, t, {
    action: "batch",
    name: "Test",
    year: "Repeater",
  });
  const add = { action: "import", batch, rows: [{ email }] };
  expect(() => act(db, t, add)).toThrow();
  expect(() => addClass(db, t, { title: "Algebra", roster: ["s"] })).toThrow();
  expect(setStudents(db, a, t, ["s"])).toBeTrue();
  act(db, t, add);
  const room = addClass(db, t, { title: "Algebra", roster: ["s"] });
  expect(host(room, t)).toBeTrue();
  logEvent(db, s, "practice", "Private note");
  const notice = db.notifications.find(
    (n) => n.learner === "s" && n.userId === "t",
  );
  expect(canReadNotice(notice, t)).toBeTrue();
  db.homework = [
    {
      id: "h",
      owner: "t",
      roster: ["s"],
      entries: { s: { text: "Private answer" } },
    },
  ];
  db.sessions = [{ userId: "t" }];
  expect(setStudents(db, a, t, [])).toBeTrue();
  expect(db.sessions).toHaveLength(0);
  expect(canReadNotice(notice, t)).toBeFalsy();
  expect(host(room, t)).toBeFalse();
  expect(() =>
    act(db, t, { action: "grade", id: "h", student: "s", score: 30 }),
  ).toThrow();
  const view = schoolView(db, t);
  expect(view.learners).toHaveLength(0);
  expect(view.work[0].entries).toEqual({});
  expect(view.batches[0].roster).toEqual([]);
  expect(view.usage).toBeUndefined();
});
