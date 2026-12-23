"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { useCall } from "./Call";
import { Hand, Trash2 } from "lucide-react";
type Point = [number, number];
function draw(canvas: HTMLCanvasElement, points: Point[]) {
  if (!canvas || !points.length) return;
  const ctx = canvas.getContext("2d");
  ctx.strokeStyle = ctx.fillStyle = "#4939bc";
  ctx.lineWidth = 3;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  if (points.length === 1) {
    ctx.arc(...points[0], 1.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.moveTo(...points[0]);
  for (const p of points.slice(1)) ctx.lineTo(...p);
  ctx.stroke();
}
export function Board({
  room,
  teacher,
  userId,
}: {
  room: string;
  teacher: boolean;
  userId: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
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
  const { panel, receive, disconnect, retry } = useCall(post, teacher, warn);
  const pts = useRef<Point[]>([]),
    dirty = useRef(false);
  const pending = useRef(Promise.resolve());
  const flush = useCallback(
    (end = false) => {
      if (dirty.current) {
        const text = JSON.stringify(pts.current);
        pending.current = pending.current.then(async () => {
          await post("line", text);
        });
        dirty.current = false;
        pts.current = pts.current.slice(-1);
      }
      if (end) pts.current = [];
    },
    [post],
  );
  useEffect(() => {
    const url = "/api/live?room=" + encodeURIComponent(room);
    const board = canvas.current;
    const clear = () => board.getContext("2d").clearRect(0, 0, 900, 500);
    let alive = true,
      last = Date.now(),
      polling = false;
    function apply(m: any) {
      if (!alive) return;
      switch (m.kind) {
        case "snapshot":
          clear();
          for (const line of m.lines) draw(board, JSON.parse(line));
          setChat(m.chat);
          setHands(m.hands);
          break;
        case "line":
          draw(board, JSON.parse(m.text));
          break;
        case "chat":
          setChat((c) => [...c, m].slice(-100));
          break;
        case "hands":
          setHands(m.items);
          break;
        case "clear":
          clear();
          dirty.current = false;
          pts.current = [];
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
    const timer = setInterval(() => flush(), 75);
    return () => {
      alive = false;
      cancelRenewal();
      events.close();
      disconnect();
      clearInterval(timer);
      clearInterval(fallback);
    };
  }, [room, flush, receive, disconnect, retry]);
  function point(e: React.PointerEvent<HTMLCanvasElement>): Point {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) * 900) / r.width),
      Math.round(((e.clientY - r.top) * 500) / r.height),
    ];
  }
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [chat]);
  return (
    <div className="split">
      <div className="stack" style={{ alignContent: "start" }}>
        {panel}
        <div className="row">
          <span className="chip">{connected ? "Live" : "Connecting…"}</span>
          <button
            aria-pressed={raised}
            onClick={() => post("hand", raised ? "down" : "up")}
          >
            <Hand size={16} />
            {raised ? "Lower hand" : "Raise hand"}
          </button>
          {teacher && (
            <>
              <button
                className="btn-ghost"
                aria-label="Clear"
                onClick={async () => {
                  flush(true);
                  await pending.current;
                  await post("clear");
                }}
              >
                <Trash2 size={18} />
                Clear
              </button>
            </>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <canvas
          ref={canvas}
          width={900}
          height={500}
          aria-label="Shared whiteboard"
          onPointerDown={(e) => {
            if (!e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            pts.current = [point(e)];
            dirty.current = true;
            draw(canvas.current, pts.current);
          }}
          onPointerMove={(e) => {
            if (
              !e.currentTarget.hasPointerCapture(e.pointerId) ||
              !pts.current.length
            )
              return;
            const p = point(e);
            draw(canvas.current, [pts.current.at(-1), p]);
            pts.current.push(p);
            dirty.current = true;
            if (pts.current.length === 130) flush();
          }}
          onLostPointerCapture={() => flush(true)}
          onPointerUp={() => flush(true)}
          onPointerCancel={() => flush(true)}
        />
      </div>
      <div>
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
        <div className="card">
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
      </div>
    </div>
  );
}
