import { assigned, canTeach } from "./permissions";
import { day, chapters } from "@/data/jeeData";
import { DB, Row, uid, notify, staff } from "./db";
import { recordMistake, scheduleRevision } from "./learning-loop";

export class RoomError extends Error {}
export function requireRoom(
  condition: unknown,
  message = "Access denied",
): asserts condition {
  if (!condition) throw new RoomError(message);
}
const text = (v: unknown, max = 500) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
export const host = (r: Row, u: Row) =>
  staff(u) && (r.owner === u.id || (!r.owner && u.role === "admin")) &&
  (u.role === "admin" || [...(r.roster || []), ...(r.pastRoster || [])].every((id: string) => assigned(u, id)));
export const invited = (r: Row, u: Row) =>
  host(r, u) || (u.role === "student" && r.roster?.includes(u.id));
export const active = (m: Row, now = Date.now()) =>
  !!(m?.here && m.last > now - 35000);
export function access(db: DB, room: string, u: Row) {
  if (!u) return false;
  if (room === "board:" + u.id) return u.role === "student" || staff(u);
  const r = db.rooms.find((x) => x.id === room);
  if (!r || !invited(r, u) || r.ended) return false;
  const m = r.members?.[u.id];
  return !!(m?.admitted && active(m));
}
export function addClass(db: DB, u: Row, b: Row) {
  requireRoom(staff(u));
  const starts = b.starts ? Date.parse(b.starts + "+05:30") : Date.now();
  const roster = db.users.filter(
    (x) =>
      x.role === "student" &&
      Array.isArray(b.roster) &&
      b.roster.includes(x.id),
  );
  requireRoom(roster.every(x => canTeach(u, x)), "Choose only your assigned students.");
  requireRoom(
    Number.isFinite(starts) && text(b.title, 110),
    "Choose a title and valid IST start time",
  );
  requireRoom(
    !b.private || roster.length === 1,
    "Select one learner for an individual lesson",
  );
  const r: Row = {
    id: uid(),
    owner: u.id,
    title: text(b.title, 110),
    text: text(b.text, 1000),
    date: day(),
    starts,
    minutes: Math.max(10, Math.min(240, Number(b.minutes) || 60)),
    kind: "Class",
    roster: roster.map((x) => x.id),
    members: {},
    private: !!b.private,
    waiting: b.waiting !== false,
  };
  db.rooms.unshift(r);
  roster.forEach((x) => announce(db, r, x.id));
  return r;
}
function announce(db: DB, r: Row, id: string) {
  notify(
    db,
    id,
    r.title +
      " · " +
      new Date(r.starts).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) +
      " IST · Open Live classes",
  );
}
function mark(m: Row, now: number, here = true) {
  // Only credit observed, contiguous presence. Never count time between an expired tab and a new join.
  if (m.admitted && here) {
    if (active(m, now)) m.ms = (m.ms || 0) + Math.max(0, now - m.last);
    else {
      m.first ??= now;
      m.visits = (m.visits || 0) + 1;
    }
    m.seen = now;
  } else if (m.admitted && active(m, now)) {
    m.ms = (m.ms || 0) + Math.max(0, now - m.last);
    m.seen = now;
  }
  m.last = now;
  m.here = here;
}
export function attendance(db: DB, r: Row) {
  return db.users
    .filter((x) => r.roster?.includes(x.id))
    .map((x) => {
      const m = r.members?.[x.id] || {};
      return {
        id: x.id,
        name: x.name,
        first: m.first,
        seen: m.seen,
        seconds: Math.floor((m.ms || 0) / 1000),
        visits: m.visits || 0,
        present: !!(m.admitted && active(m)),
        waiting: !!(!m.admitted && active(m)),
        removed: !!m.removed,
        draw: !!m.draw,
        speak: !!m.speak,
      };
    });
}
export function view(db: DB, r: Row, u: Row, tab: string) {
  const teacher = host(r, u),
    m = r.members?.[u.id] || {},
    now = Date.now();
  const joined = !!(access(db, r.id, u) && m.tab === tab);
  const common = {
    parent: r.parent,
    ended: r.ended,
    started: r.started,
    locked: r.locked,
    joined,
    removed: m.removed,
    waiting: !!(!m.admitted && active(m) && m.tab === tab),
    replaced: !!(active(m) && m.tab !== tab),
    recording: r.records?.some((a: Row) => !a.done && a.updated > now - 60000),
    serverTime: now,
    seconds: Math.floor((m.ms || 0) / 1000),
  };
  if (!joined && !r.ended && !teacher) return common;
  const polls: Row[] = r.polls || [];
  const results = polls.filter((p) => p.until <= now);
  const points = new Map<string, number>();
  for (const p of results)
    for (const [id, answer] of Object.entries(p.votes)) {
      points.set(id, (points.get(id) || 0) + Number(answer === p.answer));
    }
  const names = new Map(db.users.map((x) => [x.id, x.name]));
  return {
    ...common,
    groups: db.rooms
      .filter((x) => x.parent === r.id && !x.ended && invited(x, u))
      .map(({ id, title }) => ({ id, title })),
    pulse: m.pulse,
    counts: teacher
      ? ["Understood", "Confused", "Explain again"].map(
          (option) =>
            r.roster.filter(
              (id: string) =>
                r.members[id]?.pulse === option && active(r.members[id]),
            ).length,
        )
      : undefined,
    canSpeak: teacher || !!m.speak,
    canDraw: teacher || !!m.draw,
    drawing: Object.keys(r.members || {}).filter((id) => r.members[id].draw),
    speakers: Object.keys(r.members || {}).filter((id) => r.members[id].speak),
    people: teacher ? attendance(db, r) : undefined,
    notes: r.notes || "",
    page: r.page || 0,
    pages: r.pages || 1,
    records: (r.records || [])
      .filter((a: Row) => a.done || teacher)
      .map(({ id, started, done, size, updated, chapters = [] }: Row) => ({
        chapters,
        id,
        started,
        done,
        size,
        updated,
      })),
    reactions: (r.reactions || []).filter((x: Row) => x.at > now - 12000),
    doubts: (r.doubts || [])
      .filter((x: Row) => teacher || !x.private || x.by === u.id)
      .map((x: Row) =>
        x.anonymous && !teacher
          ? { ...x, name: "Anonymous", by: undefined }
          : x,
      ),
    polls: polls.map((p) => ({
      id: p.id,
      title: p.title,
      options: p.options,
      until: p.until,
      chapter: p.chapter,
      answer: teacher || p.until <= now ? p.answer : undefined,
      choice: p.votes[u.id],
      total: Object.keys(p.votes).length,
      counts:
        teacher || p.until <= now
          ? p.options.map(
              (_: string, i: number) =>
                Object.values(p.votes).filter((x) => x === i).length,
            )
          : undefined,
    })),
    leaders: [...points]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([id, score]) => ({ name: names.get(id), score })),
    lines: r.ended
      ? db.messages.filter(
          (x) => x.room === r.id && x.kind === "line" && !x.hidden,
        )
      : undefined,
  };
}
// Each breakout has its own signalling channel, board, media grant and roster.
function credit(db: DB, r: Row, id: string) {
  if (!r.parent) return;
  const sub = r.members?.[id],
    main = db.rooms.find((x) => x.id === r.parent)?.members?.[id];
  if (sub && main && sub.ms > 0) {
    main.ms = (main.ms || 0) + Math.max(0, sub.ms - (sub.transferred || 0));
    sub.transferred = sub.ms;
    main.seen = Math.max(main.seen || 0, sub.seen || 0);
  }
}
function closeGroups(db: DB, r: Row, now: number) {
  for (const g of db.rooms.filter((x) => !x.ended && x.parent === r.id)) {
    g.ended = now;
    for (const [id, m] of Object.entries<Row>(g.members)) {
      if (m.here) mark(m, now, false);
      credit(db, g, id);
    }
    for (const p of g.polls || []) p.until = Math.min(now, p.until);
  }
}
export function operate(db: DB, r: Row, u: Row, b: Row, now = Date.now()) {
  operateRoom(db, r, u, b, now);
  if (r.parent) for (const id of r.roster) credit(db, r, id);
}
function operateRoom(db: DB, r: Row, u: Row, b: Row, now: number) {
  const teacher = host(r, u),
    id = u.id,
    act = b.act;
  requireRoom(invited(r, u));
  // A heartbeat may already be in flight when the teacher ends the lesson.
  // Return the recap for that tab without extending attendance or rejoining.
  if (act === "beat" && r.ended && b.tab && r.members?.[id]?.tab === b.tab)
    return;
  r.members ??= {};
  r.roster ??= [];
  r.starts ??= now;
  const m = (r.members[id] ??= {});
  const target = db.users.find(
    (x) => x.id === b.target && x.role === "student" && (!teacher || canTeach(u,x)),
  );
  const member = target && (r.members[target.id] ??= {});
  if (teacher && target && ["remove", "unenroll"].includes(act)) {
    for (const g of db.rooms.filter((x) => x.parent === r.id)) {
      const sub = g.members[target.id];
      if (sub) {
        mark(sub, now, false);
        credit(db, g, target.id);
        sub.removed = true;
        sub.admitted = false;
      }
      if (g.roster.includes(target.id)) (g.pastRoster ??= []).push(target.id);
      g.roster = g.roster.filter((id: string) => id !== target.id);
    }
  }
  if (act === "enroll" || act === "unenroll") {
    requireRoom(teacher && target && !r.parent);
    if (act === "unenroll") {
      mark(member, now, false);
      if (r.roster.includes(target.id)) (r.pastRoster ??= []).push(target.id);
      delete r.members[target.id];
      r.roster = r.roster.filter((x: string) => x !== target.id);
    } else if (!r.roster.includes(target.id)) {
      requireRoom(
        !r.private || !r.roster.length,
        "Individual lessons allow one learner",
      );
      r.roster.push(target.id);
      announce(db, r, target.id);
    }
    return;
  }
  if (act === "notes") {
    requireRoom(teacher);
    r.notes = text(b.text, 6000);
    return;
  }
  if (act === "exit") {
    if (b.tab === m.tab && m.here) mark(m, now, false);
    return;
  }
  if (act === "chapter" || act === "timeDoubt") {
    const rec = r.records?.find((x: Row) => x.id === b.record && x.done);
    requireRoom(
      rec &&
        (r.ended ||
          teacher ||
          (m.admitted && active(m, now) && m.tab === b.tab)),
    );
    requireRoom(
      text(b.text) &&
        Number.isInteger(b.seconds) &&
        b.seconds >= 0 &&
        b.seconds <= (rec.done - rec.started) / 1000 + 2,
      "Choose a valid replay time and add text.",
    );
    if (act === "chapter") {
      requireRoom(teacher && (rec.chapters?.length || 0) < 150);
      rec.chapters = [
        ...(rec.chapters || []).filter((x: Row) => x.seconds !== b.seconds),
        { seconds: b.seconds, title: text(b.text, 120) },
      ].sort((x, y) => x.seconds - y.seconds);
    } else {
      requireRoom(!teacher && m.seen && !m.removed);
      (r.doubts ??= []).push({
        id: uid(),
        record: rec.id,
        seconds: b.seconds,
        private: true,
        name: u.name,
        by: id,
        text: text(b.text, 1000),
      });
      if (r.owner) notify(db, r.owner, "Replay question · " + r.title);
    }
    return;
  }
  if (act === "reply" && r.ended) {
    const doubt = r.doubts?.find((x: Row) => x.id === b.target);
    requireRoom(teacher && doubt && text(b.text));
    doubt.reply = text(b.text, 1200);
    notify(db, doubt.by, "Your question has a reply · " + r.title);
    return;
  }
  requireRoom(!r.ended, "Class has ended");
  if (act === "join") {
    requireRoom(
      text(b.tab, 100) && !m.removed,
      "You were removed by the teacher",
    );
    requireRoom(
      teacher || r.started,
      "Your teacher has not started this class yet",
    );
    requireRoom(teacher || !r.locked || active(m, now), "The room is locked");
    if (r.parent) {
      const main = db.rooms.find((x) => x.id === r.parent);
      requireRoom(
        main && !main.ended && invited(main, u) && !main.members[id]?.removed,
      );
      if (main.members[id]?.here) mark(main.members[id], now, false);
      if (!m.first) m.speak = m.draw = true;
    } else {
      for (const g of db.rooms.filter(
        (x) => x.parent === r.id && x.members?.[id]?.here,
      )) {
        mark(g.members[id], now, false);
        credit(db, g, id);
      }
    }
    if (teacher) r.started ??= now;
    m.tab = text(b.tab, 100);
    if (!active(m, now)) m.admitted = teacher || !r.waiting;
    if (teacher) m.speak = m.draw = true;
    mark(m, now);
    return;
  }
  requireRoom(
    m.tab === b.tab && active(m, now),
    "Session expired. Rejoin the class.",
  );
  if (act === "beat") {
    mark(m, now);
    return;
  }
  requireRoom(m.admitted);
  if (act === "pulse") {
    requireRoom(
      !teacher && ["Understood", "Confused", "Explain again"].includes(b.value),
    );
    m.pulse = b.value;
    return;
  }
  if (act === "resetPulse") {
    requireRoom(teacher);
    for (const member of Object.values<Row>(r.members)) delete member.pulse;
    return;
  }
  if (act === "groups" || act === "closeGroups") {
    requireRoom(teacher && !r.parent);
    if (act === "closeGroups") {
      closeGroups(db, r, now);
      return;
    }
    const ids = r.roster.filter(
      (key: string) => r.members[key]?.admitted && active(r.members[key], now),
    );
    requireRoom(
      Number.isInteger(b.count) &&
        b.count >= 2 &&
        b.count <= 8 &&
        b.count <= ids.length,
      "Admit at least one student per group first.",
    );
    requireRoom(
      !db.rooms.some((x) => x.parent === r.id && !x.ended),
      "Close the current groups first.",
    );
    requireRoom(
      !r.records?.some((x: Row) => !x.done && x.updated > now - 60000),
      "Stop recording before splitting the class.",
    );
    for (let i = 0; i < b.count; i++) {
      db.rooms.unshift({
        id: uid(),
        parent: r.id,
        owner: id,
        started: now,
        starts: now,
        minutes: r.minutes,
        kind: "Class",
        date: day(),
        title: r.title + " · Group " + (i + 1),
        members: {},
        waiting: false,
        roster: ids.filter((_: string, j: number) => j % b.count === i),
      });
    }
    return;
  }
  if (act === "react") {
    requireRoom(["👏", "👍", "💡", "Slower", "Repeat"].includes(b.text));
    r.reactions = [
      ...(r.reactions || []).slice(-9),
      { at: now, name: u.name, text: b.text },
    ];
    return;
  }
  if (act === "doubt") {
    requireRoom(text(b.text) || b.image, "Enter a question or attach a photo");
    requireRoom(
      !b.image ||
        r.assets?.some(
          (x: Row) => x.id === b.image && x.by === id && x.kind === "photo",
        ),
    );
    (r.doubts ??= []).push({
      id: uid(),
      text: text(b.text, 1200),
      image: b.image,
      by: id,
      name: u.name,
      private: !!b.private,
      anonymous: !!b.anonymous,
    });
    return;
  }
  if (act === "vote") {
    const p = r.polls?.at(-1);
    requireRoom(
      !teacher &&
        p &&
        p.id === b.poll &&
        now < p.until &&
        p.votes[id] === undefined &&
        Number.isInteger(b.choice) &&
        p.options[b.choice],
      "Poll closed or answer already saved",
    );
    p.votes[id] = b.choice;
    return;
  }
  requireRoom(teacher);
  if (["admit", "remove", "allow", "speak", "draw"].includes(act)) {
    requireRoom(target && r.roster.includes(target.id));
    if (act === "admit") {
      requireRoom(
        !member.admitted && active(member, now) && !member.removed,
        "Student left the queue",
      );
      member.here = false;
      member.admitted = true;
      mark(member, now);
    }
    if (act === "remove") {
      mark(member, now, false);
      member.removed = true;
      member.admitted = member.draw = member.speak = false;
    }
    if (act === "allow") member.removed = false;
    if (act === "speak" || act === "draw") member[act] = !!b.value;
    return;
  }
  switch (act) {
    case "mute":
      for (const key of r.roster)
        if (r.members[key]) r.members[key].speak = false;
      break;
    case "lock":
      r.locked = !!b.value;
      break;
    case "page": {
      const n = r.pages || 1;
      requireRoom(
        Number.isInteger(b.page) && b.page >= 0 && b.page <= n && b.page < 40,
      );
      r.pages = Math.max(n, b.page + 1);
      r.page = b.page;
      break;
    }
    case "reply": {
      const d = r.doubts?.find((x: Row) => x.id === b.target);
      requireRoom(d);
      d.reply = text(b.text, 1200) || "Answered in class";
      break;
    }
    case "poll": {
      const options = Array.isArray(b.options)
        ? b.options.map((x: string) => text(x, 180))
        : [];
      requireRoom(
        !r.polls?.length || r.polls.at(-1).until <= now,
        "Close the current poll first",
      );
      requireRoom(
        text(b.text) &&
          options.length >= 2 &&
          options.length <= 6 &&
          options.every(Boolean) &&
          Number.isInteger(b.answer) &&
          options[b.answer] &&
          chapters.includes(b.chapter),
        "Check the question, choices and correct answer",
      );
      (r.polls ??= []).push({
        id: uid(),
        title: text(b.text),
        chapter: b.chapter,
        options,
        answer: b.answer,
        until:
          now + 1000 * Math.max(10, Math.min(300, Number(b.seconds) || 60)),
        votes: {},
      });
      break;
    }
    case "closePoll":
      if (r.polls?.length)
        r.polls.at(-1).until = Math.min(now, r.polls.at(-1).until);
      break;
    case "end":
      requireRoom(
        !r.records?.some((x: Row) => !x.done && now - x.updated < 60000),
        "Stop and save the recording first",
      );
      closeGroups(db, r, now);
      r.ended = now;
      for (const v of Object.values<Row>(r.members))
        if (v.here) mark(v, now, false);
      for (const p of r.polls || []) {
        p.until = Math.min(p.until, now);
        for (const [student, choice] of Object.entries<number>(p.votes)) {
          const correct = choice === p.answer;
          (db.scores ??= []).push({
            userId: student,
            chapter: p.chapter,
            correct,
            date: day(),
            source: "Live quiz",
          });
          if (!correct) {
            recordMistake(
              db,
              student,
              {
                id: p.id,
                chapter: p.chapter,
                front: p.title,
                answer: p.options[p.answer],
                solution: "Correct choice · " + p.options[p.answer],
              },
              p.options[choice],
              "Live quiz",
            );
            scheduleRevision(db, student, "Review live quiz", [p.chapter]);
          }
        }
      }
      for (const learner of r.roster)
        notify(
          db,
          learner,
          r.title + " ended · Notes and replays in Live classes",
        );
      break;
    default:
      throw new RoomError("Unknown classroom action");
  }
}
