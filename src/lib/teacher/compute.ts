import { type Lesson, valid } from "../tutor";

type Worker = "compute" | "explain";

// The server owns the worker URLs. Never forward credentials to the request
// Host, a redirect or a model provider.
async function request(
  worker: Worker,
  question: string,
  extra: Record<string, unknown> = {},
) {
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
    body: JSON.stringify({ question, ...extra }),
  });
  if (response.status === 422) return null;
  if (!response.ok) throw Error("Tutor worker unavailable");
  return response.json();
}
export async function audit(
  question: string,
  work: string,
  answer: string,
): Promise<string[]> {
  if (question.length > 420) return [];
  const data = await request("compute", question, {
    audit: true,
    work,
    answer,
  }).catch(() => null);
  return Array.isArray(data?.review) ? data.review : [];
}
async function run(
  worker: Worker,
  question: string,
  language?: string,
): Promise<Lesson | null> {
  const result = await request(worker, question, language ? { language } : {});
  if (!result) return null;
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

export function explain(question: string, language?: string) {
  return run("explain", question, language);
}
