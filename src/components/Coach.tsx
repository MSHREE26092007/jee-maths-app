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
  const [adult, check] = useState(false),
    [result, set] = useState<Lesson>(),
    [error, warn] = useState(""),
    [loading, wait] = useState(false);
  async function ask(question: string) {
    if (!adult) return;
    wait(true);
    warn("");
    set(undefined);
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, adultConfirmed: adult }),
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
      <summary>
        {notes ? "Generate revision notes" : "Personal AI coach"} · Adult
        testing
      </summary>
      <div className="stack">
        <label>
          <input
            type="checkbox"
            checked={adult}
            onChange={(e) => check(e.target.checked)}
          />{" "}
          I am 18 or older and agree to send{" "}
          {notes ? "the published lesson notes" : "my selected topic"} to
          Gemini.
        </label>
        {notes ? (
          <button
            disabled={!adult || loading}
            onClick={() =>
              ask(
                "Summarize these JEE maths notes into key concepts, formulas, revision steps and a practice question. " +
                  notes.slice(0, 2100),
              )
            }
          >
            Summarize lesson
          </button>
        ) : (
          <div className="row">
            <button
              disabled={!adult || loading}
              onClick={() =>
                ask(
                  "Build a personal 45-minute JEE study plan for my focus chapter " +
                    weak +
                    ". Include a worked example and time for a self-test.",
                )
              }
            >
              Plan my session
            </button>
            <button
              disabled={!adult || loading}
              onClick={() =>
                ask(
                  "Write a fresh JEE problem on " +
                    weak +
                    ". Give the problem in concept, then show the formula, worked steps and answer.",
                )
              }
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
