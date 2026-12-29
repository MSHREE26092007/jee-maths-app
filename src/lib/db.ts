import { mailConfigured } from "./account-mail";
import { canTeach } from "./permissions";
import { sql, init, update, unconfigured } from "./storage";
import fs from "node:fs";
import { randomUUID as uid, randomBytes, scryptSync } from "node:crypto";
import { cookies } from "next/headers";
import { day } from "@/data/jeeData";
export { uid };
export type Row = Record<string, any>;
export type DB = Record<string, Row[]>;
const file = ".data/db.json";
// The only automatic sign-ups are for isolated, local test servers.
export const verifyAccounts = !!process.env.VERCEL || !!sql || process.env.APEX_VERIFY_EMAIL === "1";
// Only the explicitly staged, student-only rollout keeps the previous
// self-study login available while the sender is awaiting approval.
// It cannot grant a faculty assignment, parent link or an owner session.
export const studentTransition = verifyAccounts &&
  process.env.APEX_STUDENT_TRANSITION === "1" && !mailConfigured();
export function loginAllowed(u: Row) {
  return !verifyAccounts || !!u.verifiedAt || (studentTransition && u.role === "student");
}
export function hash(p: string, s = randomBytes(16).toString("hex")) {
  return s + ":" + scryptSync(p, s, 64).toString("hex");
}
function bootstrap(db: DB) {
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (
    !ADMIN_EMAIL ||
    !ADMIN_PASSWORD ||
    db.users.some((x) => x.role === "admin")
  )
    return false;
  const email = ADMIN_EMAIL.toLowerCase();
  if (db.users.some((x) => x.email === email)) return false;
  db.users.push({
    id: uid(),
    name: "Administrator",
    email,
    password: hash(ADMIN_PASSWORD),
    role: "admin",
  });
  return true;
}
function empty(): DB {
  const db: DB = {
    users: [],
    sessions: [],
    events: [],
    mistakes: [],
    cards: [],
    tasks: [],
    attempts: [],
    notifications: [],
    bookmarks: [],
    posts: [],
    rooms: [],
    messages: [],
  };

  return db;
}
function local() {
  const exists = fs.existsSync(file);
  const db = exists ? JSON.parse(fs.readFileSync(file, "utf8")) : empty();
  if (bootstrap(db) || !exists) save(db);
  return db;
}
export async function readDb(): Promise<DB> {
  if (unconfigured) return empty();
  if (!sql) return local();
  await init();
  const [row] = await sql`SELECT data FROM apex_state WHERE id=1`;
  if (
    row?.data.users &&
    (!process.env.ADMIN_EMAIL ||
      !process.env.ADMIN_PASSWORD ||
      row.data.users.some(
        (x) =>
          x.role === "admin" ||
          x.email === process.env.ADMIN_EMAIL.toLowerCase(),
      ))
  )
    return row.data;
  return update(empty, (db) => {
    bootstrap(db);
    return db;
  });
}
function save(db: DB) {
  fs.mkdirSync(".data", { recursive: true });
  fs.writeFileSync(file + ".tmp", JSON.stringify(db), { mode: 0o600 });
  fs.renameSync(file + ".tmp", file);
}
export async function mutateDb<T>(
  fn: (db: DB) => T,
  upload?: { id: string; bytes: Buffer },
): Promise<T> {
  if (unconfigured) throw Error("Account storage is not configured");
  if (sql)
    return update(
      empty,
      (db) => {
        bootstrap(db);
        return fn(db);
      },
      upload,
    );
  const db = local(),
    result = fn(db);
  if (upload && db.posts.some((x) => x.file === upload.id))
    fs.writeFileSync(".data/" + upload.id, upload.bytes, { mode: 0o600 });
  save(db);
  return result;
}
export function user(db: DB, key?: string) {
  const s = db.sessions.find((x) => x.id === key && x.until > Date.now());
  return db.users.find((x) => x.id === s?.userId && loginAllowed(x));
}
export async function pageSession() {
  const key = (await cookies()).get("session")?.value;
  // Never wake the database or provision an admin for anonymous page views.
  if (!key) return { db: empty(), me: undefined };
  const db = await readDb();
  return { db, me: user(db, key) };
}
export const staff = (u: Row) => ["teacher", "admin"].includes(u.role);
export function notify(db: DB, userId: string, text: string, learner?: string) {
  db.notifications.unshift({ userId, text, date: day(), learner, general: !learner });
}
export function logEvent(db: DB, u: Row, kind: string, text: string) {
  db.events.unshift({ userId: u.id, kind, text, date: day() });
  db.users
    .filter((t) => canTeach(t, u))
    .forEach((t) => notify(db, t.id, u.name + " · " + text, u.id));
}
// Account and planning actions appear in the feed but do not earn study credit.
const earnsCredit = (e: Row) =>
  ["practice", "mock", "revision", "flashcard"].includes(e.kind);
export function computeStreak(events: Row[]) {
  const d = new Set(events.filter(earnsCredit).map((e) => e.date));
  let i = d.has(day()) ? 0 : 1,
    start = i;
  while (d.has(day(-i))) i++;
  return i - start;
}
export const userXp = (events: Row[]) => events.filter(earnsCredit).length * 10;
