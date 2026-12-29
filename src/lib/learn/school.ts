import { assigned, canTeach } from "../permissions";
import { day } from "@/data/jeeData";
import {
  computeStreak,
  hash,
  notify,
  staff,
  uid,
  userXp,
  type DB,
  type Row,
} from "../db";
import { addClass } from "../studio";
import { syllabus } from "./topics";
import {
  ensure,
  paper,
  roundAction,
  roundView,
  signature,
  week,
} from "./rounds";
const clean = (v: unknown, n = 120) =>
  typeof v === "string" ? v.trim().slice(0, n) : "";
const can = (x: Row, u: Row) =>
  staff(u) && (x.owner === u.id || u.role === "admin");
const mail = (s: unknown) => clean(s, 190).toLowerCase();
const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
function stats(db: DB, u: Row, start: string, end: string) {
  const inRange = (x: Row) =>
    x.userId === u.id && x.date >= start && x.date < end;
  const scores = (db.scores || []).filter(inRange),
    events = db.events.filter(inRange);
  const days = new Set(
    events
      .filter((x) =>
        ["practice", "mock", "revision", "flashcard"].includes(x.kind),
      )
      .map((x) => x.date),
  );
  const correct = scores.filter((x) => x.correct).length;
  const accuracy = scores.length
    ? Math.round((100 * correct) / scores.length)
    : null;
  const topics = [...new Set<string>(scores.map((x) => x.chapter))]
    .map((topic) => {
      const qs = scores.filter((q) => q.chapter === topic);
      return {
        topic,
        count: qs.length,
        missed: qs.filter((q) => !q.correct).length,
      };
    })
    .sort((a, b) => b.missed - a.missed);
  const classes = db.rooms.filter(
    (x) =>
      !x.parent &&
      x.roster?.includes(u.id) &&
      x.started &&
      new Date(x.started + 19800000).toISOString().slice(0, 10) >= start &&
      new Date(x.started + 19800000).toISOString().slice(0, 10) < end,
  );
  return {
    name: u.name,
    days: days.size,
    total: scores.length,
    correct,
    accuracy,
    topics,
    start,
    end,
    xp: userXp(events),
    attended: classes.filter((r) => r.members?.[u.id]?.ms > 0).length,
    classes: classes.length,
    minutes: Math.round(
      classes.reduce((sum, r) => sum + (r.members?.[u.id]?.ms || 0), 0) / 60000,
    ),
    revision: db.mistakes.filter(
      (m) => m.userId === u.id && m.status !== "mastered" && m.dueAt <= day(),
    ).length,
  };
}
export function schoolView(db: DB, u: Row) {
  const base = {
    role: u.role,
    owner: u.id,
    today: day(),
    now: Date.now(),
    pushKey: db.webConfig?.[0]?.publicKey,
  };
  if (u.role === "parent") {
    const child = db.users.find(
      (x) => x.role === "student" && x.id === u.child,
    );
    return {
      ...base,
      reports: child
        ? Array.from({ length: 8 }, (_, i) =>
            stats(db, child, week(i), week(i - 1)),
          )
        : [],
    };
  }
  const batches = (db.batches || []).filter((x) => can(x, u));
  const work = (db.homework || []).filter(
    (x) => can(x, u) || (u.role === "student" && x.roster.includes(u.id)),
  );
  if (staff(u)) {
    const learners = db.users.filter((x) => canTeach(u, x));
    const allowed = new Set(learners.map(x => x.id));
    const scoped = (ids: string[]) => ids.filter(id => allowed.has(id));
    return {
      ...base,
      batches: batches.map(b => ({
        ...b, roster: scoped(b.roster), pending: u.role === "admin" ? b.pending : [],
      })),
      learners: learners.map((x) => ({
        id: x.id,
        name: x.name,
        email: x.email,
        ...stats(db, x, day(-6), day(1)),
      })),
      work: work.map(h => ({
        ...h, roster: scoped(h.roster),
        entries: Object.fromEntries(Object.entries(h.entries).filter(([id]) => allowed.has(id))),
      })),
      usage: u.role !== "admin" ? undefined : {
        requests: db.users.reduce(
          (sum, x) =>
            sum +
            (x.tutorTimes || []).filter((t: number) => t > Date.now() - 3600000)
              .length,
          0,
        ),
        files: db.rooms.reduce(
          (n, r) =>
            n +
            [...(r.records || []), ...(r.assets || [])].reduce(
              (s, x) => s + (x.size || 0),
              0,
            ),
          0,
        ),
        state: Buffer.byteLength(JSON.stringify(db)),
      },
    };
  }
  ensure(u.role === "student");
  const mine = (x: Row) => x.userId === u.id;
  const events = db.events.filter(mine);
  return {
    ...base,
    xp: userXp(events),
    streak: computeStreak(events),
    target: u.target || 10,
    examDate: u.examDate || "",
    ranked: !!u.ranked,
    todayCount: (db.scores || []).filter((x) => mine(x) && x.date === day())
      .length,
    summary: stats(db, u, day(-6), day(1)),
    flash: u.flash || {},
    notes: u.eduNotes || [],
    work: work.map(({ id, title, task, due, label, entries }) => ({
      id,
      title,
      task,
      due,
      label,
      submission: entries[u.id],
    })),
    ...roundView(db, u),
  };
}

export function activate(db: DB, b: Row) {
  const email = mail(b.email),
    pass = clean(b.password, 256);
  ensure(
    validEmail(email) &&
      pass.length >= 10 &&
      typeof b.token === "string" &&
      b.token.length >= 20,
    "Check the invitation, email and password.",
  );
  const batch = db.batches?.find((x) =>
    x.pending.some(
      (p: Row) =>
        p.email === email && p.token === b.token && p.expires > Date.now(),
    ),
  );
  ensure(
    batch && !db.users.some((x) => x.email === email),
    "Invitation invalid or expired. Existing students can ask faculty to add their account.",
  );
  const invite = batch.pending.find((p: Row) => p.email === email);
  const u = {
    id: uid(),
    role: "student",
    name: invite.name,
    email,
    password: hash(pass),
    plan: "Essential",
  };
  db.users.push(u);
  batch.roster.push(u.id);
  batch.pending = batch.pending.filter((x: Row) => x.email !== email);
  notify(db, u.id, "You joined " + batch.name + ". Open the learning centre.");
}
export function act(db: DB, u: Row, b: Row): Row {
  const action = b.action;
  if (["start", "save", "finish", "cancel", "expire"].includes(action)) {
    roundAction(db, u, b);
    return {};
  }
  if (action === "goal") {
    ensure(
      u.role === "student" &&
        Number.isInteger(b.target) &&
        b.target >= 1 &&
        b.target <= 100,
    );
    const examDate = clean(b.examDate, 10);
    ensure(
      !examDate ||
        (/^\d{4}-\d{2}-\d{2}$/.test(examDate) &&
          Number.isFinite(Date.parse(examDate))),
      "Choose your exam date.",
    );
    Object.assign(u, { target: b.target, examDate, ranked: !!b.ranked });
    return {};
  }
  if (action === "flash") {
    ensure(
      u.role === "student" && Number.isInteger(b.index) && syllabus[b.index],
    );
    const cards = (u.flash ??= {});
    cards[b.index] = { due: day(b.ok ? 3 : 1), ok: !!b.ok, date: day() };
    if (
      !db.events.some(
        (x) => x.userId === u.id && x.date === day() && x.cardIndex === b.index,
      )
    )
      db.events.unshift({
        userId: u.id,
        kind: "flashcard",
        date: day(),
        cardIndex: b.index,
        text: "Formula review · " + syllabus[b.index][1],
      });
    return {};
  }
  if (action === "note") {
    ensure(
      u.role === "student" &&
        b.owner === u.id &&
        clean(b.text, 2400) &&
        /^[a-z0-9-]{36}$/.test(b.id),
    );
    const notes = (u.eduNotes ??= []);
    if (!notes.some((n: Row) => n.id === b.id)) {
      ensure(notes.length < 80, "Delete a saved note before adding more.");
      notes.unshift({ id: b.id, text: clean(b.text, 2400), date: day() });
    }
    return {};
  }
  if (action === "dropNote") {
    ensure(u.role === "student");
    u.eduNotes = (u.eduNotes || []).filter((n: Row) => n.id !== b.id);
    return {};
  }
  if (action === "answer") {
    const h = db.homework?.find((x) => x.id === b.id);
    ensure(
      u.role === "student" &&
        h?.roster.includes(u.id) &&
        clean(b.text, 5000) &&
        !h.entries[u.id]?.graded,
      "Enter an answer. Graded work is locked.",
    );
    h.entries[u.id] = { text: clean(b.text, 5000), date: day() };
    const owner = db.users.find(x => x.id === h.owner);
    if (!owner || !canTeach(owner, u)) return {};
    notify(db, h.owner, "Homework submitted · " + h.title, u.id);
    return { push: [h.owner] };
  }
  ensure(staff(u));
  if (action === "paper") return { paper: paper("Paper", b.unit, b.count) };
  if (action === "batch") {
    ensure(
      ["Class 11", "Class 12", "Repeater"].includes(b.year) &&
        clean(b.name, 80),
      "Enter a batch name and year.",
    );
    const id = uid();
    (db.batches ??= []).unshift({
      owner: u.id,
      id,
      name: clean(b.name, 80),
      year: b.year,
      roster: [],
      pending: [],
    });
    return { selected: id };
  }
  if (action === "grade") {
    const h = db.homework?.find((x) => x.id === b.id);
    const entry = h?.entries?.[b.student];
    ensure(
      h &&
        can(h, u) && assigned(u, b.student) &&
        entry &&
        h.roster.includes(b.student) &&
        Number.isInteger(b.score) &&
        b.score >= 0 &&
        b.score <= 100,
      "Use a mark from 0 to 100.",
    );
    Object.assign(entry, {
      graded: true,
      score: b.score,
      feedback: clean(b.feedback, 1600),
    });
    notify(db, b.student, "Feedback is ready · " + h.title);
    return { push: [b.student] };
  }
  const batch = db.batches?.find((x) => x.id === b.batch);
  ensure(batch && can(batch, u), "Select a batch you manage.");
  if (action === "import") {
    ensure(
      Array.isArray(b.rows) && b.rows.length > 0 && b.rows.length <= 100,
      "Choose between 1 and 100 learners.",
    );
    let added = 0,
      waiting = 0;
    for (const row of b.rows) {
      const email = mail(row.email);
      ensure(validEmail(email), "Check the email in each row.");
      const existing = db.users.find((x) => x.email === email);
      ensure(u.role === "admin" || (existing && canTeach(u, existing)),
        "Choose students assigned by the owner. Ask the owner to invite new learners.");
      ensure(
        !existing || existing.role === "student",
        "Import only student email addresses.",
      );
      if (existing) {
        batch.pending = batch.pending.filter((x: Row) => x.email !== email);
        if (!batch.roster.includes(existing.id)) {
          batch.roster.push(existing.id);
          notify(db, existing.id, "Added to " + batch.name);
          added++;
        }
      } else {
        ensure(clean(row.name, 90), "New students need a name and an email.");
        batch.pending = batch.pending.filter(
          (x: Row) => x.email !== email || x.expires > Date.now(),
        );
        if (!batch.pending.some((x: Row) => x.email === email)) {
          batch.pending.push({
            name: clean(row.name, 90),
            email,
            token: signature() + signature(),
            expires: Date.now() + 604800000,
          });
          waiting++;
        }
      }
    }
    return {
      message:
        added +
        " enrolled · " +
        waiting +
        " new invitations. Duplicates skipped.",
    };
  }
  if (action === "remove") {
    ensure(u.role === "admin" || (!b.token && assigned(u, b.student)));
    batch.roster = batch.roster.filter((id: string) => id !== b.student);
    batch.pending = batch.pending.filter((x: Row) => x.token !== b.token);
    return {};
  }
  const recipients = batch.roster.filter((id: string) => assigned(u, id));
  ensure(
    recipients.length && clean(b.title),
    "Choose enrolled students and enter a title.",
  );
  if (action === "schedule") {
    ensure(
      b.starts && Number.isFinite(Date.parse(b.starts + "+05:30")),
      "Select an IST start time.",
    );
    addClass(db, u, {
      title: b.title,
      starts: b.starts,
      roster: recipients,
      waiting: true,
    });
  } else {
    ensure(
      action === "assign" &&
        clean(b.task, 4000) &&
        /^\d{4}-\d{2}-\d{2}$/.test(b.due) &&
        b.due >= day(),
      "Include instructions and a due date from today onwards.",
    );
    (db.homework ??= []).unshift({
      id: uid(),
      owner: u.id,
      title: clean(b.title),
      label: batch.name,
      task: clean(b.task, 4000),
      due: b.due,
      roster: recipients,
      entries: {},
    });
    for (const student of recipients)
      notify(db, student, "New homework · " + clean(b.title));
  }
  return {
    push: recipients,
    message:
      action === "schedule"
        ? "Scheduled in Live classes."
        : "Homework published.",
  };
}
