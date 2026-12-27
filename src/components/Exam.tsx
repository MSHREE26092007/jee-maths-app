"use client";
import { useState, useEffect, useRef } from "react";
import MathRenderer from "./MathRenderer";
import { clock } from "./live/client";

type Question = {
  id: string;
  front: string;
  options?: string[];
  chapter: string;
  multiple?: boolean;
  answer?: string;
  solution?: string;
};
export function Exam({
  id,
  questions,
  answers,
  deadline,
  now,
}: {
  id: string;
  questions: Question[];
  answers: Record<string, string>;
  deadline: number;
  now: number;
}) {
  const [current, select] = useState(0),
    [values, set] = useState(answers),
    [left, tick] = useState(Math.max(0, Math.ceil((deadline - now) / 1000))),
    [status, show] = useState(""),
    [busy, submit] = useState(false);
  const last = useRef(answers),
    done = useRef(false),
    chain = useRef(Promise.resolve());
  function save(final = false) {
    if (done.current) return;
    if (final) {
      done.current = true;
      submit(true);
    }
    const snapshot = last.current;
    chain.current = chain.current.then(async () => {
      try {
        const res = await fetch("/api/study", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: final ? "finish-exam" : "save-exam",
            id,
            answers: snapshot,
          }),
        });
        const out = await res.json();
        if (!res.ok) throw Error();
        if (out.done) {
          location.reload();
          return;
        }
        if (last.current === snapshot) show("Saved");
      } catch {
        show("Could not save. Retry before time runs out.");
        if (final) {
          done.current = false;
          submit(false);
        }
      }
    });
  }
  useEffect(() => {
    const end = Date.now() + deadline - now;
    const timer = setInterval(() => {
      const seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      tick(seconds);
      if (seconds === 0) {
        clearInterval(timer);
        save(true);
      }
    }, 500);
    return () => clearInterval(timer);
  }, []);
  const q = questions[current],
    value = values[q.id] || "";
  function answer(v: string) {
    if (done.current || !left) return;
    last.current = { ...last.current, [q.id]: v };
    set(last.current);
    show("Saving…");
  }
  useEffect(() => {
    if (values === answers) return;
    const t = setTimeout(() => save(), 300);
    return () => clearTimeout(t);
  }, [values]);
  return (
    <div className="split exam">
      <section className="card stack">
        <small>
          Question {current + 1} · {q.chapter} ·{" "}
          {q.multiple
            ? "Select all · +4 / −2"
            : q.options
              ? "Single choice · +4 / −1"
              : "Numerical · +4 / −1"}
        </small>
        <MathRenderer content={q.front} />
        <fieldset className="stack" disabled={!left || busy}>
          {q.options ? (
            q.options.map((x, i) => {
              const key = "ABCD"[i];
              return (
                <label key={i} className="field">
                  <input
                    type={q.multiple ? "checkbox" : "radio"}
                    name="choice"
                    checked={value.includes(key)}
                    onChange={() =>
                      answer(
                        q.multiple
                          ? value.includes(key)
                            ? value.replace(key, "")
                            : [...value, key].sort().join("")
                          : key,
                      )
                    }
                  />
                  {key}. {x}
                </label>
              );
            })
          ) : (
            <input
              type="number"
              step="any"
              aria-label="Numerical answer"
              value={value}
              onChange={(e) => answer(e.target.value)}
            />
          )}
        </fieldset>
        <div className="row">
          <button className="btn-ghost" onClick={() => answer("")}>
            Clear answer
          </button>
          <button
            disabled={current === questions.length - 1}
            onClick={() => select(current + 1)}
          >
            Next question
          </button>
        </div>
      </section>
      <section className="card stack">
        <h3 role="timer">{clock(left)}</h3>
        <small>
          {Object.values(values).filter(Boolean).length} / {questions.length}{" "}
          answered · {status}
        </small>
        <div className="row">
          {questions.map((q, i) => (
            <button
              key={q.id}
              aria-current={i === current}
              className={values[q.id] ? "" : "btn-ghost"}
              onClick={() => select(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <button
          disabled={busy}
          onClick={() => {
            if (!left || confirm("Submit this paper for grading?")) save(true);
          }}
        >
          {busy ? "Submitting…" : "Submit timed test"}
        </button>
      </section>
    </div>
  );
}
export function PrintReport() {
  return (
    <button className="btn-ghost" onClick={() => window.print()}>
      Print progress report
    </button>
  );
}
