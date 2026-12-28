"use client";
import { useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  BookOpenCheck,
  Clock,
  Flag,
  Flame,
  Layers3,
  Target,
  Trophy,
} from "lucide-react";
import { syllabus, exercise } from "@/lib/learn/topics";
import MathRenderer from "../MathRenderer";
import { Staff, Reports, Homework } from "./School";
import Device from "./Device";
import type { Row } from "@/lib/db";
export type Props = { d: Row; send: (b: Row) => Promise<any>; busy: boolean };
export function UnitSelect({
  value,
  onChange,
}: {
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <select
      aria-label="Select chapter"
      value={value}
      onChange={(e) => onChange(+e.target.value)}
    >
      <option value={-1}>Mixed chapters</option>
      {syllabus.map(([year, title], i) => (
        <option key={title} value={i}>
          {year} · {title}
        </option>
      ))}
    </select>
  );
}
async function api(payload?: Row) {
  const r = await fetch("/api/learn", {
    cache: "no-store",
    ...(payload
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {}),
  });
  const data = await r.json();
  if (!r.ok) throw Error(data.error || "Try again.");
  return data;
}
export function Invite() {
  const [message, set] = useState(""),
    [done, finish] = useState(false);
  return (
    <form
      className="card stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        try {
          await api({
            ...data,
            action: "activate",
            token: location.hash.slice(1),
          });
          history.replaceState(null, "", "/invitation");
          finish(true);
        } catch (error) {
          set(error.message);
        }
      }}
    >
      {done ? (
        <a className="btn" href="/login">
          Account created · Sign in
        </a>
      ) : (
        <>
          <p>
            Use the student email on your private invitation. Your link expires
            after seven days.
          </p>
          <label>
            Student email
            <input name="email" type="email" required />
          </label>
          <label>
            Create password
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              minLength={10}
              required
            />
          </label>
          <button>Accept invitation</button>
          <p role="status">{message}</p>
        </>
      )}
    </form>
  );
}
export default function Hub({ tab, archive }: { tab: string; archive: Row[] }) {
  const [d, set] = useState<Row>(),
    [busy, lock] = useState(false),
    [error, warn] = useState(""),
    [status, tell] = useState("");
  const ref = useRef(false);
  async function load() {
    try {
      set(await api());
      warn("");
    } catch (e) {
      warn(e.message);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  async function send(payload: Row) {
    if (ref.current) return;
    ref.current = true;
    lock(true);
    warn("");
    tell("");
    try {
      const data = await api(payload);
      if (data.view) set(data.view);
      else if (
        !["pushKey", "subscribe", "unsubscribe"].includes(payload.action)
      )
        await load();
      if (data.result?.message) tell(data.result.message);
      return data;
    } catch (e) {
      warn(e.message);
    } finally {
      ref.current = false;
      lock(false);
    }
  }
  const student = d?.role === "student",
    parent = d?.role === "parent";
  const tabs = student
    ? [
        "Today",
        "Syllabus",
        "Exams",
        "Formula cards",
        "Arena",
        "Homework",
        "Offline",
      ]
    : parent
      ? ["Weekly reports"]
      : ["Batches", "Homework", "Insights", "Paper maker"];
  const current =
    tabs.find((t) => t.toLowerCase().replace(" ", "-") === tab) ?? tabs[0];
  const props = { d, send, busy };
  const playing =
    !!d?.active &&
    (current === "Arena" ||
      current === "Exams" ||
      current === "Today" ||
      current === "Syllabus");
  return (
    <div className="learn">
      <div className="learn-tabs">
        {tabs.map((t) => (
          <a
            key={t}
            aria-current={current === t ? "page" : undefined}
            href={"/learn?tab=" + t.toLowerCase().replace(" ", "-")}
          >
            {t}
          </a>
        ))}
      </div>
      {error && (
        <div className="learn-error" role="alert">
          {error}{" "}
          <button className="btn-ghost" onClick={load}>
            Refresh
          </button>
        </div>
      )}
      {status && (
        <p role="status" className="learn-status">
          {status}
        </p>
      )}
      {!d ? (
        <p role="status">Loading your workspace…</p>
      ) : (
        <>
          {playing ? (
            <Round {...props} load={load} />
          ) : student ? (
            <Student {...props} tab={current} archive={archive} />
          ) : parent ? (
            <Reports {...props} />
          ) : (
            <Staff {...props} tab={current} />
          )}
          {current !== "Offline" && !playing && <Device {...props} compact />}
        </>
      )}
    </div>
  );
}

function Round({ d, send, busy, load }: Props & { load: () => Promise<void> }) {
  const r = d.active,
    q = r.items[r.at],
    [seconds, tick] = useState(0),
    [v, write] = useState(""),
    [flag, mark] = useState(false);
  const offset = useRef(d.now - Date.now());
  const now = Date.now() + offset.current;
  useEffect(() => {
    write(r.answers[r.at] || "");
    mark(!!r.flags[r.at]);
  }, [r.id, r.at]);
  useEffect(() => {
    const timer = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (busy) return;
    if ((!r.started && r.expires <= now) || (r.until && r.until <= now)) {
      void send({ action: "expire" });
      return;
    }
    if (!q && seconds % 3 === 0) void load();
  }, [seconds]);
  const remaining = Math.max(0, Math.ceil((r.until - now) / 1000));
  function go(next: number, finish = false) {
    void send({
      action: finish ? "finish" : "save",
      id: r.id,
      next,
      answer: v,
      at: r.at,
      flag,
    });
  }
  if (!q)
    return (
      <div className="card stack">
        <h2>Maths duel</h2>
        {!r.started ? (
          <>
            <p>
              Share this private code with one classmate. Both players get the
              same five questions and five minutes. Stay on this page.
            </p>
            <h3>{r.code}</h3>
            <small>
              Invitation expires in{" "}
              {Math.max(0, Math.ceil((r.expires - now) / 1000))}s
            </small>
            <button
              disabled={busy}
              onClick={() => send({ action: "cancel", id: r.id })}
            >
              Cancel invitation
            </button>
          </>
        ) : (
          <b>
            Opponent joined · Starting in{" "}
            {Math.max(0, Math.ceil((r.started - now) / 1000))}s
          </b>
        )}
      </div>
    );
  return (
    <div className="learn-cols">
      <div className="card stack">
        <div className="between">
          <small>
            {r.mode} · Question {r.at + 1} of {r.items.length}
          </small>
          <strong className="row">
            <Clock size={17} />
            {r.until
              ? Math.floor(remaining / 60) +
                "∶" +
                String(remaining % 60).padStart(2, "0")
              : "Untimed"}
          </strong>
        </div>
        <div className="learn-question">
          <MathRenderer content={q.front} />
        </div>
        {q.options ? (
          <>
            <small>
              {q.multiple ? "Select every true statement" : "Select one option"}
            </small>
            {q.options.map((choice: string, i: number) => {
              const l = "ABCD"[i];
              return (
                <button
                  key={l}
                  className="btn-ghost pick"
                  aria-pressed={v.includes(l)}
                  onClick={() =>
                    write(
                      q.multiple
                        ? v.includes(l)
                          ? v.replace(l, "")
                          : [...v, l].sort().join("")
                        : l,
                    )
                  }
                >
                  {l} · <MathRenderer content={choice} />
                </button>
              );
            })}
          </>
        ) : (
          <label>
            Numerical answer
            <input
              value={v}
              placeholder="Enter an integer or decimal"
              onChange={(e) => write(e.target.value)}
              maxLength={32}
            />
          </label>
        )}
        <div className="row">
          <button
            className="btn-ghost"
            onClick={() => mark(!flag)}
            aria-pressed={flag}
          >
            <Flag size={16} />
            {flag ? "Marked" : "Mark for review"}
          </button>
          <button className="btn-ghost" onClick={() => write("")}>
            Clear
          </button>
        </div>
        <div className="between">
          <button
            className="btn-ghost"
            disabled={busy || !r.at}
            onClick={() => go(r.at - 1)}
          >
            Previous
          </button>
          <button
            disabled={busy}
            onClick={() => go(Math.min(r.items.length - 1, r.at + 1))}
          >
            {r.at === r.items.length - 1 ? "Save answer" : "Save & next"}{" "}
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
      <div className="card stack">
        <h3>Question palette</h3>
        <div className="palette">
          {r.items.map((_: unknown, i: number) => (
            <button
              key={i}
              disabled={busy}
              className={
                r.flags[i] ? "marked" : r.answers[i] ? "answered" : "btn-ghost"
              }
              aria-current={i === r.at ? "step" : undefined}
              onClick={() => go(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <small>
          Green · answered　Amber · review
          <br />
          +4 correct　−1 incorrect　0 skipped
        </small>
        <small>
          Navigation saves your answer. The clock keeps running if you leave.
        </small>
        <button
          disabled={busy}
          className="btn-dark"
          onClick={() => {
            if (
              confirm(
                "Submit this paper for grading? You cannot change saved answers after submission.",
              )
            )
              go(0, true);
          }}
        >
          Submit paper
        </button>
      </div>
    </div>
  );
}

function Results({ d }: Props) {
  return (
    <section className="learn-results">
      <h3>Recent papers</h3>
      {!d.results.length && (
        <p>Submit your first paper for question timings and worked answers.</p>
      )}
      {d.results.map((r: Row) => (
        <details className="card" key={r.id}>
          <summary className="between">
            <b>
              {r.mode} · {r.result.date}
            </b>
            <span>
              {r.result.right} correct · {r.result.wrong} wrong ·{" "}
              {r.result.blank} skipped
            </span>
            <strong>{r.result.score} marks ＋</strong>
          </summary>
          {r.mode === "Duel" && (
            <p>
              {r.opponent === undefined
                ? "Opponent result pending"
                : (r.opponent === r.result.score
                    ? "Draw"
                    : r.opponent < r.result.score
                      ? "You won"
                      : "Opponent won") +
                  " · " +
                  r.result.score +
                  " to " +
                  r.opponent}
            </p>
          )}
          {r.hidden && (
            <p>
              Solutions unlock after both attempts finish. Reload for results.
            </p>
          )}
          {r.items.map((q: Row, i: number) => (
            <article key={i}>
              <small>
                Q{i + 1} · {q.chapter} · {Math.round(r.seconds[i])}s
              </small>
              <div>
                <MathRenderer content={q.front} />
              </div>
              {q.options?.map((v: string, j: number) => (
                <small key={j}>
                  {"ABCD"[j]} · {v}　
                </small>
              ))}
              <p>
                Your answer <b>{r.answers[i] || "Skipped"}</b>　Correct answer{" "}
                <b>{q.answer}</b>
              </p>
              <MathRenderer
                content={(q.formula ? q.formula + " · " : "") + q.solution}
              />
            </article>
          ))}
        </details>
      ))}
    </section>
  );
}
function Student(props: Props & { tab: string; archive: Row[] }) {
  const { d, tab, send, busy, archive } = props;
  const [chapter, choose] = useState(-1),
    [year, filter] = useState(11),
    [count, people] = useState(1000);
  function start(mode: string, unit = -1, extra: Row = {}) {
    return send({ action: "start", mode, unit, ...extra });
  }
  const days = d.examDate
    ? Math.ceil((Date.parse(d.examDate) - Date.parse(d.today)) / 86400000)
    : null;
  if (tab === "Homework") return <Homework {...props} />;
  if (tab === "Offline") return <Device {...props} />;
  if (tab === "Formula cards") return <Cards {...props} />;
  if (tab === "Syllabus")
    return (
      <>
        <div className="between">
          <h2>Chapter explorer</h2>
          <div className="row">
            {[11, 12].map((n) => (
              <button
                key={n}
                className="btn-ghost"
                aria-pressed={n === year}
                onClick={() => filter(n)}
              >
                Class {n}
              </button>
            ))}
          </div>
        </div>
        <p>
          Pick a chapter, recall its key idea and practise with fresh numbers.
          These are foundation drills for JEE preparation.
        </p>
        <div className="learn-grid">
          {syllabus.map(
            ([level, name, scope, recall, formula], i) =>
              level === year && (
                <section key={name} className="card stack">
                  <small>
                    CLASS {year}　/　{String(i + 1).padStart(2, "0")}
                  </small>
                  <h3>{name}</h3>
                  <p>{scope}</p>
                  <details>
                    <summary>{recall}</summary>
                    <p>{formula}</p>
                  </details>
                  <details>
                    <summary>Worked application</summary>
                    <MathRenderer content={exercise(i, 5, 3, true).front} />
                    <p>{exercise(i, 5, 3, true).formula}</p>
                    <p>{exercise(i, 5, 3, true).solution}</p>
                    <b>Answer · {exercise(i, 5, 3, true).answer}</b>
                  </details>
                  <button disabled={busy} onClick={() => start("Daily", i)}>
                    Practise chapter
                  </button>
                </section>
              ),
          )}
        </div>
        <Results {...props} />
      </>
    );
  if (tab === "Exams")
    return (
      <>
        <div className="learn-cols">
          {["Main", "Advanced"].map((mode, i) => (
            <section key={mode} className="card stack">
              <Clock />
              <h2>JEE {mode}</h2>
              <p>
                60 min ·{" "}
                {i
                  ? "4 single choice, 6 multiple choice and 8 numerical"
                  : "20 single choice and 5 numerical"}{" "}
                questions
              </p>
              <button onClick={() => start(mode)} disabled={busy}>
                Start {mode} simulator
              </button>
            </section>
          ))}
        </div>
        <p>
          Maths section practice only. Simplified scoring gives +4 for an exact
          answer and −1 for an incorrect attempt. These are original drills.
          Actual paper formats and difficulty vary.
        </p>
        <h3>Previous years</h3>
        <div className="between">
          <a className="accent" href="/tests/archive">
            Build a chapter-wise past paper ↗
          </a>
          <a href="/tests">More timed tests ↗</a>
        </div>
        <div className="learn-grid">
          {archive.map((q) => (
            <article className="card stack" key={q.id}>
              <small>
                JEE Advanced {q.year} · Q{q.number} · Adapted
              </small>
              <b>{q.chapter}</b>
              <button
                className="btn-ghost"
                disabled={busy}
                onClick={() => start("Archive", -1, { question: q.id })}
              >
                Try in 4 minutes
              </button>
            </article>
          ))}
        </div>
        <Results {...props} />
      </>
    );
  if (tab === "Arena")
    return (
      <>
        <div className="learn-cols">
          <div className="card stack">
            <Trophy />
            <h2>Weekly challenge</h2>
            <p>
              Ten questions in 20 minutes. One entry each week, resetting Monday
              at midnight IST.
            </p>
            <button
              disabled={busy || d.entered}
              onClick={() => start("Weekly")}
            >
              {d.entered ? "Entry saved" : "Join challenge"}
            </button>
            <label>
              <input
                type="checkbox"
                checked={d.ranked}
                onChange={() =>
                  send({
                    action: "goal",
                    target: d.target,
                    examDate: d.examDate,
                    ranked: !d.ranked,
                  })
                }
              />{" "}
              Publish my alias and score on this week’s board
            </label>
          </div>
          <div className="card stack">
            <Target />
            <h2>Maths duel</h2>
            <p>
              Challenge one classmate to five questions. Both clocks start
              together.
            </p>
            <button onClick={() => start("Duel")} disabled={busy}>
              Create a duel
            </button>
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                start("Duel", -1, {
                  code: String(
                    new FormData(e.currentTarget).get("code"),
                  ).trim(),
                });
              }}
            >
              <input
                name="code"
                required
                maxLength={20}
                placeholder="Private invite code"
              />
              <button className="btn-ghost" disabled={busy}>
                Join duel
              </button>
            </form>
          </div>
        </div>
        <div className="card stack">
          <h3>Weekly leaderboard</h3>
          {d.board.length ? (
            d.board.map((x: Row, i: number) => (
              <div className="between" key={i}>
                <b>
                  #{x.rank}　{x.mine ? "You" : x.name}
                </b>
                <span>{x.score} / 40</span>
              </div>
            ))
          ) : (
            <p>No public entries this week.</p>
          )}
          {d.standing && (
            <>
              <b>
                Your rank is {d.standing.rank} of {d.standing.count}{" "}
                participating learners.
              </b>
              {d.standing.count >= 5 ? (
                <>
                  <label>
                    What if the group had this many learners?
                    <input
                      type="number"
                      min={5}
                      max={10000000}
                      value={count}
                      onChange={(e) => people(Number(e.target.value))}
                    />
                  </label>
                  <p>
                    At the same {d.standing.percentile.toFixed(1)} percentile,
                    estimated place{" "}
                    {1 +
                      Math.round(
                        (1 - d.standing.percentile / 100) *
                          Math.max(5, Math.min(count, 10000000)),
                      )}
                    .
                  </p>
                </>
              ) : (
                <small>Estimates unlock after five opted-in entries.</small>
              )}
            </>
          )}
          <small>
            Percentile is the share of opted-in scores at or below yours. This
            small group cannot predict an official JEE rank.
          </small>
        </div>
        <Results {...props} />
      </>
    );
  const weak = d.summary.topics.find(
    (x: Row) => x.missed && syllabus.some((t) => t[1] === x.topic),
  );
  const unit = syllabus.findIndex((t) => t[1] === weak?.topic);
  return (
    <>
      <div className="learn-banner">
        <div>
          <small>
            {d.today}　 /　 LEVEL {1 + Math.floor(d.xp / 100)}
          </small>
          <h2>
            {d.todayCount >= d.target
              ? "Daily goal reached"
              : "Your next five questions"}
          </h2>
          <p>
            {weak
              ? "Focus on " +
                weak.topic +
                " after " +
                weak.missed +
                " missed questions this week."
              : "Start with a mix of Class 11 and 12 topics."}
          </p>
          <button onClick={() => start("Daily", unit)} disabled={busy}>
            Start daily practice <ArrowRight size={17} />
          </button>
        </div>
        <div
          className="goal-ring"
          style={
            {
              "--done": Math.min(100, (100 * d.todayCount) / d.target) + "%",
            } as any
          }
        >
          <div>
            <strong>
              {d.todayCount}/{d.target}
            </strong>
            <span>questions</span>
          </div>
        </div>
      </div>
      <div className="learn-grid">
        <section className="card stack">
          <Flame />
          <h3>{d.streak} day streak</h3>
          <p>
            {d.xp} XP · {100 - (d.xp % 100)} XP to the next level
          </p>
          <div>
            {[
              [d.xp >= 10, "First session"],
              [d.streak >= 3, "Three in a row"],
              [d.xp >= 500, "500 XP club"],
              [d.todayCount >= d.target, "Daily goal"],
            ].map(([ok, name]) => (
              <small
                key={String(name)}
                className={"badge " + (ok ? "earned" : "")}
              >
                {ok ? "✓ " : "○ "}
                {name}
              </small>
            ))}
          </div>
          <a className="accent" href="/learn?tab=arena">
            Weekly challenge ↗
          </a>
        </section>
        <section className="card stack">
          <Layers3 />
          <h3>More practice</h3>
          <UnitSelect value={chapter} onChange={choose} />
          <button disabled={busy} onClick={() => start("Daily", chapter)}>
            Generate a new set
          </button>
          <small>Five questions per set. Repeat to practise new values.</small>
          <a href="/revise">Review mistakes ↗</a>
        </section>
        <form
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            send({
              action: "goal",
              target: Number(f.get("target")),
              examDate: f.get("date"),
              ranked: d.ranked,
            });
          }}
        >
          <Target />
          <h3>
            {days === null
              ? "Set your exam date"
              : days < 0
                ? "Set your next date"
                : days === 0
                  ? "Exam day"
                  : days + " days to your exam"}
          </h3>
          <label>
            Questions per day
            <input
              type="number"
              name="target"
              min={1}
              max={100}
              required
              defaultValue={d.target}
            />
          </label>
          <label>
            Exam date
            <input
              type="date"
              min={d.today}
              name="date"
              defaultValue={d.examDate}
            />
          </label>
          <button className="btn-ghost" disabled={busy}>
            Save targets
          </button>
        </form>
      </div>
      <Results {...props} />
    </>
  );
}

function Cards({ d, busy, send }: Props) {
  const [i, set] = useState(() =>
    Math.max(
      0,
      syllabus.findIndex((_, j) => !d.flash[j] || d.flash[j].due <= d.today),
    ),
  );
  const [choice, select] = useState<number>();
  const [year, chapter, , question, answer] = syllabus[i];
  function move(n: number) {
    select(undefined);
    set(n);
  }
  function review(ok: boolean) {
    send({ action: "flash", index: i, ok }).then((x) => {
      if (x) move((i + 1) % syllabus.length);
    });
  }
  return (
    <div className="learn-cols">
      <div className="card stack">
        <small>
          CLASS {year}　 /　 {chapter}
        </small>
        <h2>{question}</h2>
        {choice === undefined ? (
          <>
            <p>Recall the rule, then choose an answer.</p>
            {[i, (i + 7) % syllabus.length, (i + 13) % syllabus.length]
              .sort((a, b) => ((a * 17) % 31) - ((b * 17) % 31))
              .map((j) => (
                <button
                  className="btn-ghost pick"
                  key={j}
                  onClick={() => select(j)}
                >
                  {syllabus[j][4]}
                </button>
              ))}
            <button onClick={() => select(-1)}>Show formula</button>
          </>
        ) : (
          <>
            <strong>
              {choice < 0
                ? "Recall check"
                : choice === i
                  ? "Correct"
                  : "Review this rule"}
            </strong>
            <div className="learn-question">{answer}</div>
            <div className="row">
              <button
                className="btn-ghost"
                disabled={busy}
                onClick={() => review(false)}
              >
                Review tomorrow
              </button>
              <button disabled={busy} onClick={() => review(true)}>
                Got it · 3 days
              </button>
            </div>
          </>
        )}
      </div>
      <aside className="card stack">
        <BookOpenCheck />
        <h3>
          {
            syllabus.filter((_, j) => !d.flash[j] || d.flash[j].due <= d.today)
              .length
          }{" "}
          cards due
        </h3>
        <select
          value={i}
          onChange={(e) => move(+e.target.value)}
          aria-label="Formula chapter"
        >
          {syllabus.map(([, title], j) => (
            <option value={j} key={title}>
              {title}
              {d.flash[j] ? " · " + d.flash[j].due : ""}
            </option>
          ))}
        </select>
        <a href="/offline.html">Open offline formula sheet ↗</a>
      </aside>
    </div>
  );
}
