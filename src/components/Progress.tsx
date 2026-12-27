import { analysis } from "@/lib/exams";
import { day, chapters } from "@/data/jeeData";
import type { DB } from "@/lib/db";
import { PrintReport } from "./Exam";
import Coach from "./Coach";
import { date, clock } from "./live/client";
import MathRenderer from "./MathRenderer";
export function Progress({
  db,
  id,
  parent,
}: {
  db: DB;
  id: string;
  parent: boolean;
}) {
  if (!id) return null;
  const { weak, report } = analysis(db, id);
  const lessons = db.rooms.filter((x) => x.roster?.includes(id));
  const finished = lessons.filter((x) => x.ended);
  const next = lessons
    .filter((x) => !x.ended)
    .sort(
      (a, b) =>
        Number(!!b.started) - Number(!!a.started) || a.starts - b.starts,
    )[0];
  const due = db.mistakes.filter(
    (x) => x.userId === id && x.dueAt <= day() && x.status !== "mastered",
  ).length;
  return (
    <section className="card stack progress-report">
      <div className="between">
        <h3>{parent ? "Learning report" : "Today’s study plan"}</h3>
        <PrintReport />
      </div>
      {next && (
        <div className="between">
          <b>
            {next.started ? "In session" : "Next lesson"} · {next.title}
          </b>
          <small>{date(next.starts)}</small>
          {!parent && (
            <a className="accent" href={"/live/" + next.id}>
              Open classroom
            </a>
          )}
        </div>
      )}
      <div className="plan">
        <div>
          <small>10 min · Recall</small>
          <b>{due ? due + " mistakes due" : "Review formulas"}</b>
        </div>
        <div>
          <small>25 min · Focus</small>
          <b>{weak}</b>
        </div>
        <div>
          <small>10 min · Check</small>
          <b>Try timed questions</b>
        </div>
      </div>
      {!parent && (
        <>
          <div className="row">
            <a className="accent" href="/revise">
              Revision notebook
            </a>
            <a
              className="accent"
              href={
                chapters.includes(weak)
                  ? "/practice?chapter=" + encodeURIComponent(weak)
                  : "/tests/archive?chapter=" + encodeURIComponent(weak)
              }
            >
              Practise {weak}
            </a>
            <form method="post" action="/api/study">
              <button name="action" value="plan-day">
                Add to planner
              </button>
            </form>
          </div>
          {process.env.GEMINI_API_KEY && <Coach weak={weak} />}
        </>
      )}
      <b>Chapter accuracy</b>
      {report.map((r) => (
        <div key={r.chapter} className="metric">
          <span>{r.chapter}</span>
          <progress max={100} value={r.rate ?? 0} />
          <small>
            {r.rate === null
              ? "No answers"
              : r.hits + "/" + r.n + " · " + r.rate + "%"}
          </small>
        </div>
      ))}
      <b>
        Attendance · {finished.filter((x) => x.members?.[id]?.first).length} /{" "}
        {finished.length} classes
      </b>
      {finished.slice(0, 8).map((x) => (
        <div key={x.id} className="between">
          {x.title}
          <small>
            {x.members?.[id]?.first
              ? clock(Math.floor((x.members[id].ms || 0) / 1000))
              : "Absent"}
          </small>
        </div>
      ))}
    </section>
  );
}
const formulas = [
  "$a+b=-B/A, \\quad ab=C/A$ for roots of $Ax^2+Bx+C=0$",
  "$\\cos(2x)=2\\cos^2 x-1$",
  "$d=|Ax+By+C|/\\sqrt{A^2+B^2}$",
  "$\\frac{d}{dx}x^n=nx^{n-1}$ · $\\int_0^1 x^n dx=1/(n+1)$ for $n>-1$",
  "$|a\\times b|=|a||b|\\sin\\theta$",
  "$P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$",
];
export function Formulas() {
  return (
    <details className="card">
      <summary>Formula sheet</summary>
      {chapters.map((x, i) => (
        <div key={x}>
          <b>{x}</b>
          <MathRenderer content={formulas[i]} />
        </div>
      ))}
    </details>
  );
}
