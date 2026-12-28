"use client";
import { useState } from "react";
import type { Lesson } from "@/lib/tutor";
import MathRenderer from "./MathRenderer";
export default function Coach({
  weak,
  notes,
}: {
  weak?: string;
  notes?: string;
}) {
  const [result, set] = useState<Lesson>(),
    [error, warn] = useState(""),
    [loading, wait] = useState(false);
  async function ask(coach: string) {
    wait(true);
    warn("");
    set(undefined);
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: notes ? notes.slice(0, 2100) : weak,
          coach,
        }),
      });
      const out = await res.json();
      if (!res.ok) throw Error(out.error);
      set(out);
    } catch (e) {
      warn(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="coach no-print">
      <summary>{notes ? "Revise lesson notes" : "Personal AI coach"}</summary>
      <div className="stack">
        <small>
          {notes
            ? "Match the published notes to a worked revision example."
            : "Practise your focus chapter with the ApexJEE tutor."}
        </small>
        {notes ? (
          <button type="button" disabled={loading} onClick={() => ask("notes")}>
            Find revision example
          </button>
        ) : (
          <div className="row">
            <button
              type="button"
              disabled={loading}
              onClick={() => ask("plan")}
            >
              Plan my session
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => ask("practice")}
            >
              Generate practice
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        {loading && <small>Preparing…</small>}
        {result && (
          <>
            <MathRenderer content={result.concept} />
            <details>
              <summary>Show steps</summary>
              {[result.formula, ...result.steps, result.answer].map((v, i) => (
                <MathRenderer key={i} content={v} />
              ))}
            </details>
          </>
        )}
      </div>
    </details>
  );
}
