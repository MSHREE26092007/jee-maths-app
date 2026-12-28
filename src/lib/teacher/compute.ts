import { type Lesson, valid } from "../tutor";

type Worker = "compute" | "explain";

// The server owns the worker URLs. Never forward credentials to the request
// Host, a redirect or a model provider.
async function run(worker: Worker, question: string): Promise<Lesson | null> {
  const secret = process.env.TUTOR_COMPUTE_KEY?.trim();
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (
    !secret ||
    (process.env.VERCEL && (!domain || !/^[a-z0-9.-]+$/i.test(domain)))
  ) {
    if (worker === "explain") throw Error("Tutor worker unavailable");
    return null;
  }
  const origin = process.env.VERCEL
    ? "https://" + domain
    : "http://127.0.0.1:" + (worker === "compute" ? "3291" : "3292");
  const response = await fetch(origin + "/api/" + worker, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(worker === "compute" ? 16000 : 205000),
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + secret,
    },
    body: JSON.stringify({ question }),
  });
  if (response.status === 422) return null;
  if (!response.ok) throw Error("Tutor worker unavailable");
  const result = await response.json();
  if (
    valid(result) &&
    (worker === "compute" ||
      (result.source === "generated" && result.steps.length >= 2))
  )
    return result;
  throw Error("Invalid tutor solution");
}

export async function compute(question: string) {
  if (question.length > 420) return null;
  // If the exact solver is unavailable, we can still offer a labelled suggestion.
  return run("compute", question).catch(() => null);
}

export function explain(question: string) {
  return run("explain", question);
}
