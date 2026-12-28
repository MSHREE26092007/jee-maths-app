"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { useCall } from "./Call";
import {
  Hand,
  Maximize2,
  MessageCircle,
  Users,
  BarChart3,
  HelpCircle,
  FileText,
} from "lucide-react";
import { type Session, type Message, type State, clock } from "./live/client";
import { Participation } from "./live/Extras";
import { Paper } from "./live/Paper";
import { People, Quiz, Doubts, Replays } from "./live/Panels";
import { Recorder } from "./live/Recorder";
export function Board({
  room,
  teacher,
  userId,
  session,
  low,
  setLow,
}: {
  room: string;
  teacher: boolean;
  userId: string;
  session?: Session;
  low?: boolean;
  setLow?: (b: boolean) => void;
}) {
  const clean = useRef<HTMLCanvasElement>(null),
    root = useRef<HTMLDivElement>(null);
  const [lines, update] = useState<Message[]>([]),
    [tab, select] = useState("Chat");
  const [full, expand] = useState(false);
  const [unread, count] = useState(0);
  const active = useRef(tab);
  active.current = tab;
  const [k, setK] = useState(0);

  const [chat, setChat] = useState<{ name: string; text: string }[]>([]);
  const [hands, setHands] = useState<{ name: string; id: string }[]>([]);
  const [error, warn] = useState(""),
    [connected, connect] = useState(false);
  const raised = hands.some((x) => x.id === userId);
  const post = useCallback(
    async (kind: string, text = "", extra = {}) => {
      try {
        const r = await fetch("/api/live", {
          method: "POST",
          keepalive: kind === "leave",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "message",
            room,
            kind,
            text,
            ...extra,
          }),
        });
        if (!r.ok) throw Error((await r.json()).error);
        return true;
      } catch (e) {
        if (kind === "leave") return false;
        warn(e.message || "Could not send. Check your connection.");
        return false;
      }
    },
    [room],
  );
  const { panel, receive, disconnect, retry, local } = useCall(
    post,
    teacher,
    warn,
    session,
    low,
  );
  const s = session || {
    room,
    teacher,
    userId,
    state: { canDraw: true, page: 0, pages: 1 } as State,
    tab: "",
    title: "Shared whiteboard",
    warn,
    act: async () => false,
  };
  const { state, act } = s;
  const waiting = state.people?.filter((x) => x.waiting).length;
  const open = state.polls?.at(-1)?.until > state.serverTime;
  const tabList = [
    ["Chat", MessageCircle, unread],
    ...(session
      ? [
          ["Quiz", BarChart3, open ? 1 : 0],
          ["Doubts", HelpCircle, state.doubts.filter((d) => !d.reply).length],
          ...(teacher ? [["People", Users, waiting]] : []),
          ["Recap", FileText, 0],
        ]
      : []),
  ] as const;
  useEffect(() => {
    if (open && !teacher) select("Quiz");
  }, [open, teacher]);
  useEffect(() => {
    if (waiting) select("People");
  }, [waiting]);
  useEffect(() => {
    const changed = () => expand(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  useEffect(() => {
    const url = "/api/live?room=" + encodeURIComponent(room);

    let alive = true,
      last = Date.now(),
      polling = false;
    function apply(m: any) {
      if (!alive) return;
      switch (m.kind) {
        case "snapshot":
          update(m.lines);
          setChat(m.chat);
          setHands(m.hands);
          break;
        case "line":
          update((list) =>
            list.some((x) => x.id === m.id) ? list : [...list, m],
          );
          break;
        case "chat":
          if (active.current !== "Chat") count((n) => n + 1);
          setChat((c) => [...c, m].slice(-100));
          break;
        case "hands":
          setHands(m.items);
          break;
        case "refresh":
          void fetch(url, { cache: "no-store" })
            .then((r) => r.json())
            .then(apply)
            .catch(() => warn("Failed to refresh the board"));
          break;
        default:
          receive(m);
      }
    }
    const events = new EventSource(url);
    let renewal: ReturnType<typeof setTimeout> | undefined;
    function cancelRenewal() {
      clearTimeout(renewal);
      renewal = undefined;
    }
    events.onmessage = (e) => {
      if (!alive) return;
      const message = JSON.parse(e.data);
      last = Date.now();
      if (message.kind === "renew") {
        // EventSource reconnects with Last-Event-ID. Bound the interval
        // during which existing media can continue without a live stream.
        cancelRenewal();
        renewal = setTimeout(() => {
          cancelRenewal();
          events.close();
          disconnect();
          connect(false);
          warn("Classroom connection lost. Reload the page to rejoin.");
        }, 10000);
        return;
      }
      cancelRenewal();
      connect(true);
      if (message.kind !== "resumed") apply(message);
    };
    events.onerror = () => {
      if (renewal !== undefined && events.readyState === EventSource.CONNECTING)
        return;
      cancelRenewal();
      connect(false);
      last = 0;
      disconnect();
    };
    // Some reverse proxies buffer streams. Fall back to non-overlapping snapshots.
    const fallback = setInterval(async () => {
      if (polling || Date.now() - last < 6500) return;
      polling = true;
      const before = last;
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) {
          if (response.status === 401) location.assign("/login");
          return;
        }
        const state = await response.json();
        if (last === before) apply(state);
      } catch {
        connect(false);
      } finally {
        polling = false;
      }
    }, 600);

    return () => {
      alive = false;
      cancelRenewal();
      events.close();
      disconnect();

      clearInterval(fallback);
    };
  }, [room, receive, disconnect, retry, k]);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [chat, tab]);
  return (
    <div
      ref={root}
      className={"class-studio lesson" + (full ? " expanded" : "")}
    >
      <div className="between class-studio-head">
        <div className="row">
          <span className="chip">{connected ? "Live" : "Connecting…"}</span>
          <strong>{s.title}</strong>
          {session && (
            <small>
              {teacher ? "Host" : "Attendance · " + clock(state.seconds)}
            </small>
          )}
          {state.recording && (
            <strong className="rec">● Recording teacher</strong>
          )}
        </div>
        <div className="row">
          {session && (
            <button
              className="btn-ghost"
              aria-pressed={low}
              onClick={() => setLow(!low)}
            >
              {low ? "Low data on" : "Low data"}
            </button>
          )}
          <button
            className="btn-ghost"
            aria-label="Full screen"
            onClick={async () => {
              try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else if (!full && root.current.requestFullscreen)
                  await root.current.requestFullscreen();
                else expand(!full);
              } catch {
                expand(!full);
              }
            }}
          >
            <Maximize2 size={16} />
            {full ? "Exit" : "Focus"}
          </button>
          {teacher && session && (
            <>
              {!state.parent && !state.groups?.length && (
                <Recorder s={s} local={local} clean={clean} />
              )}
              <button
                className="danger"
                disabled={state.recording}
                onClick={() => {
                  if (
                    confirm(
                      "End class for everyone? This closes the lesson and publishes notes.",
                    )
                  )
                    act("end");
                }}
              >
                End class
              </button>
            </>
          )}
        </div>
      </div>
      {error && (
        <div className="between" role="alert">
          {error}
          <button onClick={() => warn("")}>Dismiss</button>
        </div>
      )}
      {!connected && (
        <button onClick={() => setK((n) => n + 1)}>Reconnect classroom</button>
      )}
      <div className="lesson-grid">
        <div className="stack class-stage">
          {session && <Participation s={s} />}
          {panel}
          <div className="between">
            <div className="row">
              <button
                aria-pressed={raised}
                onClick={() => post("hand", raised ? "down" : "up")}
              >
                <Hand size={16} />
                {raised ? "Lower hand" : "Raise hand"}
              </button>
              {session &&
                ["👏", "👍", "💡", "Slower", "Repeat"].map((text) => (
                  <button
                    className="btn-ghost"
                    key={text}
                    onClick={() => act("react", { text })}
                  >
                    {text}
                  </button>
                ))}
            </div>
            {session &&
              state.reactions.slice(-2).map((x, i) => (
                <small key={i}>
                  {x.name} · {x.text}
                </small>
              ))}
          </div>
          <Paper s={s} post={post} lines={lines} clean={clean} />
        </div>
        <aside className="side stack">
          <div className="tabs">
            {tabList.map(([name, Icon, n]: any) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  select(name);
                  if (name === "Chat") count(0);
                }}
              >
                <Icon size={17} />
                {name}
                {!!n && <sup>{n}</sup>}
              </button>
            ))}
          </div>
          {hands.length > 0 && (
            <div className="card" aria-live="polite">
              <b>Raised hands ({hands.length})</b>
              {hands.map((h) => (
                <div className="between" key={h.id}>
                  <span>{h.name}</span>
                  {teacher && (
                    <button
                      className="btn-ghost"
                      onClick={() => post("hand", "down", { target: h.id })}
                    >
                      Acknowledge
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <div hidden={tab !== "Chat"} className="discussion">
            <h3>Class chat</h3>
            <div
              role="log"
              ref={log}
              style={{ overflowY: "auto", maxHeight: 340 }}
            >
              {chat.map((m, i) => (
                <p key={i}>
                  <b>{m.name}</b> {m.text}
                </p>
              ))}
            </div>
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const input = e.currentTarget.elements.namedItem(
                  "text",
                ) as HTMLInputElement;
                const text = input.value.trim();
                if (!text) return;
                input.value = "";
                if (!(await post("chat", text)) && !input.value)
                  input.value = text;
              }}
            >
              <input
                name="text"
                required
                maxLength={2000}
                placeholder="Message the class"
              />
              <button>Send</button>
            </form>
          </div>
          {tab === "Quiz" && <Quiz s={s} />}
          {tab === "Doubts" && <Doubts s={s} />}
          {tab === "People" && <People s={s} />}
          {tab === "Recap" && <Replays s={s} />}
        </aside>
      </div>
    </div>
  );
}
