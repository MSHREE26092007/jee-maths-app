import { NextRequest, NextResponse, after } from "next/server";
import { mutateDb, user } from "@/lib/db";
import {
  issueCode,
  finishCode,
  finishOwnerSetup,
  address,
  purpose,
} from "@/lib/account-codes";
import { mailConfigured, sendCode } from "@/lib/account-mail";
import { senderState } from "@/lib/account-sender";

function reply(error?: string, status = 400) {
  return Response.json(error ? { error } : { ok: true }, {
    status: error ? status : 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && URL.parse(origin)?.host !== req.headers.get("host")) ||
    Number(req.headers.get("content-length")) > 8192
  )
    return reply("Invalid request.", 403);
  const b = await req.json().catch(() => null);
  try {
    if (b?.action === "finishOwnerSetup") {
      if (
        !origin ||
        (process.env.VERCEL && URL.parse(origin)?.protocol !== "https:")
      )
        return reply("Invalid request.", 403);
      const session = await mutateDb((db) => finishOwnerSetup(db, b));
      if (!session)
        return reply(
          "This link is invalid or expired. Request a new setup email.",
        );
      const res = NextResponse.json(
        { ok: true },
        {
          headers: { "Cache-Control": "private, no-store" },
        },
      );
      res.cookies.set("session", session, {
        httpOnly: true,
        sameSite: "lax",
        secure:
          !!process.env.VERCEL ||
          req.headers.get("x-forwarded-proto") === "https",
        maxAge: 604800,
        path: "/",
      });
      return res;
    }
    const email = address(b?.email),
      kind = purpose(b?.kind);
    if (!email || !kind) return reply("Check your email address.");
    if (b.action === "finish") {
      const error = await mutateDb((db) => finishCode(db, b));
      return reply(error);
    }
    if (b.action !== "request") return reply("Invalid request.");
    if (!mailConfigured())
      return reply(
        "Email delivery is not configured yet. Please contact the owner.",
        503,
      );
    // Unverified AgentMail senders can only deliver to the owner.
    // Recovery always returns a generic response for unknown addresses.
    const { pending } = await senderState();
    if (kind !== "recover" && pending)
      return reply(
        "Student email is awaiting the school owner’s confirmation. Please try again later.",
        503,
      );
    const ip =
      req.headers.get("x-vercel-forwarded-for") ||
      req.headers.get("x-forwarded-for")?.split(",")[0] ||
      "local";
    const result = await mutateDb((db) => {
      if (kind !== "recover" && user(db, req.cookies.get("session")?.value))
        return "signed-in";
      return issueCode(db, email, kind, ip, b.token, Date.now(), pending);
    });
    if (result === "signed-in")
      return reply("Sign out before creating a new account.");
    // An identical response for unknown addresses prevents account enumeration.
    if (result)
      after(async () => {
        try {
          await sendCode(email, result.code, kind, result.setup);
        } catch {
          console.warn("Account email delivery failed");
          await mutateDb((db) => {
            db.mailCodes = db.mailCodes.filter((x) => x.id !== result.id);
          });
        }
      });
    if (pending)
      return Response.json(
        { ok: true, ownerOnly: true },
        {
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    return reply();
  } catch {
    return reply("Unable to process your request. Please try again.", 503);
  }
}
