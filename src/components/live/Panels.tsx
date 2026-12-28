import { Replay, LessonNotes } from "./Extras";
import Coach from "../Coach";
import { useState, useEffect } from "react";
import { Download, Camera } from "lucide-react";
import {
  type Session,
  type Member,
  clock,
  download,
  date,
  photo,
  file,
  upload,
} from "./client";
import { chapters } from "@/data/jeeData";
import MathRenderer from "../MathRenderer";
import { Notes } from "./Paper";
export function People({ s }: { s: Session }) {
  const { state, act } = s;
  const save = () => {
    const rows = state.people.map((x) => [
      x.id,
      x.name,
      x.first ? date(x.first) : "Absent",
      x.seen ? date(x.seen) : "",
      x.seconds,
      x.visits,
    ]);
    download(
      "attendance.csv",
      "Student ID,Name,First joined,Last seen,Seconds,Visits\r\n" +
        rows
          .map((row) =>
            row
              .map(
                (v) =>
                  '"' +
                  String(v)
                    .replace(/^[\s=+@-]/, "'$&")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(","),
          )
          .join("\r\n"),
      "text/csv",
    );
  };
  return (
    <div className="stack">
      <div className="between">
        <b>
          Attendance · {state.people.filter((x) => x.first).length}/
          {state.people.length}
        </b>
        <button className="btn-ghost" onClick={save}>
          <Download size={16} />
          CSV
        </button>
      </div>
      {!state.ended && (
        <div className="row">
          <button onClick={() => act("mute")}>Mute all</button>
          <button
            className="btn-ghost"
            onClick={() => act("lock", { value: !state.locked })}
          >
            {state.locked ? "Unlock" : "Lock"} room
          </button>
        </div>
      )}
      {state.people.length === 0 && (
        <a className="accent" href="/live">
          Manage enrollment in Live classes
        </a>
      )}
      {[...state.people]
        .sort((a, b) => Number(b.waiting) - Number(a.waiting))
        .map((m: Member) => {
          const doIt = (actName: string, value?: boolean) =>
            act(actName, { target: m.id, value });
          return (
            <div className="person stack" key={m.id}>
              <div className="between">
                <b>{m.name}</b>
                <small>{clock(m.seconds)}</small>
              </div>
              <small>
                {m.waiting
                  ? "Waiting for admission"
                  : m.present
                    ? "In class"
                    : m.removed
                      ? "Removed"
                      : m.first
                        ? m.visits + " visits · Last seen " + date(m.seen)
                        : "Absent"}
              </small>
              {!state.ended && (
                <div className="row">
                  {m.waiting && (
                    <button onClick={() => doIt("admit")}>Admit</button>
                  )}
                  {m.present && (
                    <>
                      <button
                        className="btn-ghost"
                        onClick={() => doIt("speak", !m.speak)}
                      >
                        {m.speak ? "Mute" : "Invite to speak"}
                      </button>
                      <button
                        className="btn-ghost"
                        onClick={() => doIt("draw", !m.draw)}
                      >
                        {m.draw ? "Stop drawing" : "Allow drawing"}
                      </button>
                    </>
                  )}
                  {m.removed ? (
                    <button onClick={() => doIt("allow")}>Allow rejoin</button>
                  ) : (
                    (m.present || m.waiting) && (
                      <button
                        className="btn-ghost"
                        onClick={() => doIt("remove")}
                      >
                        Remove
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          );
        })}
    </div>
  );
}
export function Doubts({ s }: { s: Session }) {
  const [busy, wait] = useState(false);
  return (
    <div className="stack">
      <b>Doubt queue</b>
      {!s.state.ended && (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget,
              data = new FormData(form);
            wait(true);
            try {
              const f = data.get("photo") as File,
                image = f?.size
                  ? await upload(s, await photo(f), "&kind=photo")
                  : undefined;
              if (
                await s.act("doubt", {
                  text: data.get("question"),
                  image,
                  private: data.has("private"),
                  anonymous: data.has("anonymous"),
                })
              )
                form.reset();
            } catch (e) {
              s.warn(e.message || "Cannot read photo");
            } finally {
              wait(false);
            }
          }}
        >
          <textarea
            name="question"
            placeholder="What step is confusing?"
            maxLength={1200}
          />
          <label>
            <Camera size={16} /> Attach a photo
            <input
              aria-label="Doubt photo"
              name="photo"
              type="file"
              accept="image/*"
              capture="environment"
            />
          </label>
          <label>
            <input type="checkbox" defaultChecked name="private" /> Private to
            teacher
          </label>
          <label>
            <input type="checkbox" name="anonymous" /> Hide my name from other
            students
          </label>
          <button disabled={busy}>{busy ? "Sending…" : "Ask question"}</button>
        </form>
      )}
      {[...s.state.doubts]
        .sort((a, b) => Number(!!a.reply) - Number(!!b.reply))
        .map((d) => (
          <article className="person stack" key={d.id}>
            <b>
              {d.name} {d.anonymous && s.teacher ? "(anonymous to peers)" : ""}{" "}
              {d.record ? clock(d.seconds) : ""} ·{" "}
              {d.private ? "Private" : "Class"}
            </b>
            <MathRenderer content={d.text} />
            {d.image && (
              <a href={file(s.room, d.image)} target="_blank" rel="noreferrer">
                <img src={file(s.room, d.image)} alt="Question photograph" />
              </a>
            )}
            {d.reply ? (
              <p>{d.reply}</p>
            ) : s.teacher ? (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  s.act("reply", {
                    target: d.id,
                    text: new FormData(e.currentTarget).get("reply"),
                  });
                }}
              >
                <textarea
                  name="reply"
                  placeholder="Reply or mark answered in class"
                />
                <button>Resolve</button>
              </form>
            ) : (
              <small>Waiting for an answer</small>
            )}
          </article>
        ))}
    </div>
  );
}
export function Quiz({ s }: { s: Session }) {
  const { state, teacher, act } = s;
  const [elapsed, set] = useState(0);
  useEffect(() => {
    set(0);
    const t = setInterval(() => set((x) => x + 1000), 1000);
    return () => clearInterval(t);
  }, [state.serverTime]);
  const current = state.polls.at(-1);
  return (
    <div className="stack">
      {teacher &&
        !state.ended &&
        (!current || current.until <= state.serverTime) && (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget,
                d = new FormData(form);
              if (
                await act("poll", {
                  text: d.get("prompt"),
                  chapter: d.get("chapter"),
                  options: d.getAll("option"),
                  answer: Number(d.get("answer")),
                  seconds: Number(d.get("seconds")),
                })
              )
                form.reset();
            }}
          >
            <b>Timed question</b>
            <select name="chapter" aria-label="Chapter">
              {chapters.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <textarea
              name="prompt"
              required
              placeholder="Question · use $…$ for maths"
            />
            {["A", "B", "C", "D"].map((x) => (
              <input
                key={x}
                required
                placeholder={"Option " + x}
                name="option"
              />
            ))}
            <label>
              Correct answer{" "}
              <select name="answer">
                {["A", "B", "C", "D"].map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Seconds
              <input
                name="seconds"
                type="number"
                min="10"
                max="300"
                defaultValue="60"
              />
            </label>
            <button>Start poll</button>
          </form>
        )}
      {!teacher && !current && (
        <p>When the teacher starts a poll, you can answer here.</p>
      )}
      {state.leaders.length > 0 && (
        <div>
          <b>Leaderboard</b>
          {state.leaders.map((x, i) => (
            <div className="between" key={i}>
              <span>
                {i + 1}. {x.name}
              </span>
              <strong>{x.score} correct</strong>
            </div>
          ))}
        </div>
      )}
      {[...state.polls].reverse().map((p) => {
        const live = p.until > state.serverTime;
        return (
          <article key={p.id} className="person stack">
            <small>
              {live
                ? Math.max(
                    0,
                    Math.ceil((p.until - state.serverTime - elapsed) / 1000),
                  ) + " seconds"
                : "Closed"}{" "}
              · {p.total} {p.total === 1 ? "answer" : "answers"}
            </small>
            <MathRenderer content={p.title} />
            {p.options.map((v, i) => (
              <button
                className={p.answer === i ? "" : "btn-ghost"}
                key={i}
                disabled={teacher || !live || p.choice != null}
                onClick={() => act("vote", { poll: p.id, choice: i })}
              >
                {p.choice === i ? "Your pick · " : ""}
                {p.answer === i ? "✓ " : ""}
                {v}
                {p.counts ? " (" + p.counts[i] + ")" : ""}
              </button>
            ))}
            {teacher && live && (
              <button onClick={() => act("closePoll")}>Close poll</button>
            )}
          </article>
        );
      })}
    </div>
  );
}
export function Replays({ s }: { s: Session }) {
  const { state, teacher, act } = s;
  return (
    <section className="stack">
      <b>Class recap</b>
      <LessonNotes s={s} />
      {state.ended && (
        <Notes room={s.room} pages={state.pages} lines={state.lines} />
      )}
      <small>
        {state.pages} board pages · {state.polls.length} polls ·{" "}
        {state.doubts.filter((x) => !x.private && x.reply).length} class
        questions answered
      </small>
      {state.polls.map((p) => (
        <div key={p.id}>
          {p.chapter} · {p.title}{" "}
          {p.answer != null && " → " + p.options[p.answer]}
        </div>
      ))}
      {teacher ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            act("notes", { text: new FormData(e.currentTarget).get("notes") });
          }}
        >
          <textarea
            name="notes"
            rows={5}
            maxLength={6000}
            defaultValue={state.notes}
            placeholder="Key formulas, takeaways and next steps"
          />
          <button>Publish summary</button>
        </form>
      ) : (
        state.notes && <MathRenderer content={state.notes} />
      )}
      {state.notes && <Coach notes={state.notes} />}
      <b>Recordings</b>
      {!state.records.length && <p>Saved lessons will appear here.</p>}
      {state.records.map((r) => (
        <div key={r.id} className="stack">
          <small>
            {date(r.started)} · {(r.size / 1000000).toFixed(1)} MB
          </small>
          {r.done ? (
            <>
              <Replay s={s} r={r} />
              <a className="accent" href={file(s.room, r.id) + "&download=1"}>
                Download recording
              </a>
            </>
          ) : (
            <small>
              {state.serverTime - r.updated > 60000
                ? "Incomplete upload"
                : "Recording in progress"}
            </small>
          )}
          {teacher && (r.done || state.serverTime - r.updated > 60000) && (
            <button
              className="btn-ghost"
              onClick={() => {
                if (confirm("Permanently delete this recording for the class?"))
                  act("delete", { id: r.id });
              }}
            >
              Delete recording
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
