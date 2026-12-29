import { expect, mock, test } from "bun:test";
import { createHash } from "node:crypto";

// Exercise the real subscription handler without a database or a Vercel account.
let state;
const db = {
  messages: [],
  users: [{ id: "learner", role: "student", verifiedAt: 1 }, { id: "teacher", role: "teacher", verifiedAt: 1 }],
  sessions: [
    { id: "local", userId: "learner", until: Number.MAX_SAFE_INTEGER },
    { id: "other", userId: "learner", until: Number.MAX_SAFE_INTEGER },
    { id: "staff", userId: "teacher", until: Number.MAX_SAFE_INTEGER },
  ],
  rooms: [{ id: "demo" }],
};
const sql = async (strings, ...args) => {
  const statement = strings.join("?").trim();
  if (statement.startsWith("INSERT INTO apex_live")) return [];
  if (statement.startsWith("SELECT data FROM apex_live"))
    return [{ data: structuredClone(state) }];
  if (statement.startsWith("SELECT data FROM apex_state")) return [{ data: db }];
  if (statement.startsWith("UPDATE apex_live")) {
    state = structuredClone(args[0]);
    return [];
  }
  if (statement.startsWith("DELETE FROM apex_live")) {
    state = {};
    return [];
  }
  if (statement.startsWith("SELECT data->'events'"))
    return state.cursor > args[1] ? [{ events: state.events }] : [];
  throw new Error("Unexpected database call in renewal test");
};
sql.json = (v) => v;
sql.begin = (fn) => fn(sql);
mock.module("../src/lib/storage", () => ({ sql, init() {}, update() {}, unconfigured: false }));
const { subscribe, message } = await import("../src/lib/classroom");

function fixture() {
  const now = Date.now();
  state = {
    cursor: 7,
    hands: [["learner", "Learner"]],
    peers: [{
      id: "original",
      name: "Learner",
      userId: "learner",
      key: createHash("sha256").update("local").digest("hex"),
      mic: true,
      camera: true,
      screen: false,
      updated: now,
      resumeCursor: 5,
    }],
    events: [5, 6, 7].map((seq) => ({
      seq,
      time: now,
      event: { kind: "chat", text: String(seq) },
    })),
  };
}

async function connect(userId = "learner", session = "local") {
  const request = new Request("http://localhost/api/live?room=demo", {
    headers: { accept: "text/event-stream", "last-event-id": "original" },
  });
  const response = await subscribe(request, db, "demo", { id: userId, name: "Learner" }, session);
  return response.body.getReader();
}
async function next(reader) {
  const { value } = await reader.read();
  return JSON.parse(new TextDecoder().decode(value).slice(6));
}

const leave = (key, from = "original") =>
  message(key, { room: "demo", kind: "leave", from });

test("leave drops only the authenticated peer and is safe to repeat", async () => {
  fixture();
  for (const key of ["other", "staff"]) {
    await expect(leave(key)).rejects.toThrow("Access denied");
    expect(state.peers).toHaveLength(1);
    expect(state.hands).toHaveLength(1);
  }
  await leave("local");
  expect(state).toEqual({});
  await leave("local");
  expect(state).toEqual({});
});

test("leaving one tab keeps a rejoined peer and its hand until the last tab leaves", async () => {
  fixture();
  state.peers.push({ ...state.peers[0], id: "next" });
  state.peers.push({ ...state.peers[0], id: "observer", userId: "teacher" });
  await leave("local");
  expect(state.peers.map(p => p.id)).toEqual(["next", "observer"]);
  expect(state.hands).toHaveLength(1);
  expect(state.events.at(-1).event.kind).toBe("roster");
  await leave("local", "next");
  expect(state.hands).toEqual([]);
  expect(state.events.at(-2).event).toEqual({kind: "hands", items: []});
  expect(state.events.at(-1).event.peers.map(p => p.id)).toEqual(["observer"]);
});

test("renewal keeps peer identity, raised hand and media, replaying only missed events", async () => {
  fixture();
  const reader = await connect();
  try {
    expect(await next(reader)).toEqual({ kind: "resumed", id: "original" });
    expect((await next(reader)).text).toBe("6");
    expect((await next(reader)).text).toBe("7");
    expect(state.peers).toHaveLength(1);
    expect(state.peers[0]).toMatchObject({ mic: true, camera: true });
    expect(state.peers[0].resumeCursor).toBeUndefined();
    expect(state.hands).toEqual([["learner", "Learner"]]);
  } finally {
    await reader.cancel();
  }
});

for (const reason of ["different session", "different user", "expired peer", "no scheduled renewal"]) {
  test("a public peer ID alone cannot reclaim the stream: " + reason, async () => {
    fixture();
    if (reason === "expired peer") state.peers[0].updated -= 16000;
    if (reason === "no scheduled renewal") delete state.peers[0].resumeCursor;
    const reader = await connect(
      reason === "different user" ? "someone-else" : "learner",
      reason === "different session" ? "other" : "local",
    );
    try {
      expect((await next(reader)).kind).toBe("snapshot");
      const welcome = await next(reader);
      expect(welcome.kind).toBe("welcome");
      expect(welcome.id).not.toBe("original");
      await next(reader);
      expect(state.peers.find(p => p.id === welcome.id)).toMatchObject({
        mic: false, camera: false, screen: false,
      });
    } finally {
      await reader.cancel();
    }
  });
}
