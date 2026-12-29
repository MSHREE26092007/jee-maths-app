import { randomInt, randomBytes } from "node:crypto";
import { day } from "@/data/jeeData";
import { archive } from "../exams";
import { type DB, type Row, uid } from "../db";
import { recordMistake, scheduleRevision } from "../learning-loop";
import { syllabus, exercise } from "./topics";

export class LearningError extends Error {}
export function ensure(
  ok: unknown,
  message = "This action is unavailable.",
): asserts ok {
  if (!ok) throw new LearningError(message);
}
export function week(ago = 0) {
  const weekday = new Date(day()).getUTCDay();
  return day(-((weekday + 6) % 7) - 7 * ago);
}
function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const x = randomInt(i + 1);
    [items[x], items[i]] = [items[i], items[x]];
  }
  return items;
}
export const signature = () => randomBytes(9).toString("base64url");
export function paper(mode: string, index: number, count: number): Row[] {
  ensure(
    Number.isInteger(index) &&
      index >= -1 &&
      index < syllabus.length &&
      Number.isInteger(count) &&
      count > 0 &&
      count <= 40,
    "Choose a valid chapter and length.",
  );
  const available = shuffle(syllabus.map((_, i) => i)),
    used = new Set<string>();
  return Array.from({ length: count }, (_, i) => {
    const chapter = index < 0 ? available[i % available.length] : index;
    let q: Row,
      tries = 0;
    do {
      q = exercise(
        chapter,
        randomInt(2, 50),
        randomInt(2, 16),
        mode === "Advanced" || i % 2 === 1,
      );
    } while (used.has(q.front) && ++tries < 150);
    used.add(q.front);
    if ((mode === "Main" && i < 20) || (mode === "Advanced" && i < 4)) {
      const n = +q.answer,
        options = shuffle([n, n + 1, n - 2, n + 4]).map(String);
      return {
        ...q,
        options,
        answer: "ABCD"[options.indexOf(q.answer)],
        solution: q.solution + " The numerical value is " + n + ".",
      };
    }
    if (mode === "Advanced" && i < 10) {
      const n = +q.answer;
      const statements = shuffle([
        [n % 2 === 0, "The result is even."],
        [n % 2 !== 0, "The result is odd."],
        [n % 3 === 0, "The result is divisible by 3."],
        [n > 0, "The result is positive."],
      ] as [boolean, string][]);
      return {
        ...q,
        multiple: true,
        options: statements.map((x) => x[1]),
        answer: statements.map(([ok], j) => (ok ? "ABCD"[j] : "")).join(""),
        solution: q.solution + " The numerical value is " + n + ".",
      };
    }
    return q;
  });
}
function setup(db: DB, u: Row, b: Row, now: number) {
  const mode = b.mode,
    index = b.unit ?? -1;
  const specs = {
    Daily: [5, 0],
    Main: [25, 60],
    Advanced: [18, 60],
    Archive: [1, 4],
    Weekly: [10, 20],
    Duel: [5, 5],
  };
  ensure(Object.hasOwn(specs, mode), "Select a practice format.");
  const [length, minutes] = specs[mode];
  let items: Row[],
    group: Row,
    start = now;
  const endOfWeek = Date.parse(week() + "T00:00:00+05:30") + 604800000;
  if (mode === "Archive") {
    const item = archive.find((x) => x.id === b.question);
    ensure(item, "Choose a past question.");
    items = [item];
  } else if (mode === "Weekly") {
    ensure(
      !db.rounds.some(
        (x) => x.userId === u.id && x.week === week() && x.mode === mode,
      ),
      "You have already entered this week.",
    );
    ensure(endOfWeek - now > 60000, "Entries have closed. Try next week.");
    items =
      db.rounds.find((x) => x.mode === mode && x.week === week())?.items ??
      paper(mode, -1, length);
  } else if (mode === "Duel") {
    db.duels ??= [];
    if (b.code) {
      group = db.duels.find((x) => x.code === b.code);
      ensure(
        group &&
          group.players.length === 1 &&
          group.expires > now &&
          group.players[0] !== u.id,
        "This invitation is invalid, already used or expired.",
      );
      const other = db.rounds.find((x) => x.id === group.first);
      ensure(other && !other.result && !other.started);
      group.players.push(u.id);
      other.started = other.since = start = now + 5000;
      other.until = start + minutes * 60000;
      items = other.items;
    } else {
      group = { code: signature(), players: [u.id], expires: now + 600000 };
      db.duels.push(group);
      items = paper(mode, -1, length);
      start = 0;
    }
  } else items = paper(mode, mode === "Daily" ? index : -1, length);
  const r: Row = {
    id: uid(),
    userId: u.id,
    mode,
    items,
    week: week(),
    started: start,
    since: start,
    until:
      minutes && start
        ? Math.min(
            start + minutes * 60000,
            mode === "Weekly" ? endOfWeek : Infinity,
          )
        : 0,
    code: group?.code,
    expires: group?.expires,
    at: 0,
    seconds: items.map(() => 0),
    answers: {},
    flags: {},
  };
  if (group && !start) group.first = r.id;
  // Retain detailed working for recent papers, keep long-term scores and revision separately.
  let kept = 0;
  db.rounds = db.rounds.filter(
    (item) =>
      item.userId !== u.id ||
      !item.result ||
      ++kept <= 20 ||
      (item.week === week() && item.mode === "Weekly") ||
      (item.code && item.until > now),
  );
  db.rounds.unshift(r);
  return r;
}
export function gradeRound(db: DB, r: Row, now: number) {
  if (r.result) return;
  let right = 0,
    wrong = 0;
  const missed = new Set<string>();
  r.items.forEach((q: Row, i: number) => {
    const v = r.answers[i];
    if (!v) return;
    const ok = q.options ? v === q.answer : Number(v) === Number(q.answer);
    db.scores ??= [];
    db.scores.push({
      userId: r.userId,
      date: day(),
      chapter: q.chapter,
      correct: ok,
      source: r.mode,
    });
    if (ok) right++;
    else {
      wrong++;
      missed.add(q.chapter);
      recordMistake(
        db,
        r.userId,
        {
          ...q,
          front:
            q.front +
            (q.options
              ? " · " +
                q.options
                  .map((v: string, j: number) => "ABCD"[j] + ". " + v)
                  .join(" · ")
              : ""),
        } as any,
        v,
        r.mode,
      );
    }
  });
  if (missed.size)
    scheduleRevision(db, r.userId, "Review " + r.mode, [...missed]);
  const score = right * 4 - wrong;
  r.result = {
    score,
    right,
    wrong,
    blank: r.items.length - right - wrong,
    date: day(),
    finished: now,
  };
  if (right + wrong)
    db.events.unshift({
      userId: r.userId,
      kind: "mock",
      text: r.mode + " · " + score + " / " + r.items.length * 4,
      date: day(),
    });
}
function track(r: Row, now: number) {
  if (!r.started || now < r.started) return;
  const stop = Math.min(r.until || now, now);
  r.seconds[r.at] += Math.max(0, (stop - r.since) / 1000);
  r.since = stop;
}
export function roundAction(db: DB, u: Row, b: Row, now = Date.now()) {
  ensure(u.role === "student");
  db.rounds ??= [];
  const active = db.rounds.find((x) => x.userId === u.id && !x.result);
  if (
    active &&
    ((active.until && active.until <= now) ||
      (!active.started && active.expires <= now))
  ) {
    if (!active.started)
      db.rounds = db.rounds.filter((x) => x.id !== active.id);
    else {
      track(active, now);
      gradeRound(db, active, now);
    }
    return;
  }
  if (b.action === "start") {
    ensure(!active, "Finish your open practice first.");
    ensure(
      db.rounds.filter((x) => x.userId === u.id && x.started > now - 3600000)
        .length < 45,
      "Please take a short break.",
    );
    setup(db, u, b, now);
    db.duels = (db.duels || []).filter((x) => x.expires > now);
    return;
  }
  if (!active || b.id !== active.id) return;
  if (b.action === "cancel" && !active.started) {
    db.rounds = db.rounds.filter((x) => x !== active);
    db.duels = db.duels.filter((x) => x.first !== active.id);
    return;
  }
  ensure(
    active.started && active.started <= now && active.at === b.at,
    "Refresh your paper.",
  );
  const idx = active.at,
    q = active.items[idx],
    v = b.answer;
  ensure(
    typeof v === "string" &&
      v.length <= 32 &&
      (!v ||
        (q.options
          ? (q.multiple ? /^A?B?C?D?$/ : /^[A-D]$/).test(v)
          : /^-?(?:\d+(?:\.\d+)?|\.\d+)$/.test(v) && Number.isFinite(+v))),
    "Check the answer format.",
  );
  track(active, now);
  active.answers[idx] = v;
  active.flags[idx] = !!b.flag;
  if (b.action === "finish") {
    gradeRound(db, active, now);
    return;
  }
  ensure(Number.isInteger(b.next) && active.items[b.next]);
  active.at = b.next;
}

export function roundView(db: DB, u: Row, now = Date.now()) {
  const mine = (db.rounds || []).filter((r) => r.userId === u.id);
  const open = mine.find((r) => !r.result);
  const active = open
    ? {
        id: open.id,
        mode: open.mode,
        code: open.code,
        expires: open.expires,
        at: open.at,
        started: open.started,
        until: open.until,
        answers: open.answers,
        flags: open.flags,
        items:
          open.started && open.started <= now
            ? open.items.map(({ front, chapter, options, multiple }: Row) => ({
                front,
                chapter,
                options,
                multiple,
              }))
            : [],
      }
    : null;
  const results = mine
    .filter((x) => x.result)
    .slice(0, 10)
    .map((r) => {
      const other =
        r.code &&
        (db.rounds || []).find((x) => x.code === r.code && x.userId !== u.id);
      const hidden = other && !other.result && other.until > now;
      return {
        id: r.id,
        mode: r.mode,
        answers: r.answers,
        seconds: r.seconds,
        result: r.result,
        opponent: other?.result?.score,
        hidden,
        items: hidden ? [] : r.items,
      };
    });
  const weekRows = (db.rounds || [])
    .filter(
      (x) =>
        x.week === week() &&
        x.mode === "Weekly" &&
        x.result &&
        db.users.some(
          (t) => t.id === x.userId && t.role === "student" && t.ranked,
        ),
    )
    .sort((a, b) => b.result.score - a.result.score);
  const board = weekRows.map((x) => ({
    name: "Learner " + x.userId.slice(0, 6),
    score: x.result.score,
    mine: x.userId === u.id,
    rank: 1 + weekRows.findIndex((y) => y.result.score === x.result.score),
  }));
  const competing = board.find((x) => x.mine);
  return {
    active,
    results,
    board: board.slice(0, 30),
    standing: competing && {
      ...competing,
      count: board.length,
      tied: board.filter((r) => r.score === competing.score).length,
      percentile: (100 * (board.length + 1 - competing.rank)) / board.length,
    },
    entered: mine.some((x) => x.week === week() && x.mode === "Weekly"),
  };
}
