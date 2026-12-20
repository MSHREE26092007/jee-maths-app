import fs from "node:fs";
import { randomUUID as uid, randomBytes, scryptSync } from "node:crypto";
import { cookies } from "next/headers";
import { day } from "@/data/jeeData";
export { uid };
export type Row = Record<string, any>;
export type DB = Record<string, Row[]>;
const file = ".data/db.json";
export function hash(p: string, s = randomBytes(16).toString("hex")) {
  return s + ":" + scryptSync(p, s, 64).toString("hex");
}
export function readDb(): DB {
  if (fs.existsSync(file)) {
    const db = JSON.parse(fs.readFileSync(file, "utf8"));
    if (
      !process.env.ADMIN_EMAIL ||
      !process.env.ADMIN_PASSWORD ||
      db.users.some((u) => u.role === "admin")
    )
      return db;
    const email = process.env.ADMIN_EMAIL.toLowerCase();
    if (!db.users.some((u) => u.email === email)) {
      db.users.push({
        id: uid(),
        name: "Administrator",
        email,
        password: hash(process.env.ADMIN_PASSWORD),
        role: "admin",
      });
      save(db);
    }
    return db;
  }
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
  const { ADMIN_EMAIL: e, ADMIN_PASSWORD: p } = process.env;
  if (e && p)
    db.users.push({
      id: uid(),
      name: "Administrator",
      email: e.toLowerCase(),
      password: hash(p),
      role: "admin",
    });
  save(db);
  return db;
}
function save(db: DB) {
  fs.mkdirSync(".data", { recursive: true });
  fs.writeFileSync(file + ".tmp", JSON.stringify(db), { mode: 0o600 });
  fs.renameSync(file + ".tmp", file);
}
export function mutateDb<T>(fn: (db: DB) => T) {
  const db = readDb(),
    result = fn(db);
  save(db);
  return result;
}
export function user(db: DB, key?: string) {
  const s = db.sessions.find((x) => x.id === key && x.until > Date.now());
  return db.users.find((x) => x.id === s?.userId);
}
export async function getSessionUser() {
  const key = (await cookies()).get("session")?.value;
  return user(readDb(), key);
}
export const staff = (u: Row) => ["teacher", "admin"].includes(u.role);
export function notify(db: DB, userId: string, text: string) {
  db.notifications.unshift({ userId, text, date: day() });
}
export function logEvent(db: DB, u: Row, kind: string, text: string) {
  db.events.unshift({ userId: u.id, kind, text, date: day() });
  db.users
    .filter(staff)
    .forEach((t) => notify(db, t.id, u.name + " · " + text));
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
