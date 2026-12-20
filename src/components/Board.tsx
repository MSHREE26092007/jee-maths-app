"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { Hand, MonitorUp, Trash2 } from "lucide-react";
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
  const canvas = useRef<HTMLCanvasElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const [chat, setChat] = useState<{ name: string; text: string }[]>([]);
  const [hands, setHands] = useState<{ name: string; id: string }[]>([]);
  const [frame, setFrame] = useState(""),
    [sharing, setSharing] = useState(false),
    [error, warn] = useState(""),
    [connected, connect] = useState(false);
  const raised = hands.some((x) => x.id === userId);
  const post = useCallback(
    async (kind: string, text = "", extra = {}) => {
      try {
        const r = await fetch("/api/live", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "message",
            room,
            kind,
            text,
            ...extra,
          }),
          keepalive: kind === "frame" && !text,
        });
        if (!r.ok) throw Error((await r.json()).error);
        return true;
      } catch (e) {
        warn(e.message || "Could not send. Check your connection.");
        return false;
      }
    },
    [room],
  );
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
      polling = false,
      expiry: ReturnType<typeof setTimeout>;
    function screen(text: string) {
      clearTimeout(expiry);
      setFrame(text);
      if (text) expiry = setTimeout(() => setFrame(""), 5000);
    }
    function apply(m: any) {
      if (!alive) return;
      switch (m.kind) {
        case "snapshot":
          clear();
          for (const line of m.lines) draw(board, JSON.parse(line));
          setChat(m.chat);
          setHands(m.hands);
          screen(m.frame);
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
        case "frame":
          screen(m.text);
          break;
      }
    }
    const events = new EventSource(url);
    events.onmessage = (e) => {
      last = Date.now();
      connect(true);
      apply(JSON.parse(e.data));
    };
    events.onerror = () => {
      connect(false);
      last = 0;
      setFrame("");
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
      events.close();
      clearTimeout(expiry);
      clearInterval(timer);
      clearInterval(fallback);
    };
  }, [room, flush]);
  function point(e: React.PointerEvent<HTMLCanvasElement>): Point {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) * 900) / r.width),
      Math.round(((e.clientY - r.top) * 500) / r.height),
    ];
  }
  const stopShare = useRef<() => void>(() => {});
  useEffect(() => {
    const end = () => stopShare.current();
    window.addEventListener("pagehide", end);
    return () => {
      window.removeEventListener("pagehide", end);
      end();
    };
  }, []);
  async function share() {
    if (sharing) {
      stopShare.current();
      return;
    }
    warn("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 10 },
        audio: false,
      });
    } catch {
      warn(
        "Screen sharing was cancelled or unavailable. Use a secure desktop browser and allow screen capture.",
      );
      return;
    }
    const el = video.current;
    if (!el) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const shareId = crypto.randomUUID(),
      buffer = document.createElement("canvas");
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    function stop() {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      el.srcObject = null;
      setSharing(false);
      setFrame("");
      void post("frame", "", { shareId });
    }
    stopShare.current = stop;
    stream.getVideoTracks()[0].onended = stop;
    el.srcObject = stream;
    setSharing(true);
    async function capture() {
      if (stopped) return;
      if (el.videoWidth && el.readyState >= 2) {
        const scale = Math.min(1, 1280 / el.videoWidth, 900 / el.videoHeight);
        buffer.width = Math.round(el.videoWidth * scale);
        buffer.height = Math.round(el.videoHeight * scale);
        buffer
          .getContext("2d")
          .drawImage(el, 0, 0, buffer.width, buffer.height);
        const ok = await post("frame", buffer.toDataURL("image/jpeg", 0.76), {
          shareId,
        });
        if (stopped) {
          void post("frame", "", { shareId });
          return;
        }
        if (!ok) {
          stop();
          return;
        }
      }
      timer = setTimeout(capture, 140);
    }
    try {
      await el.play();
      await capture();
    } catch {
      stop();
    }
  }
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [chat]);
  return (
    <div className="split">
      <div className="stack" style={{ alignContent: "start" }}>
        <video ref={video} hidden muted playsInline autoPlay />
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
              <button onClick={share}>
                <MonitorUp size={16} />
                {sharing ? "Stop sharing" : "Share screen"}
              </button>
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
        {frame && (
          <img
            alt="Shared screen"
            style={{ width: "100%", maxHeight: "70vh", objectFit: "contain" }}
            src={frame}
          />
        )}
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
