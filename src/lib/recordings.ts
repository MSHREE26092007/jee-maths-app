import fs from "node:fs/promises";
import { sql } from "./storage";
import { Row, uid } from "./db";
import { requireRoom } from "./studio";

const prefix = (id: string) => "class-" + id + "-";
export async function savePart(id: string, index: number, data: Buffer) {
  const key = prefix(id) + index;
  if (sql) await sql`INSERT INTO apex_files VALUES (${key},${data})`;
  else await fs.writeFile(".data/" + key, data, { mode: 0o600, flag: "wx" });
}
export async function erase(id: string, index?: number) {
  const p = prefix(id);
  if (index !== undefined) {
    if (sql) await sql`DELETE FROM apex_files WHERE id=${p + index}`;
    else await fs.unlink(".data/" + p + index);
  } else if (sql) await sql`DELETE FROM apex_files WHERE id LIKE ${p + "%"}`;
  else
    for (const file of await fs.readdir(".data"))
      if (file.startsWith(p)) await fs.unlink(".data/" + file);
}
async function readPart(id: string, index: number): Promise<Uint8Array> {
  const key = prefix(id) + index;
  return sql
    ? (await sql`SELECT content FROM apex_files WHERE id=${key}`)[0].content
    : fs.readFile(".data/" + key);
}
export function begin(r: Row, mime: string, tab: string) {
  requireRoom(["video/webm", "video/mp4"].includes(mime));
  const started = Date.now();
  requireRoom(
    !r.records?.some((x: Row) => !x.done && x.updated > started - 60000),
    "A recording is already running",
  );
  const rec = {
    id: uid(),
    tab,
    started,
    updated: started,
    mime,
    size: 0,
    parts: [],
  };
  (r.records ??= []).push(rec);
  return rec.id;
}
// Serve only the requested bytes. A long replay never needs to fit in one function's memory.
export function playback(rec: Row, range: string | null, download: boolean) {
  const { size, mime, parts, id } = rec;
  const m = range?.match(/^bytes=(\d*)-(\d*)$/);
  const start = m ? (m[1] ? +m[1] : Math.max(0, size - Number(m[2]))) : 0;
  const end = m?.[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  if (range && (!m || start > end || start >= size))
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": "bytes */" + size },
    });
  let pos = 0,
    i = 0;
  while (pos + parts[i] <= start) pos += parts[i++];
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const part = await readPart(id, i++);
      controller.enqueue(
        new Uint8Array(part.subarray(Math.max(0, start - pos), end - pos + 1)),
      );
      pos += part.length;
      if (pos > end) controller.close();
    },
  });
  return new Response(stream, {
    status: m ? 206 : 200,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Type": mime,
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      ...(m
        ? { "Content-Range": "bytes " + start + "-" + end + "/" + size }
        : {}),
      ...(download
        ? {
            "Content-Disposition":
              'attachment; filename="lesson.' + mime.split("/")[1] + '"',
          }
        : {}),
    },
  });
}
