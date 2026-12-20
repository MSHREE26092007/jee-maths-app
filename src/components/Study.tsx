"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import MathRenderer from "./MathRenderer";
import { question, chapters, plans } from "@/data/jeeData";
import { ArrowRight } from "lucide-react";
async function send(data: any) {
  const r = await fetch("/api/study", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return r.json();
}
export function Refresh() {
  const r = useRouter();
  useEffect(() => {
    const t = setInterval(() => r.refresh(), 8000);
    return () => clearInterval(t);
  }, [r]);
  return null;
}
export function Practice({
  start,
  chapter,
}: {
  start: number;
  chapter: string;
}) {
  const [count, set] = useState(start),
    [result, show] = useState<any>(),
    [busy, wait] = useState(false);
  const c = chapters.indexOf(chapter);
  const id = (c < 0 ? count : count * 6 + c) % 240;
  return (
    <div className="split">
      <div className="card stack">
        <div className="between">
          <b>{question(result?.qid ?? id).chapter}</b>
          <small>{count} of 15 answered today</small>
        </div>
        <progress value={count} max={15} />
        <MathRenderer content={question(result?.qid ?? id).front} />
        {result?.correct != null ? (
          <>
            <strong>
              {result.correct ? "Correct" : "Saved to your mistake notebook"} ·{" "}
              {result.answer}
            </strong>
            <MathRenderer content={result.solution} />
            <button onClick={() => show(null)}>
              Next question <ArrowRight size={18} />
            </button>
            <a href="/revise">Review mistakes</a>
          </>
        ) : (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              const answer = new FormData(e.currentTarget).get("answer");
              try {
                const r = await send({
                  action: "practice-answer",
                  qid: id,
                  answer,
                });
                show({ ...r, qid: id });
                if (!r.error) set(count + 1);
              } finally {
                wait(false);
              }
            }}
          >
            <input
              required
              name="answer"
              type="number"
              step="any"
              placeholder="Your numerical answer"
            />
            <button disabled={busy}>Check answer</button>
            {result?.error}
          </form>
        )}
      </div>
      <div className="card stack">
        <b>Practise by chapter</b>
        {["All topics", ...chapters].map((x) => (
          <a
            key={x}
            className={x === chapter ? "accent" : ""}
            href={"?chapter=" + encodeURIComponent(x)}
          >
            {x}
          </a>
        ))}
      </div>
    </div>
  );
}
export function Pricing({ signed }: { signed: boolean }) {
  const [annual, toggle] = useState(true);
  return (
    <>
      <div className="row">
        {["Annual", "Monthly"].map((x, i) => (
          <button
            key={x}
            className={annual === (i === 0) ? "" : "btn-ghost"}
            onClick={() => toggle(!i)}
          >
            {x}
          </button>
        ))}
      </div>
      <div className="grid3">
        {plans.map((x, i) => (
          <div className="card" key={x}>
            <span className="chip">{x}</span>
            <h2>
              ₹
              {([999, 1499, 1999][i] * (annual ? 10 : 1)).toLocaleString(
                "en-IN",
              )}
            </h2>
            <p>
              per {annual ? "year" : "month"} ·{" "}
              {
                [
                  "Practice and revision",
                  "Plus live classes",
                  "Plus individual mentoring",
                ][i]
              }
            </p>
            <a
              className="btn"
              href={(signed ? "/profile" : "/enroll") + "?plan=" + x}
            >
              Choose {x}
            </a>
          </div>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            {["Includes", ...plans].map((p) => (
              <th key={p}>{p}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {["Mock tests", "Live classes", "Mentoring"].map((x, i) => (
            <tr key={x}>
              <td>{x}</td>
              {plans.map((p, j) => (
                <td key={p}>{j >= i ? "Yes" : "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Questions</h2>
      {["When will I be charged?", "Can I change my selection?"].map((x, i) => (
        <details className="card" key={x}>
          <summary>{x}</summary>
          {i
            ? "Yes, from your profile."
            : "No payments are collected here. Choosing a plan records your interest."}
        </details>
      ))}
    </>
  );
}
export { Board } from "./Board";
