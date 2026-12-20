import { day, question } from "@/data/jeeData";
import { uid, DB, Row, logEvent } from "./db";
export const tomorrowKey = () => day(1);
export function recordMistake(
  db: DB,
  userId: string,
  q: ReturnType<typeof question>,
  answer: string,
  source: string,
) {
  let m = db.mistakes.find((m) => m.userId === userId && m.qid === q.id);
  if (!m) {
    m = { id: uid(), userId, qid: q.id };
    db.mistakes.unshift(m);
  }
  Object.assign(m, {
    ...q,
    id: m.id,
    submitted: answer,
    source,
    status: "due",
    intervalDays: 0,
    streak: 0,
    dueAt: day(),
  });
  return m.id;
}
export function cardFromQuestion(
  db: DB,
  userId: string,
  q: ReturnType<typeof question>,
) {
  if (
    db.cards.some(
      (m) =>
        m.userId === userId && m.chapter === q.chapter && m.front === q.front,
    )
  )
    return false;
  db.cards.unshift({ ...q, id: uid(), userId, dueAt: day() });
  return true;
}
export function scheduleRevision(
  db: DB,
  userId: string,
  title: string,
  chapters: string[],
) {
  const date = tomorrowKey();
  let t = db.tasks.find(
    (t) =>
      t.userId === userId && t.date === date && t.title === title && !t.done,
  );
  if (!t) {
    t = {
      userId,
      id: uid(),
      title,
      date,
      minutes: 20,
      kind: "revision",
      chapters: [],
    };
    db.tasks.push(t);
  }
  t.chapters = [...new Set([...t.chapters, ...chapters])];
  return t.id;
}
export function grade(db: DB, u: Row, m: Row, g: string) {
  if (g === "again") {
    m.intervalDays = 1;
    m.streak = 0;
  } else if (g === "hard")
    m.intervalDays = Math.max(2, Math.ceil(m.intervalDays * 1.5));
  else {
    m.streak++;
    m.intervalDays = Math.max(3, m.intervalDays * 3);
  }
  if (m.streak >= 3) {
    m.status = "mastered";
    m.intervalDays = 21;
    logEvent(db, u, "revision", "Mastered " + m.chapter);
    for (const t of db.tasks)
      if (
        t.userId === u.id &&
        t.chapters?.includes(m.chapter) &&
        !db.mistakes.some(
          (x) =>
            x.userId === u.id &&
            t.chapters.includes(x.chapter) &&
            x.status !== "mastered" &&
            x.dueAt <= day(),
        )
      )
        t.done = true;
  }
  m.dueAt = day(m.intervalDays);
}
