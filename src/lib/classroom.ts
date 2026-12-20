import { DB, Row, readDb, user, staff, mutateDb } from "./db";

type Listener = (event: Row) => void;
type Room = {
  listeners: Map<Listener, string>;
  hands: Map<string, string>;
  screen?: { owner: string; shareId: string; text: string; expires: number };
};
// The single Next server holds only transient presence and the most recent frame.
const rooms = new Map<string, Room>();
function channel(room: string) {
  let ch = rooms.get(room);
  if (!ch) {
    ch = { listeners: new Map(), hands: new Map() };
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
function expire(ch: Room) {
  if (ch.screen && ch.screen.expires <= Date.now()) {
    delete ch.screen;
    publish(ch, { kind: "frame", text: "" });
  }
}
function snapshot(db: DB, room: string, ch: Room) {
  expire(ch);
  return {
    kind: "snapshot",
    lines: db.messages
      .filter((m) => m.room === room && m.kind === "line")
      .map((m) => m.text),
    chat: db.messages
      .filter((m) => m.room === room && m.kind === "chat")
      .slice(-100),
    hands: hands(ch).items,
    frame: ch.screen?.text || "",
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
        let closed = false;
        const send = (event: Row) => {
          if (closed) return;
          if (controller.desiredSize <= 0) {
            if (event.kind === "frame" && event.text) return;
            close();
            return;
          }
          controller.enqueue(
            encoder.encode("data: " + JSON.stringify(event) + "\n\n"),
          );
        };
        let ticks = 0;
        const timer = setInterval(() => {
          expire(ch);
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
            if (ch.screen?.owner === u.id) {
              delete ch.screen;
              publish(ch, { kind: "frame", text: "" });
            }
          }
          if (!ch.listeners.size) rooms.delete(room);
        };
        ch.listeners.set(send, u.id);
        req.signal.addEventListener("abort", close, { once: true });
        send(snapshot(db, room, ch));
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
    { room, kind, text, shareId } = b;
  if (!u || !(room === "board" || db.rooms.some((x) => x.id === room)))
    throw Error("Access denied");
  const ch = channel(room);
  expire(ch);
  if (kind === "frame") {
    if (!staff(u) || typeof shareId !== "string" || !shareId)
      throw Error("Faculty only");
    if (
      ch.screen &&
      (ch.screen.owner !== u.id || ch.screen.shareId !== shareId)
    )
      throw Error("Another screen is being shared");
    if (text) {
      if (
        typeof text !== "string" ||
        text.length > 1500000 ||
        !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(text)
      )
        throw Error("Invalid screen frame");
      ch.screen = { owner: u.id, shareId, text, expires: Date.now() + 4000 };
    } else delete ch.screen;
    publish(ch, { kind, text: text || "" });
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
