"use client";
import { useRef, useState } from "react";
import { type Session, type Recording, clock, file } from "./client";
import { syllabus } from "@/lib/learn/topics";
const options = ["Understood", "Confused", "Explain again"];
export function Participation({ s }: { s: Session }) {
  const { state, teacher, act } = s;
  const [n, set] = useState(2);
  return (
    <div className="stack participation">
      <div className="row">
        {options.map((item, i) =>
          teacher ? (
            <small key={item}>
              {item} · {state.counts?.[i] || 0}
            </small>
          ) : (
            <button
              key={item}
              className="btn-ghost"
              aria-pressed={state.pulse === item}
              onClick={() => act("pulse", { value: item })}
            >
              {item}
            </button>
          ),
        )}
        {teacher && (
          <button className="btn-ghost" onClick={() => act("resetPulse")}>
            Reset meter
          </button>
        )}
      </div>
      {state.parent ? (
        <a className="accent" href={"/live/" + state.parent}>
          ← Return to main class
        </a>
      ) : (
        <>
          {!!state.groups?.length ? (
            <div className="row">
              {state.groups.map((g) => (
                <a className="btn" href={"/live/" + g.id} key={g.id}>
                  Open {g.title}
                </a>
              ))}
              {teacher && (
                <button
                  className="btn-ghost"
                  onClick={() => act("closeGroups")}
                >
                  Close breakouts
                </button>
              )}
            </div>
          ) : (
            teacher && (
              <details>
                <summary>Breakout rooms</summary>
                <p>
                  Admitted learners are split evenly in roster order. Each group
                  has a separate board and call. Students can speak and draw
                  there. Devices stay off until enabled.
                </p>
                <div className="row">
                  <label>
                    Groups
                    <input
                      type="number"
                      min={2}
                      max={8}
                      value={n}
                      onChange={(e) => set(+e.target.value)}
                    />
                  </label>
                  <button
                    disabled={state.recording}
                    onClick={() => act("groups", { count: n })}
                  >
                    Open breakouts
                  </button>
                </div>
              </details>
            )
          )}
        </>
      )}
    </div>
  );
}
export function Replay({ s, r }: { s: Session; r: Recording }) {
  const player = useRef<HTMLVideoElement>(null);
  const [status, tell] = useState("");
  const jump = (seconds: number) => {
    player.current.currentTime = seconds;
    player.current.focus();
  };
  return (
    <>
      <video
        ref={player}
        aria-label="Lesson replay"
        controls
        playsInline
        preload="metadata"
        src={file(s.room, r.id)}
      />
      {r.chapters?.map((c) => (
        <button
          key={c.seconds}
          className="btn-ghost"
          onClick={() => jump(c.seconds)}
        >
          {clock(c.seconds)} · {c.title}
        </button>
      ))}
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const seconds = Math.floor(player.current.currentTime);
          if (
            await s.act(s.teacher ? "chapter" : "timeDoubt", {
              seconds,
              text: new FormData(form).get("text"),
              record: r.id,
            })
          ) {
            form.reset();
            tell(
              (s.teacher ? "Chapter saved" : "Private question sent") +
                " · " +
                clock(seconds),
            );
          }
        }}
      >
        <label>
          {s.teacher
            ? "Chapter name at current time"
            : "Private question at current time"}
          <input required name="text" maxLength={s.teacher ? 120 : 1000} />
        </label>
        <button>{s.teacher ? "Save chapter" : "Ask at this time"}</button>
        <small role="status">{status}</small>
      </form>
      {s.state.doubts
        .filter((q) => q.record === r.id)
        .map((q) => (
          <article key={q.id}>
            <button className="btn-ghost" onClick={() => jump(q.seconds)}>
              {clock(q.seconds)}
            </button>{" "}
            {q.text}
            <p>{q.reply || "Waiting for a reply"}</p>
          </article>
        ))}
    </>
  );
}
export function LessonNotes({ s }: { s: Session }) {
  const { state } = s;
  const topics = syllabus.filter(
    ([, chapter]) =>
      state.polls.some((p) => p.chapter === chapter) ||
      s.title.toLowerCase().includes(chapter.toLowerCase()),
  );
  const text = [
    s.title,
    state.notes,
    ...state.records.flatMap((r) =>
      (r.chapters || []).map((c) => clock(c.seconds) + " · " + c.title),
    ),
    ...topics.map(([, title, , , formula]) => title + " — " + formula),
    ...state.polls
      .filter((p) => p.answer !== undefined && p.until <= state.serverTime)
      .map((p) => p.chapter + " · " + p.title + "\n" + p.options[p.answer]),
    ...state.doubts
      .filter((x) => !x.private && x.reply)
      .map((x) => x.text + "\n" + x.reply),
  ]
    .filter(Boolean)
    .join("\n\n");
  return (
    <details>
      <summary>Automatic lesson notes</summary>
      <small>
        Built from the published summary, chapter markers, relevant formulas,
        closed quizzes and shared answers.
      </small>
      <p style={{ whiteSpace: "pre-wrap" }}>{text}</p>
      <button
        onClick={() => {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob([text], { type: "text/plain" }),
          );
          a.download = "ApexJEE-notes.txt";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }}
      >
        Save as text
      </button>
    </details>
  );
}
