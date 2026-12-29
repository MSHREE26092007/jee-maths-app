import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { courses, plans } from "@/data/jeeData";
import { type DB, type Row, hash, logEvent, uid } from "./db";
import { activate } from "./learn/school";

export const purpose = (value: unknown) =>
  value === "signup" || value === "invite" || value === "recover"
    ? value
    : null;
export type Purpose = NonNullable<ReturnType<typeof purpose>>;
export function address(value: unknown) {
  const mail = typeof value === "string" ? value.trim().toLowerCase() : "";
  return mail.length <= 190 &&
    /^[^\s<>@,;]+@[^\s<>@,;]+\.[^\s<>@,;]+$/.test(mail)
    ? mail
    : "";
}

const minute = 60000;
const digest = (x: string) => createHash("sha256").update(x).digest("hex");
const invitation = (db: DB, email: string, token: unknown, now: number) =>
  typeof token === "string" &&
  db.batches?.some((b) =>
    b.pending.some(
      (p: Row) => p.email === email && p.token === token && p.expires > now,
    ),
  );

// Mutation runs under the Neon row lock. Deliver mail only after commit.
export function issueCode(
  db: DB,
  email: string,
  kind: Purpose,
  ip: string,
  token?: string,
  now = Date.now(),
) {
  const key = digest(ip);
  const log = (db.mailLog || []).filter((x) => now - x.at < 60 * minute);
  const recipient = digest(email);
  const byEmail = log.filter((x) => x.recipient === recipient);
  if (
    log.length >= 250 ||
    byEmail.length >= 5 ||
    byEmail.some((x) => now - x.at < minute) ||
    log.filter((x) => x.key === key).length >= 25
  )
    return null;
  db.mailLog = [...log, { at: now, key, recipient }];
  const account = db.users.find((x) => x.email === email);
  const eligible =
    kind === "recover"
      ? !!account
      : !account && (kind !== "invite" || invitation(db, email, token, now));
  const code = String(randomInt(10000000, 100000000));
  const proof = hash(code);
  db.mailCodes = (db.mailCodes || []).filter((x) => x.expires > now);
  if (!eligible) return null;
  const id = uid();
  db.mailCodes = db.mailCodes.filter((x) => x.email !== email);
  db.mailCodes.push({
    id,
    email,
    kind,
    proof,
    account: account?.id,
    tries: 0,
    expires: now + 10 * minute,
    invite: kind === "invite" ? digest(token) : undefined,
  });
  return { id, code };
}

export function finishCode(db: DB, b: Row, now = Date.now()) {
  const email = address(b.email),
    kind = purpose(b.kind);
  const challenge = db.mailCodes?.find(
    (x) => x.email === email && x.kind === kind,
  );
  const failure = "Invalid or expired code. Request a new code if needed.";
  if (
    !challenge ||
    challenge.expires <= now ||
    challenge.tries >= 5 ||
    typeof b.code !== "string" ||
    !/^\d{8}$/.test(b.code)
  )
    return failure;
  if (
    typeof b.password !== "string" ||
    b.password.trim().length < 10 ||
    b.password.length > 128
  )
    return "Use a password between 10 and 128 characters.";
  // Failed attempts must commit too, so return validation errors instead of throwing.
  challenge.tries++;
  const attempt = hash(b.code, challenge.proof.split(":")[0]);
  if (!timingSafeEqual(Buffer.from(attempt), Buffer.from(challenge.proof)))
    return failure;

  let u = db.users.find((x) => x.email === email);
  const password = b.password.trim();
  if (kind === "recover") {
    if (!u || u.id !== challenge.account) return failure;
    u.password = hash(password);
    db.sessions = db.sessions.filter((x) => x.userId !== u.id);
    u.devices = [];
  } else if (u) return failure;
  else if (kind === "invite") {
    if (
      !invitation(db, email, b.token, now) ||
      challenge.invite !== digest(b.token)
    )
      return failure;
    activate(db, { email, password, token: b.token });
    u = db.users.find((x) => x.email === email);
  } else {
    const name = typeof b.name === "string" ? b.name.trim().slice(0, 90) : "";
    if (!name) return "Enter your name.";
    u = {
      id: uid(),
      role: "student",
      email,
      password: hash(password),
      name,
      plan: plans.includes(b.plan) ? b.plan : plans[0],
      course: courses.some((c) => c[0] === b.course) ? b.course : courses[0][0],
    };
    db.users.push(u);
    logEvent(db, u, "enrollment", "Enrolled");
  }
  u.verifiedAt = now;
  db.mailCodes = db.mailCodes.filter((x) => x.email !== email);
  return null;
}
