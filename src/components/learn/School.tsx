"use client";
import { useState } from "react";
import { FileDown, Printer, Users, NotebookPen } from "lucide-react";
import { UnitSelect, type Props } from "./Hub";
import type { Row } from "@/lib/db";
import MathRenderer from "../MathRenderer";
function Report({ report: r }: { report: Row }) {
  return (
    <section className="card stack">
      <small>FROM {r.start} · IST</small>
      <h2>{r.name}</h2>
      <div className="learn-grid">
        <article>
          <small>Accuracy</small>
          <h3>{r.accuracy === null ? "No attempts" : r.accuracy + "%"}</h3>
          <p>
            {r.correct} correct of {r.total} scored attempts
          </p>
        </article>
        <article>
          <small>Attendance</small>
          <h3>
            {r.attended} / {r.classes}
          </h3>
          <p>{r.minutes} minutes connected</p>
        </article>
        <article>
          <small>Activity</small>
          <h3>{r.days} study days</h3>
          <p>
            {r.xp} XP this week · {r.revision} reviews due now
          </p>
        </article>
      </div>
      {r.topics.map((x: Row) => (
        <div className="between" key={x.topic}>
          <b>{x.topic}</b>
          <span>
            {x.count - x.missed} of {x.count} correct
          </span>
        </div>
      ))}
      {r.topics[0]?.missed > 0 && (
        <p>
          Suggested focus · Practise {r.topics[0].topic} and redo the missed
          questions.
        </p>
      )}
    </section>
  );
}
export function Reports({ d }: Props) {
  const [i, select] = useState(0);
  if (!d.reports.length)
    return (
      <p>No linked learner yet. Ask an administrator to link your account.</p>
    );
  return (
    <>
      <div className="between">
        <select
          aria-label="Report week"
          value={i}
          onChange={(e) => select(+e.target.value)}
        >
          {d.reports.map((x: Row, j: number) => (
            <option key={j} value={j}>
              {j ? "Week of " + x.start : "Current week"}
            </option>
          ))}
        </select>
        <button onClick={() => window.print()}>
          <Printer size={17} /> Print weekly report
        </button>
      </div>
      <Report report={d.reports[i]} />
    </>
  );
}
export function Homework({ d, busy, send }: Props) {
  const teacher = d.role !== "student";
  return (
    <div className="stack">
      {!d.work.length && (
        <p>
          {teacher
            ? "Choose a batch to publish your first assignment."
            : "Your teacher’s assignments will appear here."}
        </p>
      )}
      {d.work.map((h: Row) => (
        <section className="card stack" key={h.id}>
          <small>
            {h.label} · Due {h.due} IST
          </small>
          <h3>{h.title}</h3>
          <MathRenderer content={h.task} />
          {teacher ? (
            <>
              <b>
                {Object.keys(h.entries).length} of {h.roster.length} submitted
              </b>
              {h.roster.map((student: string) => {
                const a = h.entries[student];
                return (
                  <details key={student}>
                    <summary>
                      {d.learners.find((x: Row) => x.id === student)?.name} ·{" "}
                      {a
                        ? a.graded
                          ? a.score + "/100"
                          : "Pending grade"
                        : "No submission"}
                    </summary>
                    {a && (
                      <form
                        className="stack"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          send({
                            action: "grade",
                            id: h.id,
                            student,
                            score: Number(f.get("score")),
                            feedback: f.get("feedback"),
                          });
                        }}
                      >
                        <small>
                          {a.date}
                          {a.date > h.due ? " · Late" : ""}
                        </small>
                        <MathRenderer content={a.text} />
                        <label>
                          Score out of 100
                          <input
                            required
                            name="score"
                            type="number"
                            min={0}
                            max={100}
                            defaultValue={a.score}
                          />
                        </label>
                        <label>
                          Teacher feedback
                          <textarea
                            name="feedback"
                            maxLength={1600}
                            defaultValue={a.feedback}
                          />
                        </label>
                        <button disabled={busy}>Return grade</button>
                      </form>
                    )}
                  </details>
                );
              })}
            </>
          ) : h.submission?.graded ? (
            <>
              <b>Grade · {h.submission.score}/100</b>
              <p>{h.submission.feedback}</p>
              <details>
                <summary>Your working</summary>
                <MathRenderer content={h.submission.text} />
              </details>
            </>
          ) : (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                send({
                  action: "answer",
                  id: h.id,
                  text: new FormData(e.currentTarget).get("text"),
                });
              }}
            >
              <label>
                Solution and working
                <textarea
                  name="text"
                  rows={6}
                  maxLength={5000}
                  required
                  defaultValue={h.submission?.text}
                  placeholder="Type your steps. Use $…$ for equations."
                />
              </label>
              {h.submission && <small>Submitted {h.submission.date}</small>}
              <button disabled={busy}>
                {h.submission ? "Update submission" : "Submit homework"}
              </button>
            </form>
          )}
        </section>
      ))}
    </div>
  );
}

export function Staff(props: Props & { tab: string }) {
  const { d, busy, send, tab } = props;
  const [selected, select] = useState(""),
    [unit, choose] = useState(-1),
    [paper, create] = useState<Row[]>([]),
    [answers, show] = useState(false);
  const [rows, preview] = useState<Row[]>([]),
    [alert, warn] = useState("");
  const batch = d.batches.find((b: Row) => b.id === selected) || d.batches[0];
  if (tab === "Homework") return <Homework {...props} />;
  if (tab === "Insights")
    return (
      <>
        {d.usage && <div className="learn-banner">
          <div>
            <small>PLATFORM USAGE</small>
            <h2>{d.usage.requests} tutor requests</h2>
            <p>
              Rolling hour · {(d.usage.files / 1e6).toFixed(2)} MB class media ·{" "}
              {(d.usage.state / 1e6).toFixed(2)} MB account and study data
            </p>
            <small>
              Excludes database overhead, backups and attachments outside
              classes.
            </small>
          </div>
        </div>}
        <h3>Learners to check in with</h3>
        <p>
          Last seven days · Review students with fewer than two active days, at
          least five reviews due or under 60% accuracy after five attempts.
        </p>
        {d.learners.map((x: Row) => (
          <details className="card" key={x.id}>
            <summary>
              {x.name} · {x.days} days ·{" "}
              {x.total ? x.accuracy + "%" : "No results"}{" "}
              {x.days < 2 ||
              x.revision >= 5 ||
              (x.total >= 5 && x.accuracy < 60)
                ? " · Check in"
                : ""}
            </summary>
            <Report report={x} />
          </details>
        ))}
      </>
    );
  if (tab === "Paper maker")
    return (
      <>
        <form
          className="card stack no-print"
          onSubmit={async (e) => {
            e.preventDefault();
            const count = Number(new FormData(e.currentTarget).get("count"));
            const x = await send({ action: "paper", unit, count });
            if (x) create(x.result.paper);
          }}
        >
          <h3>Build a maths worksheet</h3>
          <UnitSelect value={unit} onChange={choose} />
          <label>
            Numerical questions
            <input
              required
              type="number"
              name="count"
              min={1}
              max={40}
              defaultValue={10}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={answers}
              onChange={(e) => show(e.target.checked)}
            />{" "}
            Include a separate answer key
          </label>
          <div className="row">
            <button disabled={busy}>Generate paper</button>
            <button
              type="button"
              className="btn-ghost"
              disabled={!paper.length}
              onClick={() => window.print()}
            >
              <FileDown size={17} /> Print / Save PDF
            </button>
          </div>
        </form>
        {!!paper.length && (
          <div className="paper-sheet">
            <h2>ApexJEE · Mathematics</h2>
            <p>Name _______________________　 Date __________</p>
            {paper.map((q, i) => (
              <article key={i}>
                {i + 1}. <MathRenderer content={q.front} />
              </article>
            ))}
            {answers && (
              <section>
                <h2>Answer key</h2>
                {paper.map((q, i) => (
                  <article key={i}>
                    <b>
                      {i + 1}. {q.answer}　
                    </b>
                    <MathRenderer content={q.solution} />
                  </article>
                ))}
              </section>
            )}
          </div>
        )}
      </>
    );
  return (
    <>
      <div className="learn-cols">
        <section className="card stack">
          <Users />
          <h3>Teaching batches</h3>
          {d.batches.map((x: Row) => (
            <button
              key={x.id}
              className="btn-ghost pick"
              aria-pressed={batch?.id === x.id}
              onClick={() => {
                select(x.id);
                preview([]);
              }}
            >
              {x.name} · {x.year} · {x.roster.length}
            </button>
          ))}
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              const x = await send({ ...data, action: "batch" });
              if (x) {
                select(x.result.selected);
                preview([]);
              }
            }}
          >
            <label>
              New batch
              <input
                name="name"
                required
                maxLength={80}
                placeholder="e.g. Weekend calculus"
              />
            </label>
            <select name="year" aria-label="Batch year">
              <option>Class 11</option>
              <option>Class 12</option>
              <option>Repeater</option>
            </select>
            <button disabled={busy}>Create batch</button>
          </form>
        </section>
        {!batch ? (
          <section className="card stack">
            <NotebookPen />
            <h3>Start with a batch</h3>
            <p>
              Add students by email or import a spreadsheet. Assignments and
              live classes use the roster at the time you publish.
            </p>
          </section>
        ) : (
          <section className="card stack" key={batch.id}>
            <small>
              {batch.year} · {batch.roster.length} enrolled
            </small>
            <h3>{batch.name}</h3>
            {d.role === "teacher" && <p>Only assigned students can join your batches. Contact the owner to add new students.</p>}
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                const result = await send({
                  action: "import",
                  batch: batch.id,
                  rows: [Object.fromEntries(new FormData(f))],
                });
                if (result) f.reset();
              }}
            >
              <input
                placeholder="Student name"
                aria-label="Student name"
                name="name"
                required
              />
              <input
                type="email"
                name="email"
                placeholder="Student email"
                aria-label="Student email"
                required
              />
              <button disabled={busy}>{d.role === "teacher" ? "Add assigned student" : "Add or invite student"}</button>
            </form>
            <details>
              <summary>Bulk enrol from Excel</summary>
              <p>
                First sheet, two columns headed Name and Email. Up to 100
                students per import.
              </p>
              <input
                aria-label="Excel spreadsheet"
                type="file"
                accept=".xlsx"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  warn("");
                  preview([]);
                  try {
                    if (f.size > 1000000) throw Error();
                    const { readSheet } =
                      await import("read-excel-file/browser");
                    const [header, ...lines] = await readSheet(f);
                    if (
                      header[0]?.toString().toLowerCase() !== "name" ||
                      header[1]?.toString().toLowerCase() !== "email" ||
                      !lines.length ||
                      lines.length > 100
                    )
                      throw Error();
                    preview(
                      lines.map(([name, email]) => ({
                        name: String(name || ""),
                        email: String(email || ""),
                      })),
                    );
                  } catch {
                    warn(
                      "Choose a valid .xlsx under 1 MB with Name and Email columns.",
                    );
                  }
                }}
              />
              {alert && <p role="alert">{alert}</p>}
              {rows.map((x, i) => (
                <p key={i}>
                  {x.name} · {x.email}
                </p>
              ))}
              {!!rows.length && (
                <button
                  disabled={busy}
                  onClick={() =>
                    send({ action: "import", rows, batch: batch.id }).then(
                      (x) => {
                        if (x) preview([]);
                      },
                    )
                  }
                >
                  Import {rows.length} learners
                </button>
              )}
            </details>
            <details>
              <summary>
                {d.role === "teacher" ? "Assigned roster" : "Roster and private invitation links (" + batch.pending.length + " pending)"}
              </summary>
              <small>
                {d.role === "admin" && "Share invitations privately. Links expire after seven days. "}
                Removing someone affects future assignments and classes.
              </small>
              {batch.roster.map((id: string) => (
                <div className="between" key={id}>
                  {d.learners.find((x: Row) => x.id === id)?.email}
                  <button
                    disabled={busy}
                    className="btn-ghost"
                    onClick={() =>
                      send({ action: "remove", student: id, batch: batch.id })
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              {batch.pending.map((p: Row) => (
                <div key={p.email}>
                  <p>{p.email}</p>
                  {p.expires > d.now ? (
                    <input
                      aria-label="Invitation link"
                      readOnly
                      onFocus={(e) => e.target.select()}
                      value={location.origin + "/invitation#" + p.token}
                    />
                  ) : (
                    <small>Expired · reimport to renew</small>
                  )}
                  <button
                    className="btn-ghost"
                    onClick={() =>
                      send({
                        action: "remove",
                        token: p.token,
                        batch: batch.id,
                      })
                    }
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </details>
          </section>
        )}
      </div>
      {batch?.roster.length > 0 && (
        <div className="learn-cols">
          {["assign", "schedule"].map((action) => (
            <form
              key={batch.id + action}
              className="card stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const data = Object.fromEntries(new FormData(form));
                if (await send({ action, batch: batch.id, ...data }))
                  form.reset();
              }}
            >
              <small>{batch.name}</small>
              <h3>
                {action === "assign" ? "Assign homework" : "Schedule a class"}
              </h3>
              <input
                name="title"
                required
                placeholder="Title"
                aria-label={action + " title"}
              />
              {action === "assign" ? (
                <>
                  <textarea
                    name="task"
                    required
                    maxLength={4000}
                    placeholder="Instructions or questions"
                  />
                  <label>
                    Due date
                    <input type="date" name="due" min={d.today} required />
                  </label>
                </>
              ) : (
                <label>
                  Starts in India
                  <input type="datetime-local" required name="starts" />
                </label>
              )}
              <button disabled={busy}>
                {action === "assign" ? "Publish assignment" : "Invite batch"}
              </button>
            </form>
          ))}
        </div>
      )}
    </>
  );
}
