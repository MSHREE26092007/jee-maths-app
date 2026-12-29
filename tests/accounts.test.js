import { test, expect } from "bun:test";
import {
  issueCode,
  finishCode,
  finishOwnerSetup,
} from "../src/lib/account-codes";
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
test("one-time setup signs in only the matching unverified owner and invalidates the backup code", () => {
  const db = example();
  const owner = { id: "a", email, role: "admin" };
  db.users.push(owner);
  db.sessions.push({ userId: "a", id: "old" });
  const { setup, code } = issueCode(
    db,
    email,
    "recover",
    "local",
    undefined,
    1,
  );
  expect(setup).toHaveLength(43);
  expect(JSON.stringify(db)).not.toContain(setup);
  const data = { ...base, setup, kind: "recover" };
  expect(
    finishOwnerSetup(db, { ...data, setup: "x".repeat(43) }, 2),
  ).toBeNull();
  expect(finishOwnerSetup(db, { ...data, password: "short" }, 2)).toBeNull();
  expect(finishOwnerSetup(db, data, 1800001)).toBeNull();
  expect(finishCode(db, { ...data, code }, 600001)).toBeTruthy();
  const later = structuredClone(db);
  expect(finishOwnerSetup(later, data, 1799999)).toBeTruthy();
  owner.role = "student";
  expect(finishOwnerSetup(db, data, 2)).toBeNull();
  owner.role = "admin";
  owner.email = "changed@example.test";
  expect(finishOwnerSetup(db, data, 2)).toBeNull();
  owner.email = email;
  const id = finishOwnerSetup(db, data, 2);
  expect(id).toBeTruthy();
  expect(id).not.toBe("old");
  expect(db.sessions).toEqual([{ id, userId: "a", until: 604800002 }]);
  expect(owner.verifiedAt).toBe(2);
  expect(finishOwnerSetup(db, data, 3)).toBeNull();
  expect(finishCode(db, { ...data, code }, 3)).toBeTruthy();
  expect(
    issueCode(db, email, "recover", "local", undefined, 60002).setup,
  ).toBeUndefined();
});
test("a restricted sender cannot issue a recovery code for a student", () => {
  const db = example();
  db.users.push({ id: "student", email, role: "student", verifiedAt: 1 });
  expect(
    issueCode(db, email, "recover", "local", undefined, 10, true),
  ).toBeNull();
  expect(db.mailCodes).toHaveLength(0);
});
test("student recovery has no owner link and the backup code consumes an owner link", () => {
  const db = example();
  db.users.push({ id: "s", email, role: "student" });
  expect(
    issueCode(db, email, "recover", "local", undefined, 1).setup,
  ).toBeUndefined();
  expect(finishOwnerSetup(db, base, 2)).toBeNull();
  db.users[0].role = "admin";
  const { setup, code } = issueCode(
    db,
    email,
    "recover",
    "local",
    undefined,
    60002,
  );
  expect(finishCode(db, { ...base, kind: "recover", code }, 60003)).toBeNull();
  expect(finishOwnerSetup(db, { ...base, setup }, 60004)).toBeNull();
  expect(db.sessions).toHaveLength(0);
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
