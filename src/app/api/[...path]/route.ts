import { NextRequest, NextResponse } from "next/server";
import {
  readDb,
  mutateDb,
  user,
  staff,
  uid,
  hash,
  logEvent,
  notify,
  Row,
} from "@/lib/db";
import {
  recordMistake,
  cardFromQuestion,
  scheduleRevision,
  grade,
} from "@/lib/learning-loop";
import { day, question, plans } from "@/data/jeeData";
import fs from "node:fs";
const fail = (message = "Access denied"): never => {
  throw Error(message);
};
export async function GET(req: NextRequest) {
  const db = readDb(),
    u = user(db, req.cookies.get("session")?.value);
  if (!u) return new Response(null, { status: 401 });
  const room = req.nextUrl.searchParams.get("room");
  if (req.nextUrl.pathname.startsWith("/api/files/")) {
    const p = db.posts.find(
      (x) => x.file === req.nextUrl.pathname.split("/").pop() && x.file,
    );
    if (!p) return new Response(null, { status: 404 });
    return new Response(fs.readFileSync(".data/" + p.file), {
      headers: { "Content-Type": p.mime, "X-Content-Type-Options": "nosniff" },
    });
  }
  return Response.json(db.messages.filter((m) => m.room === room).slice(-300), {
    headers: { "Cache-Control": "no-store" },
  });
}
export async function POST(req: NextRequest) {
  const json = req.headers.get("content-type")?.includes("application/json");
  const respond = (dest: string, data: Row = {}, status = 200) =>
    json
      ? NextResponse.json(data, { status })
      : new NextResponse(null, { status: 303, headers: { Location: dest } });
  if (
    req.headers.get("sec-fetch-site") === "cross-site" ||
    (req.headers.get("origin") &&
      ![req.headers.get("host"), req.headers.get("x-forwarded-host")].includes(
        new URL(req.headers.get("origin")).host,
      ))
  )
    return new Response(null, { status: 403 });
  const key = req.cookies.get("session")?.value;
  let back = "/";
  try {
    if (Number(req.headers.get("content-length")) > 24000000)
      fail("Upload limit is 23 MB");
    const b = json
      ? await req.json()
      : Object.fromEntries(await req.formData());
    const a =
        b.action === "paper"
          ? b.paperAction === "submit"
            ? "submit"
            : "save"
          : b.action || (b.submit ? "submit" : "save"),
      id = b.id || req.nextUrl.pathname.split("/").pop();
    if (/^\/(?!\/)[\w/-]*$/.test(b.back)) back = b.back;
    const str = (s: any) =>
      String(s ?? "")
        .trim()
        .slice(0, 4000);
    const title = str(b.title),
      email = str(b.email).toLowerCase(),
      password = str(b.password);
    const bytes = b.file?.size ? Buffer.from(await b.file.arrayBuffer()) : null;
    return mutateDb((db) => {
      let u = user(db, key);
      if (a === "logout") {
        db.sessions = db.sessions.filter((x) => x.id !== key);
        const r = respond("/");
        r.cookies.delete("session");
        return r;
      }
      if (a === "login" || a === "enroll") {
        u = db.users.find((x) => x.email === email);
        if (a === "enroll") {
          if (
            u ||
            !str(b.name) ||
            !/^\S+@\S+\.\S+$/.test(email) ||
            password.length < 8
          )
            fail("Use a new email, name and at least 8 password characters");
          u = {
            id: uid(),
            role: "student",
            name: str(b.name),
            email,
            password: hash(password),
            plan: plans.includes(b.plan) ? b.plan : plans[0],
            course: str(b.course),
          };
          db.users.push(u);
          logEvent(db, u, "enrollment", "Enrolled");
        } else if (
          !u ||
          hash(password, u.password.split(":")[0]) !== u.password
        )
          fail("Invalid email or password");
        const token = uid();
        db.sessions.push({
          id: token,
          userId: u.id,
          until: Date.now() + 604800000,
        });
        const r = respond("/" + u.role, { role: u.role });
        r.cookies.set("session", token, {
          httpOnly: true,
          sameSite: "lax",
          secure: req.headers.get("x-forwarded-proto") === "https",
          maxAge: 604800,
          path: "/",
        });
        return r;
      }
      if (!u) fail();
      const userId = u.id,
        own = (x: Row) => x.userId === userId && x.id === id;
      if (a === "profile") {
        if (title) u.name = title;
        if (plans.includes(b.plan)) u.plan = b.plan;
        return respond("/profile");
      }
      if (a === "role" && u.role === "admin") {
        const x = db.users.find((x) => x.id === id && x.role !== "admin");
        if (!x || !["student", "teacher", "parent"].includes(b.role)) fail();
        x.child =
          b.role !== "parent"
            ? undefined
            : db.users.find(
                (t) => t.email === email && t.role === "student" && t !== x,
              )?.id;
        if (b.role === "parent" && !x.child) fail("Student email required");
        x.role = b.role;
        db.sessions = db.sessions.filter((s) => s.userId !== id);
        return respond("/admin");
      }
      if (a === "bookmark" && title) {
        const i = db.bookmarks.findIndex(
          (x) => x.userId === userId && x.title === title,
        );
        if (i < 0) db.bookmarks.push({ userId, title });
        else db.bookmarks.splice(i, 1);
        return respond(back);
      }
      if (a === "post" && staff(u) && title) {
        const p: Row = {
          title,
          kind: str(b.kind),
          text: str(b.text),
          id: uid(),
          date: day(),
        };
        if (bytes) {
          if (!["application/pdf", "video/mp4"].includes(b.file.type))
            fail("PDF or MP4 only");
          p.file = uid();
          p.mime = b.file.type;
          fs.writeFileSync(".data/" + p.file, bytes);
        }
        if (p.kind === "Class") db.rooms.unshift(p);
        else db.posts.unshift(p);
        db.users.forEach((x) => notify(db, x.id, title));
        return respond(p.kind === "Class" ? "/live" : "/teacher/toolkit");
      }
      if (a === "message") {
        if (!db.rooms.some((x) => x.id === b.room) && b.room !== "board")
          fail();
        if (!["frame", "clear", "chat", "line"].includes(b.kind)) fail();
        const frame = b.kind === "frame";
        if ((frame || b.kind === "clear") && !staff(u)) fail();
        if (b.kind === "line") {
          const points = JSON.parse(b.text);
          if (
            !Array.isArray(points) ||
            points.length > 140 ||
            points.some(
              (pair) =>
                !Array.isArray(pair) ||
                pair.length !== 2 ||
                !pair.every(Number.isFinite),
            )
          )
            fail();
        }
        if (frame || b.kind === "clear")
          db.messages = db.messages.filter(
            (m) =>
              m.room !== b.room ||
              (frame ? m.kind !== "frame" : m.kind !== "line"),
          );
        db.messages.push({
          room: b.room,
          name: u.name,
          kind: str(b.kind),
          text: String(b.text).slice(0, frame ? 300000 : 2000),
        });
        return respond("/live", { ok: true });
      }
      if (u.role !== "student") fail();
      if (a === "task" && title) {
        db.tasks.push({
          id: uid(),
          userId,
          title,
          date: str(b.date),
          minutes: Number(b.minutes) || 20,
        });
        logEvent(db, u, "planner", "Added task · " + title);
        return respond("/planner");
      }
      if (a === "done") {
        const t = db.tasks.find(own);
        if (!t) fail("Task not found");
        t.done = !t.done;
        logEvent(
          db,
          u,
          "planner",
          (t.done ? "Completed task · " : "Reopened task · ") + t.title,
        );
        return respond("/planner");
      }
      if (a === "card") {
        const c = db.cards.find(own);
        if (!c || c.dueAt > day()) fail("Card is not due");
        c.dueAt = day(3);
        logEvent(db, u, "flashcard", "Reviewed flashcard · " + c.chapter);
        return respond("/revise#flashcards");
      }
      if (a === "mistake-grade") {
        const m = db.mistakes.find(
          (x) =>
            x.userId === userId &&
            x.id === (b.mistakeId || id) &&
            x.dueAt <= day() &&
            x.status !== "mastered",
        );
        if (!m) fail("Review is not due");
        if (!["again", "hard", "good", "easy"].includes(b.grade))
          fail("Select a review grade");
        grade(db, u, m, b.grade);
        if (m.status !== "mastered")
          logEvent(
            db,
            u,
            "revision",
            "Reviewed mistake · " + m.chapter + " (" + b.grade + ")",
          );
        return respond("/revise#mistakes", { status: m.status });
      }
      if (a === "practice-answer") {
        const n = Number(b.qid ?? b.questionId),
          answer = str(b.answer);
        if (
          !Number.isInteger(n) ||
          n < 0 ||
          n >= 240 ||
          !answer ||
          !Number.isFinite(+answer)
        )
          fail("Enter a number");
        const q = question(n),
          correct = q.answer === +answer;
        let mistakeId;
        if (!correct) {
          mistakeId = recordMistake(db, userId, q, answer, "Practice");
          cardFromQuestion(db, userId, q);
          scheduleRevision(db, userId, "Clear today's practice mistakes", [
            q.chapter,
          ]);
        }
        logEvent(
          db,
          u,
          "practice",
          (correct ? "Solved " : "Incorrect answer · ") + q.chapter,
        );
        return respond("/practice", {
          correct,
          mistakeId,
          solution: q.solution,
          answer: q.answer,
        });
      }
      if (a === "start") {
        const t = {
          id: uid(),
          userId,
          base: 6 * Math.floor(Math.random() * 38),
          answers: {},
          started: Date.now(),
        };
        db.attempts.push(t);
        logEvent(db, u, "mock-start", "Started mixed mock test");
        return respond("/tests/mixed/attempt/" + t.id, t);
      }
      const t = db.attempts.find(own);
      if (!t || t.result) fail();
      if (a === "save" || a === "submit") {
        const answers = b.answers || b;
        let cards = 0,
          score = 0;
        const wrong: string[] = [];
        for (let i = 0; i < 12; i++) {
          const q = question(t.base + i);
          if (answers[q.id] != null) t.answers[q.id] = str(answers[q.id]);
          const v = t.answers[q.id];
          if (a === "save" || !v) continue;
          if (+v === q.answer) score += 4;
          else {
            score--;
            wrong.push(q.chapter);
            recordMistake(db, userId, q, v, "Mock");
            if (cards < 10 && cardFromQuestion(db, userId, q)) cards++;
          }
        }
        if (a === "save") return respond(back, { saved: true });
        const task = wrong.length
          ? scheduleRevision(
              db,
              userId,
              "Review " + wrong.length + " mock mistakes",
              wrong,
            )
          : null;
        t.result = {
          score,
          wrong,
          followUp: { mistakes: wrong.length, cards, task },
        };
        logEvent(db, u, "mock", "Mock score " + score + "/48");
        notify(db, userId, "Mock graded · " + wrong.length + " mistakes");
        return respond("/tests/mixed/result/" + id, t.result);
      }
      fail();
    });
  } catch (e) {
    const error =
      e instanceof Error && e.message.length < 90
        ? e.message
        : "Request failed";
    return respond(
      back + "?error=" + encodeURIComponent(error),
      { error },
      400,
    );
  }
}
export const PATCH = POST;
