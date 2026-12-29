import type postgres from "postgres";
import { sql } from "./storage";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { DB, Row, readDb, user, staff, mutateDb } from "./db";

import { access, host, requireRoom } from "./studio";
import { validInk, ink } from "./ink";
type Listener = (event: Row) => void;
type Room = {
  listeners: Map<Listener, string>;
  hands: Map<string, string>;
  peers: Map<
    string,
    {
      userId?: string;
      teacher?: boolean;
      updated?: number;
      resumeCursor?: number;
      close?: () => void;
      send: Listener;
      key: string;
      name: string;
      mic: boolean;
      camera: boolean;
      screen: boolean;
    }
  >;
};
// The single Next server holds transient presence and routes targeted signaling.
const rooms = new Map<string, Room>();
function channel(room: string) {
  let ch = rooms.get(room);
  if (!ch) {
    ch = { listeners: new Map(), hands: new Map(), peers: new Map() };
    rooms.set(room, ch);
  }
  return ch;
}
function publish(ch: Room, event: Row) {
  for (const send of ch.listeners.keys()) send(event);
}
function hands(ch: Room) {
  return {
    kind: "hands",
    items: Array.from(ch.hands, ([id, name]) => ({ id, name })),
  };
}
function roster(ch: Room) {
  publish(ch, {
    kind: "roster",
    peers: Array.from(
      ch.peers,
      ([id, { name, mic, camera, screen, teacher, userId }]) => ({
        userId,
        teacher,
        id,
        name,
        mic,
        camera,
        screen,
      }),
    ),
  });
}
function removePeer(ch: Room, id: string) {
  const peer = ch.peers.get(id);
  if (!peer) return;
  ch.peers.delete(id);
  if (
    ![...ch.peers.values()].some((p) => p.userId === peer.userId) &&
    ch.hands.delete(peer.userId)
  )
    publish(ch, hands(ch));
  roster(ch);
}
function iceServers(id: string) {
  const servers: RTCIceServer[] = [];
  const stun = process.env.STUN_URL ?? "stun:stun.l.google.com:19302";
  if (stun) servers.push({ urls: stun });
  const { TURN_URL, TURN_SECRET } = process.env;
  if (TURN_URL && TURN_SECRET) {
    const username = Math.floor(Date.now() / 1000 + 14400) + ":" + id;
    servers.push({
      urls: TURN_URL.split(","),
      username,
      credential: createHmac("sha1", TURN_SECRET)
        .update(username)
        .digest("base64"),
    });
  }
  return servers;
}
function snapshot(db: DB, room: string, ch: Room) {
  return {
    kind: "snapshot",
    lines: db.messages.filter(
      (m) => m.room === room && m.kind === "line" && !m.hidden,
    ),
    chat: db.messages
      .filter((m) => m.room === room && m.kind === "chat")
      .slice(-100),
    hands: hands(ch).items,
  };
}
export function subscribe(
  req: Request,
  db: DB,
  room: string,
  u: Row,
  key: string,
) {
  if (sql) return cloudStream(req, db, room, u, key);
  const ch = channel(room);
  if (!req.headers.get("accept")?.includes("text/event-stream"))
    return Response.json(snapshot(db, room, ch), {
      headers: { "Cache-Control": "no-store" },
    });
  const encoder = new TextEncoder();
  let close = () => {};
  const stream = new ReadableStream(
    {
      start(controller) {
        const id = randomUUID();
        let closed = false;
        const send = (event: Row) => {
          if (closed) return;
          if (controller.desiredSize <= 0) {
            close();
            return;
          }
          controller.enqueue(
            encoder.encode("data: " + JSON.stringify(event) + "\n\n"),
          );
        };
        let ticks = 0;
        const timer = setInterval(async () => {
          if (++ticks % 5 === 0) {
            const current = await readDb();
            if (!access(current, room, user(current, key))) {
              close();
              return;
            }
            send({ kind: "ping" });
          }
        }, 1000);
        close = () => {
          if (closed) return;
          closed = true;
          clearInterval(timer);
          ch.listeners.delete(send);
          req.signal.removeEventListener("abort", close);
          try {
            controller.close();
          } catch {}
          removePeer(ch, id);
          if (!ch.listeners.size) rooms.delete(room);
        };
        ch.listeners.set(send, u.id);
        req.signal.addEventListener("abort", close, { once: true });
        send(snapshot(db, room, ch));
        ch.peers.set(id, {
          key,
          userId: u.id,
          teacher: staff(u),
          close,
          send,
          name: u.name,
          mic: false,
          camera: false,
          screen: false,
        });
        send({ kind: "welcome", id, iceServers: iceServers(id) });
        roster(ch);
      },
      cancel() {
        close();
      },
    },
    { highWaterMark: 16 },
  );
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
export async function message(key: string, b: Row) {
  const db = await readDb(),
    u = user(db, key),
    { kind, text } = b;
  if (u && b.room === "board") b = { ...b, room: "board:" + u.id };
  const room = b.room;
  if (
    !u ||
    !(room === "board:" + u.id || db.rooms.some((x) => x.id === room)) ||
    (kind !== "leave" && !access(db, room, u))
  )
    throw Error("Access denied");
  const r = db.rooms.find((x) => x.id === room);
  if (r && kind === "media" && b.mic)
    requireRoom(
      r.members[u.id].speak,
      "Raise your hand to request the microphone",
    );
  if (sql)
    return withRoom(room, (ch, _cursor, tx) =>
      deliver(ch, u, sessionTag(key), b, tx),
    );
  return deliver(channel(room), u, key, b);
}
// Do not borrow another connection while holding the room lock. Commit
// the saved whiteboard/chat and the corresponding event together.
async function changeMessages(
  tx: postgres.TransactionSql | undefined,
  apply: (db: DB) => void,
) {
  if (!tx) return mutateDb(apply);
  const [row] = await tx`SELECT data FROM apex_state WHERE id=1 FOR UPDATE`;
  apply(row.data);
  await tx`UPDATE apex_state SET data=${tx.json(row.data)} WHERE id=1`;
}
async function deliver(
  ch: Room,
  u: Row,
  key: string,
  b: Row,
  tx?: postgres.TransactionSql,
) {
  const { kind, room, text } = b;
  if (kind === "leave") {
    // A backgrounded serverless stream may miss the HTTP abort. A late
    // departure is harmless and must never drop a replacement connection.
    const peer = ch.peers.get(b.from);
    if (!peer) return;
    if (peer.key !== key || peer.userId !== u.id) throw Error("Access denied");
    if (peer.close) peer.close();
    else removePeer(ch, b.from);
    return;
  }
  if (kind === "signal" || kind === "media") {
    const peer = ch.peers.get(b.from);
    if (!peer || peer.key !== key) throw Error("Class connection expired");
    if (kind === "signal") {
      const target = ch.peers.get(b.target);
      if (!target || target === peer) return;
      if (typeof text !== "string" || text.length > 100000)
        throw Error("Invalid signal");
      target.send({ kind, from: b.from, text });
    } else {
      if (b.screen && !staff(u)) throw Error("Faculty only");
      if (
        b.screen &&
        Array.from(ch.peers.values()).some((p) => p !== peer && p.screen)
      )
        throw Error("Another screen is being shared");
      peer.screen = b.screen === true;
      peer.mic = b.mic === true;
      peer.camera = b.camera === true;
      roster(ch);
    }
    return;
  }
  if (kind === "hand") {
    if (text === "up") ch.hands.set(u.id, u.name);
    else if (text === "down")
      ch.hands.delete(staff(u) && b.target ? b.target : u.id);
    else throw Error("Invalid hand action");
    publish(ch, hands(ch));
    return;
  }
  if (["clear", "undo", "redo"].includes(kind)) {
    requireRoom(staff(u));
    await changeMessages(tx, (d) => {
      requireRoom(access(d, room, u));
      const r = d.rooms.find((x) => x.id === room);
      const page = r?.page || 0;
      const same = (m: Row) =>
        m.room === room && m.kind === "line" && ink(m).page === page;
      if (kind === "clear") d.messages = d.messages.filter((m) => !same(m));
      else {
        const lines = d.messages.filter(same);
        const selected =
          kind === "undo"
            ? lines.filter((m) => !m.hidden).at(-1)
            : lines.find((m) => m.hidden);
        if (selected)
          for (const m of lines)
            if (
              ink(m).group === ink(selected).group &&
              m.userId === selected.userId
            )
              m.hidden = kind === "undo";
      }
    });
    publish(ch, { kind: "refresh" });
    return;
  }
  requireRoom(
    typeof text === "string" &&
      text.trim() &&
      text.length <= (kind === "line" ? 4000 : 2000),
    "Invalid message",
  );
  requireRoom(kind === "line" || kind === "chat");
  const item = {
    id: randomUUID(),
    kind,
    room,
    text,
    name: u.name,
    userId: u.id,
    teacher: staff(u),
  };
  await changeMessages(tx, (d) => {
    requireRoom(access(d, room, u));
    if (kind === "line") {
      const r = d.rooms.find((x) => x.id === room);
      if (r)
        requireRoom(
          host(r, u) || r.members[u.id].draw,
          "Ask the teacher for board access",
        );
      const x = JSON.parse(text);
      requireRoom(
        validInk(x) && x.page === (r?.page || 0),
        "Invalid drawing or page changed",
      );
      if (x.tool === "Slide")
        requireRoom(
          r &&
            host(r, u) &&
            r.assets?.some((a: Row) => a.kind === "slide" && a.id === x.value),
        );
      if (["Graph", "Surface"].includes(x.tool)) {
        const params = JSON.parse(x.value);
        requireRoom(
          Array.isArray(params) &&
            params.length === 4 &&
            params.every((n) => Number.isFinite(n) && Math.abs(n) <= 20),
        );
      }
      d.messages = d.messages.filter(
        (m) =>
          !(
            m.room === room &&
            m.kind === "line" &&
            m.hidden &&
            ink(m).page === x.page
          ),
      );
    }
    d.messages.push(item);
  });
  publish(ch, item);
}

// A Vercel request may reach a different instance from its event stream.
// Serialize room changes and keep a short replay window for active listeners.
const sessionTag = (key: string) =>
  createHash("sha256").update(key).digest("hex");
async function withRoom(
  room: string,
  fn: (
    ch: Room,
    cursor: number,
    tx: postgres.TransactionSql,
  ) => Promise<void> | void,
) {
  return sql.begin(async (tx) => {
    await tx`INSERT INTO apex_live VALUES (${room},'{}') ON CONFLICT DO NOTHING`;
    const [row] =
      await tx`SELECT data FROM apex_live WHERE room=${room} FOR UPDATE`;
    const now = Date.now(),
      state = row.data;
    const events: Row[] = (state.events || []).filter(
      (x: Row) => x.time > now - 20000,
    );
    let cursor = state.cursor || 0;
    const queue = (event: Row, target?: string) =>
      events.push({ event, target, time: now, seq: ++cursor });
    const ch: Room = {
      listeners: new Map([[(e) => queue(e), ""]]),
      hands: new Map(state.hands || []),
      peers: new Map(),
    };
    for (const peer of state.peers || []) {
      if (peer.updated > now - 15000)
        ch.peers.set(peer.id, { ...peer, send: (e: Row) => queue(e, peer.id) });
    }
    if (ch.peers.size < (state.peers?.length || 0)) {
      for (const id of ch.hands.keys())
        if (![...ch.peers.values()].some((p) => p.userId === id))
          ch.hands.delete(id);
      roster(ch);
      publish(ch, hands(ch));
    }
    await fn(ch, cursor, tx);
    if (!ch.peers.size) {
      await tx`DELETE FROM apex_live WHERE room=${room}`;
      return;
    }
    const peers = [...ch.peers].map(([id, { send, ...peer }]) => ({
      id,
      ...peer,
    }));
    const data = {
      peers,
      hands: [...ch.hands],
      cursor,
      events: events.slice(-400),
    };
    await tx`UPDATE apex_live SET data=${tx.json(data)} WHERE room=${room}`;
  });
}
async function cloudStream(
  req: Request,
  db: DB,
  room: string,
  u: Row,
  key: string,
) {
  if (!req.headers.get("accept")?.includes("text/event-stream")) {
    const [row] =
      await sql`SELECT data->'hands' AS hands FROM apex_live WHERE room=${room}`;
    const ch: Room = {
      hands: new Map(row?.hands || []),
      listeners: new Map(),
      peers: new Map(),
    };
    return Response.json(snapshot(db, room, ch), {
      headers: { "Cache-Control": "no-store" },
    });
  }
  let id: string = randomUUID();
  const previous = req.headers.get("last-event-id");
  let cursor = 0,
    closed = false,
    timer: ReturnType<typeof setTimeout>;
  const stop = async () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    req.signal.removeEventListener("abort", stop);
    await withRoom(room, (ch) => removePeer(ch, id)).catch(() => {});
  };
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      function send(event: Row) {
        if (!closed)
          controller.enqueue(
            encoder.encode("data: " + JSON.stringify(event) + "\n\n"),
          );
      }
      const start = Date.now();
      let heartbeat = start;
      async function poll() {
        if (closed) return;
        try {
          if (Date.now() - heartbeat >= 4500) {
            const current = await readDb();
            if (!access(current, room, user(current, key)))
              throw Error("Reconnect");
            heartbeat = Date.now();
            const renew = heartbeat - start > 285000;
            await withRoom(room, (ch) => {
              const peer = ch.peers.get(id);
              if (!peer) throw Error("Expired");
              peer.updated = heartbeat;
              if (renew) peer.resumeCursor = cursor;
            });
            // Renew the HTTP stream before the host's five-minute limit.
            // Keep the peer alive for the normal 15-second presence lease.
            if (renew) {
              if (closed) return;
              controller.enqueue(
                encoder.encode(
                  `retry: 750\nid: ${id}\ndata: {"kind":"renew"}\n\n`,
                ),
              );
              closed = true;
              req.signal.removeEventListener("abort", stop);
              controller.close();
              return;
            }
            send({ kind: "ping" });
          }
          const [row] =
            await sql`SELECT data->'events' AS events FROM apex_live WHERE room=${room} AND (data->>'cursor')::bigint > ${cursor}`;
          if (row && row.events[0]?.seq > cursor + 1) throw Error("Reconnect");
          for (const e of row?.events ?? []) {
            if (e.seq <= cursor) continue;
            if (!e.target || e.target === id) send(e.event);
            cursor = e.seq;
          }
          if (!closed) timer = setTimeout(poll, 180);
        } catch {
          if (!closed) controller.close();
          await stop();
        }
      }
      await withRoom(room, async (ch, seq, tx) => {
        // A peer ID is public. Only the original signed-in session may
        // resume a planned renewal, once, at the server's saved cursor.
        if (previous) {
          const prior = ch.peers.get(previous);
          if (
            prior?.resumeCursor !== undefined &&
            prior.key === sessionTag(key) &&
            prior.userId === u.id
          ) {
            id = previous;
            cursor = prior.resumeCursor;
            delete prior.resumeCursor;
            prior.updated = start;
            send({ kind: "resumed", id });
            return;
          }
        }
        cursor = seq;
        ch.peers.set(id, {
          name: u.name,
          key: sessionTag(key),
          userId: u.id,
          teacher: staff(u),
          updated: start,
          mic: false,
          camera: false,
          screen: false,
          send: () => {},
        });
        const [row] = await tx`SELECT data FROM apex_state WHERE id=1`;
        send(snapshot(row.data, room, ch));
        send({ kind: "welcome", id, iceServers: iceServers(id) });
        roster(ch);
      });
      if (req.signal.aborted) {
        await stop();
        return;
      }
      req.signal.addEventListener("abort", stop, { once: true });
      await poll();
    },
    cancel: stop,
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "private, no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
