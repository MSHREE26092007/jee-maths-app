import { createHmac, randomUUID } from "node:crypto";
import { DB, Row, readDb, user, staff, mutateDb } from "./db";

type Listener = (event: Row) => void;
type Room = {
  listeners: Map<Listener, string>;
  hands: Map<string, string>;
  peers: Map<
    string,
    {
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
    peers: Array.from(ch.peers, ([id, { name, mic, camera, screen }]) => ({
      id,
      name,
      mic,
      camera,
      screen,
    })),
  });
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
    lines: db.messages
      .filter((m) => m.room === room && m.kind === "line")
      .map((m) => m.text),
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
        const timer = setInterval(() => {
          if (++ticks % 5 === 0) {
            if (!user(readDb(), key)) {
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
          if (!Array.from(ch.listeners.values()).includes(u.id)) {
            if (ch.hands.delete(u.id)) publish(ch, hands(ch));
          }
          ch.peers.delete(id);
          roster(ch);
          if (!ch.listeners.size) rooms.delete(room);
        };
        ch.listeners.set(send, u.id);
        req.signal.addEventListener("abort", close, { once: true });
        send(snapshot(db, room, ch));
        ch.peers.set(id, {
          key,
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
export function message(key: string, b: Row) {
  const db = readDb(),
    u = user(db, key),
    { room, kind, text } = b;
  if (!u || !(room === "board" || db.rooms.some((x) => x.id === room)))
    throw Error("Access denied");
  const ch = channel(room);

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
  if (kind === "clear") {
    if (!staff(u)) throw Error("Faculty only");
    mutateDb((d) => {
      d.messages = d.messages.filter(
        (m) => m.room !== room || m.kind !== "line",
      );
    });
    publish(ch, { kind });
    return;
  }
  if (typeof text !== "string" || !text.trim() || text.length > 2000)
    throw Error("Invalid message");
  if (kind === "line") {
    const points = JSON.parse(text);
    if (
      !Array.isArray(points) ||
      !points.length ||
      points.length > 140 ||
      points.some(
        (pair) =>
          !Array.isArray(pair) ||
          pair.length !== 2 ||
          !pair.every(Number.isFinite),
      )
    )
      throw Error("Invalid stroke");
  } else if (kind !== "chat") throw Error("Invalid message type");
  const item = { kind, room, text, name: u.name };
  mutateDb((d) => {
    d.messages.push(item);
  });
  publish(ch, item);
}
