"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import MathRenderer from "./MathRenderer";
import { question, chapters, plans } from "@/data/jeeData";
import { ArrowRight, Hand, MonitorUp, Trash2 } from "lucide-react";
async function send(data: any) {
  const r = await fetch("/api/study", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return r.json();
}
export function Refresh() {
  const r = useRouter();
  useEffect(() => {
    const t = setInterval(() => r.refresh(), 8000);
    return () => clearInterval(t);
  }, [r]);
  return null;
}
export function Practice({
  start,
  chapter,
}: {
  start: number;
  chapter: string;
}) {
  const [count, set] = useState(start),
    [result, show] = useState<any>(),
    [busy, wait] = useState(false);
  const c = chapters.indexOf(chapter);
  const id = (c < 0 ? count : count * 6 + c) % 240;
  return (
    <div className="split">
      <div className="card stack">
        <div className="between">
          <b>{question(result?.qid ?? id).chapter}</b>
          <small>{count} of 15 answered today</small>
        </div>
        <progress value={count} max={15} />
        <MathRenderer content={question(result?.qid ?? id).front} />
        {result?.correct != null ? (
          <>
            <strong>
              {result.correct ? "Correct" : "Saved to your mistake notebook"} ·{" "}
              {result.answer}
            </strong>
            <MathRenderer content={result.solution} />
            <button onClick={() => show(null)}>
              Next question <ArrowRight size={18} />
            </button>
            <a href="/revise">Review mistakes</a>
          </>
        ) : (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              const answer = new FormData(e.currentTarget).get("answer");
              try {
                const r = await send({
                  action: "practice-answer",
                  qid: id,
                  answer,
                });
                show({ ...r, qid: id });
                if (!r.error) set(count + 1);
              } finally {
                wait(false);
              }
            }}
          >
            <input
              required
              name="answer"
              type="number"
              step="any"
              placeholder="Your numerical answer"
            />
            <button disabled={busy}>Check answer</button>
            {result?.error}
          </form>
        )}
      </div>
      <div className="card stack">
        <b>Practise by chapter</b>
        {["All topics", ...chapters].map((x) => (
          <a
            key={x}
            className={x === chapter ? "accent" : ""}
            href={"?chapter=" + encodeURIComponent(x)}
          >
            {x}
          </a>
        ))}
      </div>
    </div>
  );
}
export function Pricing({ signed }: { signed: boolean }) {
  const [annual, toggle] = useState(true);
  return (
    <>
      <div className="row">
        {["Annual", "Monthly"].map((x, i) => (
          <button
            key={x}
            className={annual === (i === 0) ? "" : "btn-ghost"}
            onClick={() => toggle(!i)}
          >
            {x}
          </button>
        ))}
      </div>
      <div className="grid3">
        {plans.map((x, i) => (
          <div className="card" key={x}>
            <span className="chip">{x}</span>
            <h2>
              ₹
              {([999, 1499, 1999][i] * (annual ? 10 : 1)).toLocaleString(
                "en-IN",
              )}
            </h2>
            <p>
              per {annual ? "year" : "month"} ·{" "}
              {
                [
                  "Practice and revision",
                  "Plus live classes",
                  "Plus individual mentoring",
                ][i]
              }
            </p>
            <a
              className="btn"
              href={(signed ? "/profile" : "/enroll") + "?plan=" + x}
            >
              Choose {x}
            </a>
          </div>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            {["Includes", ...plans].map((p) => (
              <th key={p}>{p}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {["Mock tests", "Live classes", "Mentoring"].map((x, i) => (
            <tr key={x}>
              <td>{x}</td>
              {plans.map((p, j) => (
                <td key={p}>{j >= i ? "Yes" : "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Questions</h2>
      {["When will I be charged?", "Can I change my selection?"].map((x, i) => (
        <details className="card" key={x}>
          <summary>{x}</summary>
          {i
            ? "Yes, from your profile."
            : "No payments are collected here. Choosing a plan records your interest."}
        </details>
      ))}
    </>
  );
}
export function Board({ room, teacher }: { room: string; teacher: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const [messages, set] = useState<any[]>([]),
    [sharing, share] = useState(false),
    [error, warn] = useState("");
  const post = (kind: string, text = "") =>
    send({ action: "message", room, kind, text });
  useEffect(() => {
    let live = true;
    async function load() {
      const items = await (
        await fetch("/api/live?room=" + encodeURIComponent(room))
      ).json();
      if (!live || !Array.isArray(items)) return;
      set(items);
      const ctx = ref.current?.getContext("2d");
      if (!ctx) return;
      ctx.clearRect(0, 0, 900, 500);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#4939bc";
      for (const m of items.filter((x) => x.kind === "line")) {
        try {
          const pts = JSON.parse(m.text);
          ctx.beginPath();
          for (const [x, y] of pts) ctx.lineTo(x, y);
          ctx.stroke();
        } catch {}
      }
    }
    load();
    const timer = setInterval(load, 1200);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [room]);
  const pts = useRef<number[][]>([]);
  const frame = messages.find((x) => x.kind === "frame")?.text;
  async function screen() {
    if (sharing) {
      stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      });
      video.current.srcObject = stream;
      stream.getVideoTracks()[0].onended = stop;
      share(true);
    } catch {
      warn(
        "Screen sharing requires permission in a supported desktop browser.",
      );
    }
  }
  function stop() {
    (video.current?.srcObject as MediaStream)
      ?.getTracks()
      .forEach((t) => t.stop());
    share(false);
    post("frame");
  }
  useEffect(() => {
    if (!sharing) return;
    const el = video.current,
      c = document.createElement("canvas");
    c.width = 800;
    c.height = 450;
    const timer = setInterval(() => {
      c.getContext("2d").drawImage(el, 0, 0, 800, 450);
      post("frame", c.toDataURL("image/jpeg", 0.55));
    }, 1500);
    return () => {
      clearInterval(timer);
      (el.srcObject as MediaStream)?.getTracks().forEach((t) => t.stop());
      post("frame");
    };
  }, [sharing]);
  return (
    <div className="split">
      <div>
        <video ref={video} hidden muted autoPlay />
        {frame?.startsWith("data:image/jpeg;") && (
          <img src={frame} alt="Shared screen" />
        )}
        <canvas
          ref={ref}
          width={900}
          height={500}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pts.current = [];
          }}
          onPointerMove={(e) => {
            const el = e.currentTarget;
            if (!el.hasPointerCapture(e.pointerId)) return;
            const a = pts.current,
              p = [
                Math.round((e.nativeEvent.offsetX * 900) / el.clientWidth),
                Math.round((e.nativeEvent.offsetY * 500) / el.clientHeight),
              ];
            const ctx = el.getContext("2d");
            if (a.length) {
              ctx.beginPath();
              ctx.moveTo(a.at(-1)[0], a.at(-1)[1]);
              ctx.lineTo(p[0], p[1]);
              ctx.stroke();
            }
            a.push(p);
            if (a.length === 140) {
              post("line", JSON.stringify(a));
              pts.current = [p];
            }
          }}
          onPointerUp={() => post("line", JSON.stringify(pts.current))}
        />
        <div className="row">
          <button onClick={() => post("chat", "Raised a hand")}>
            <Hand size={16} /> Raise hand
          </button>
          {teacher && (
            <>
              <button onClick={screen}>
                <MonitorUp size={16} />
                {sharing ? "Stop sharing" : "Share screen"}
              </button>
              <button aria-label="Clear" onClick={() => post("clear")}>
                <Trash2 size={18} />
              </button>
            </>
          )}
        </div>
        {error}
      </div>
      <div className="card">
        <h3>Class chat</h3>
        {messages
          .filter((x) => x.kind === "chat")
          .slice(-12)
          .map((m, i) => (
            <p key={i}>
              <b>{m.name}</b> {m.text}
            </p>
          ))}
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            post("chat", String(new FormData(e.currentTarget).get("text")));
            e.currentTarget.reset();
          }}
        >
          <input name="text" required placeholder="Message the class" />
          <button>Send</button>
        </form>
      </div>
    </div>
  );
}
