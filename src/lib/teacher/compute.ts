import { type Lesson, valid } from "../tutor";

// Never send the internal credential to a request-supplied Host or redirect.
// Vercel injects the project domain. Locally use the Python worker on loopback.
export async function compute(question: string): Promise<Lesson | null> {
  const secret = process.env.TUTOR_COMPUTE_KEY?.trim();
  if (!secret || question.length > 420) return null;
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL && (!domain || !/^[a-z0-9.-]+$/i.test(domain)))
    return null;
  const origin = process.env.VERCEL
    ? "https://" + domain
    : "http://127.0.0.1:3291";
  try {
    const response = await fetch(origin + "/api/compute", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(16000),
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + secret,
      },
      body: JSON.stringify({ question }),
    });
    if (!response.ok) return null;
    const result = await response.json();
    if (valid(result)) return result;
  } catch {
    // Do not echo downstream exceptions or credentials to the student.
  }
  return null;
}
