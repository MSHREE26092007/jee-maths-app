import { NextRequest } from "next/server";
import { pageSession, user, mutateDb } from "@/lib/db";
import { usingAgentMail, resendSenderCode } from "@/lib/account-mail";
import { senderState, verifySender } from "@/lib/account-sender";

function reply(
  status: number,
  body: { pending?: boolean; error?: string; sent?: boolean },
) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function owner() {
  const { me } = await pageSession();
  return me?.role === "admin" && me.verifiedAt ? me : null;
}

export async function GET() {
  if (!(await owner())) return reply(403, { error: "Owner access required." });
  try {
    return reply(200, { pending: (await senderState()).pending });
  } catch {
    return reply(503, {
      error: "Unable to check AgentMail. Try again shortly.",
    });
  }
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    !origin ||
    URL.parse(origin)?.host !== req.headers.get("host") ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    Number(req.headers.get("content-length")) > 1024
  )
    return reply(403, { error: "Invalid request." });
  const me = await owner();
  if (!me || !usingAgentMail())
    return reply(403, { error: "Owner access required." });
  const b = await req.json().catch(() => null);
  const resend = b?.action === "resend";
  if (
    !resend &&
    (b?.action !== "verify" ||
      typeof b?.code !== "string" ||
      !/^\d{6}$/.test(b.code))
  )
    return reply(400, { error: "Enter the six digits from AgentMail." });
  try {
    const state = await senderState();
    if (!state.pending) return reply(200, { pending: false });
    if (resend) {
      const permitted = await mutateDb((db) => {
        const current = user(db, req.cookies.get("session")?.value);
        if (
          current?.id !== me.id ||
          current.role !== "admin" ||
          Date.now() - (current.lastSenderRequest || 0) < 60000
        )
          return false;
        current.lastSenderRequest = Date.now();
        return true;
      });
      if (!permitted)
        return reply(429, { error: "Wait one minute before trying again." });
      await resendSenderCode(me.email);
      return reply(200, { pending: true, sent: true });
    }
    if (await verifySender(b.code, state.organizationId))
      return reply(200, { pending: false });
  } catch {
    if (resend)
      return reply(503, {
        error: "AgentMail could not resend the code. Please try later.",
      });
  }
  return reply(400, {
    error:
      "AgentMail couldn’t confirm this code. Check the email and try again.",
  });
}
