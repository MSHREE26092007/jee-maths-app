import { NextRequest } from "next/server";
import { DB, Row, readDb, mutateDb, user, uid } from "@/lib/db";
import {
  access,
  host,
  invited,
  operate,
  requireRoom,
  RoomError,
  view,
} from "@/lib/studio";
import { begin, erase, savePart, playback } from "@/lib/recordings";
import { ticket, moderate, conference } from "@/lib/conference";

export const maxDuration = 300;
function context(db: DB, req: NextRequest) {
  const u = user(db, req.cookies.get("session")?.value),
    r = db.rooms.find((x) => x.id === req.nextUrl.searchParams.get("room"));
  requireRoom(u && r && invited(r, u));
  return { r, u, teacher: host(r, u) };
}
function fail(e: unknown) {
  return Response.json(
    {
      error:
        e instanceof RoomError
          ? e.message
          : "Classroom unavailable. Try again.",
    },
    { status: e instanceof RoomError ? 403 : 500 },
  );
}
export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams,
      db = await readDb(),
      { u, r, teacher } = context(db, req);
    const id = q.get("file");
    if (id) {
      const file = r.assets?.find((x: Row) => x.id === id);
      const shared = r.doubts?.some((x: Row) => x.image === id && !x.private);
      const rec = r.records?.find((x: Row) => x.id === id && x.done);
      requireRoom(
        rec ||
          (file &&
            (file.kind === "slide" || teacher || file.by === u.id || shared)),
      );
      return playback(rec || file, req.headers.get("range"), q.has("download"));
    }
    const tab = q.get("tab");
    if (q.has("ticket")) {
      requireRoom(access(db, r.id, u) && r.members[u.id].tab === tab);
      return Response.json(await ticket(r, u), {
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    return Response.json(
      { ...view(db, r, u, tab), conference },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (e) {
    return fail(e);
  }
}
export async function POST(req: NextRequest) {
  try {
    const origin = req.headers.get("origin");
    requireRoom(
      req.headers.get("sec-fetch-site") !== "cross-site" &&
        (!origin ||
          [
            req.headers.get("host"),
            req.headers.get("x-forwarded-host"),
          ].includes(new URL(origin).host)),
    );
    const q = req.nextUrl.searchParams;
    const type = req.headers.get("content-type");
    if (type === "application/octet-stream" || type === "image/jpeg") {
      const db = await readDb(),
        { r, u, teacher } = context(db, req);
      requireRoom(access(db, r.id, u) && r.members[u.id].tab === q.get("tab"));
      requireRoom(
        Number(req.headers.get("content-length")) <= 2000000,
        "Upload too large",
      );
      const data = Buffer.from(await req.arrayBuffer());
      requireRoom(data.length && data.length <= 2000000, "Use a smaller file");
      const asset = type === "image/jpeg",
        kind = q.get("kind"),
        id = asset ? uid() : q.get("record"),
        i = asset ? 0 : Number(q.get("index"));
      if (asset)
        requireRoom(
          (kind === "photo" || (teacher && kind === "slide")) &&
            data[0] === 255 &&
            data[1] === 216 &&
            data[2] === 255 &&
            (r.assets?.filter((x: Row) => x.by === u.id).length || 0) < 100,
          "Choose a JPEG within the class upload limit",
        );
      else
        requireRoom(
          teacher &&
            r.records?.some(
              (x: Row) =>
                x.id === id &&
                !x.done &&
                x.tab === q.get("tab") &&
                x.parts.length === i &&
                x.size < 1e9,
            ),
          "Recording closed or exceeded 1 GB",
        );
      await savePart(id, i, data);
      try {
        await mutateDb((d) => {
          const { r, u } = context(d, req);
          requireRoom(
            access(d, r.id, u) && r.members[u.id].tab === q.get("tab"),
          );
          if (asset)
            (r.assets ??= []).push({
              id,
              kind,
              by: u.id,
              mime: type,
              size: data.length,
              parts: [data.length],
            });
          else {
            const rec = r.records.find(
              (x: Row) => x.id === id && !x.done && x.parts.length === i,
            );
            requireRoom(rec);
            rec.size += data.length;
            rec.parts.push(data.length);
            rec.updated = Date.now();
          }
        });
      } catch (e) {
        await erase(id, i);
        throw e;
      }
      return Response.json({ id });
    }
    requireRoom(
      type?.startsWith("application/json") &&
        Number(req.headers.get("content-length")) < 50000,
    );
    const b = await req.json();
    const result = await mutateDb((db) => {
      const { u, r, teacher } = context(db, req);
      let id: string;
      if (["record", "finish", "delete"].includes(b.act)) {
        requireRoom(teacher);
        if (b.act === "record") {
          requireRoom(
            access(db, r.id, u) &&
              r.members[u.id].tab === b.tab &&
              b.consent === true &&
              !r.parent &&
              !db.rooms.some((x) => x.parent === r.id && !x.ended),
          );
          id = begin(r, b.mime, b.tab);
        } else {
          const rec = r.records?.find((x: Row) => x.id === b.id);
          requireRoom(rec);
          if (b.act === "finish") {
            requireRoom(
              !rec.done &&
                rec.size > 0 &&
                rec.parts.length === b.parts &&
                b.tab === rec.tab,
            );
            rec.done = Date.now();
          } else {
            r.records = r.records.filter((x: Row) => x !== rec);
            id = rec.id;
          }
        }
      } else operate(db, r, u, b);
      const groups = teacher
        ? db.rooms.filter((x) => x.parent === r.id).map((x) => x.id)
        : [];
      return { r, teacher, id, groups, data: view(db, r, u, b.tab) };
    });
    if (b.act === "delete") await erase(result.id);
    const warning = result.teacher ? await moderate(result.r, b) : undefined;
    if (
      result.teacher &&
      ["end", "closeGroups", "remove", "unenroll"].includes(b.act)
    )
      await Promise.all(
        result.groups.map((id) =>
          moderate({ id }, b.act === "closeGroups" ? { act: "end" } : b),
        ),
      );
    return Response.json({
      ...result.data,
      conference,
      id: result.id,
      warning,
    });
  } catch (e) {
    return fail(e);
  }
}
