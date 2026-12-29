import { NextRequest, after } from "next/server";
import { verifyAccounts, pageSession, mutateDb, user, readDb, type Row } from "@/lib/db";
import { act, activate, schoolView } from "@/lib/learn/school";
import { ensure, LearningError } from "@/lib/learn/rounds";
import { generateVAPIDKeys, sendNotification } from "web-push";

const response = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET(req: NextRequest) {
  const { db, me } = await pageSession();
  if (!me) return response({ error: "Sign in to continue." }, 401);
  if (req.nextUrl.searchParams.has("history"))
    return response({ items: me.tutorHistory || [] });
  return response(schoolView(db, me));
}

function subscription(s: Row) {
  const url = URL.parse(s?.endpoint);
  ensure(
    url &&
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      /^(?:fcm\.googleapis\.com|(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)*push\.apple\.com|(?:[a-z0-9-]+\.)*notify\.windows\.com)$/.test(
        url.hostname,
      ) &&
      url.href.length < 2048 &&
      /^[a-zA-Z0-9_-]{16,140}$/.test(s.keys?.auth) &&
      /^[a-zA-Z0-9_-]{50,160}$/.test(s.keys?.p256dh),
    "Browser push is unsupported on this device.",
  );
  return {
    endpoint: url.href,
    keys: { auth: s.keys.auth, p256dh: s.keys.p256dh },
  };
}
async function deliver(ids: string[]) {
  const db = await readDb(),
    keys = db.webConfig?.[0];
  if (!keys) return;
  const devices = db.users
    .filter((u) => ids.includes(u.id))
    .flatMap((u) => u.devices || []);
  const expired = new Set<string>();
  for (let i = 0; i < devices.length; i += 8)
    await Promise.all(
      devices.slice(i, i + 8).map(async (device) => {
        try {
          await sendNotification(
            subscription(device),
            JSON.stringify({
              body: "Open your learning centre for a new class or homework update.",
            }),
            {
              TTL: 7200,
              timeout: 4000,
              vapidDetails: {
                ...keys,
                subject: "https://apexjee-maths.vercel.app",
              },
            },
          );
        } catch (e) {
          if ([404, 410].includes(e.statusCode)) expired.add(device.endpoint);
        }
      }),
    );
  if (expired.size)
    await mutateDb((db) => {
      for (const u of db.users)
        if (u.devices)
          u.devices = u.devices.filter((s: Row) => !expired.has(s.endpoint));
    });
}
export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    (origin &&
      ![req.headers.get("host"), req.headers.get("x-forwarded-host")].includes(
        URL.parse(origin)?.host || "",
      )) ||
    Number(req.headers.get("content-length")) > 60000
  )
    return response({ error: "Invalid request." }, 403);
  const b = await req.json().catch(() => null);
  if (!b || typeof b.action !== "string")
    return response({ error: "Check the request." }, 400);
  try {
    const payload = await mutateDb((db) => {
      const u = user(db, req.cookies.get("session")?.value);
      if (b.action === "activate") {
        ensure(!verifyAccounts, "Verify your email on the invitation page.");
        ensure(!u, "Sign out before accepting a new invitation.");
        activate(db, b);
        return { ok: true };
      }
      ensure(u, "Log in again.");
      if (b.action === "clearHistory") {
        u.tutorHistory = [];
        return { ok: true };
      }
      if (b.action === "pushKey") {
        db.webConfig ??= [generateVAPIDKeys()];
        return { key: db.webConfig[0].publicKey };
      }
      if (b.action === "testPush" || b.action === "pushStatus") {
        const device = subscription(b.device);
        const registered = (u.devices || []).some(
          (v: Row) =>
            v.endpoint === device.endpoint &&
            v.keys.p256dh === device.keys.p256dh &&
            v.keys.auth === device.keys.auth,
        );
        if (b.action === "pushStatus") return { registered };
        ensure(
          registered && db.webConfig?.[0],
          "Enable alerts on this device first.",
        );
        ensure(
          !u.lastPushTest || Date.now() - u.lastPushTest > 30000,
          "Wait 30 seconds between alert tests.",
        );
        u.lastPushTest = Date.now();
        return { test: { device, keys: db.webConfig[0] } };
      }
      if (b.action === "subscribe" || b.action === "unsubscribe") {
        const device = subscription(b.device);
        for (const account of db.users)
          if (account.devices)
            account.devices = account.devices.filter(
              (d: Row) => d.endpoint !== device.endpoint,
            );
        if (b.action === "subscribe")
          u.devices = [device, ...(u.devices || []).slice(0, 2)];
        return { ok: true };
      }
      const { push, ...result } = act(db, u, b);
      return {
        push,
        result,
        view: ["note", "dropNote"].includes(b.action)
          ? undefined
          : schoolView(db, u),
      };
    });
    const { push, test, ...safe } = payload as Row;
    if (test) {
      try {
        await sendNotification(test.device, JSON.stringify({ test: true }), {
          TTL: 60,
          timeout: 7000,
          vapidDetails: {
            ...test.keys,
            subject: "https://apexjee-maths.vercel.app",
          },
        });
        return response({ sent: true });
      } catch (err) {
        if ([404, 410].includes(err.statusCode))
          return response({ expired: true });
        return response(
          {
            error:
              "Push service did not accept this test. Check the connection and try again.",
          },
          502,
        );
      }
    }
    if (push?.length) after(() => deliver(push));
    return response(safe);
  } catch (e) {
    const message =
      e instanceof LearningError
        ? e.message
        : "Could not save that change. Please try again.";
    return response({ error: message }, 400);
  }
}
