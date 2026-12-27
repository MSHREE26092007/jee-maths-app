"use client";
import { useRef, useState, useEffect, type RefObject } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Undo2,
  Redo2,
  Trash2,
  Download,
  FileUp,
} from "lucide-react";
import { type Ink, Point, tools, ink } from "@/lib/ink";
import {
  type Message,
  Session,
  file,
  upload,
  imageBlob,
  photo,
} from "./client";
import katex from "katex";
import MathRenderer from "../MathRenderer";

type Canvas = HTMLCanvasElement;
type Asset = Canvas | HTMLImageElement;
const colors = ["#26234c", "#5943ce", "#00816d", "#cb3752", "#d77316"];
const blank = () => {
  const c = document.createElement("canvas");
  c.width = 900;
  c.height = 500;
  return c;
};
function trace(c: Canvas, x: Ink, asset?: Asset) {
  const ctx = c.getContext("2d"),
    [[a, b]] = x.points,
    [u, v] = x.points.at(-1);
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = x.tool === "Eraser" ? "#ffffff" : x.color;
  ctx.lineWidth = x.width;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  switch (x.tool) {
    case "Line":
      ctx.moveTo(a, b);
      ctx.lineTo(u, v);
      break;
    case "Triangle":
      ctx.moveTo((a + u) / 2, b);
      ctx.lineTo(a, v);
      ctx.lineTo(u, v);
      ctx.closePath();
      break;
    case "Rectangle":
      ctx.rect(a, b, u - a, v - b);
      break;
    case "Circle":
      ctx.arc(a, b, Math.hypot(u - a, v - b), 0, 2 * Math.PI);
      break;
    case "Slide":
    case "Equation": {
      if (asset) {
        const zoom =
          x.tool === "Slide"
            ? Math.min(900 / asset.width, 500 / asset.height)
            : Math.min(0.5, 880 / asset.width);
        const w = asset.width * zoom,
          h = asset.height * zoom;
        ctx.drawImage(
          asset,
          x.tool === "Slide" ? 450 - w / 2 : Math.min(a, 900 - w),
          x.tool === "Slide" ? 250 - h / 2 : Math.min(b, 500 - h),
          w,
          h,
        );
      } else {
        ctx.font = "20px Inter";
        ctx.fillText(x.tool === "Slide" ? "Loading page…" : x.value, a, b);
      }
      break;
    }
    case "Surface":
    case "Graph": {
      const [k, m, n, t] = JSON.parse(x.value),
        cos = Math.cos(t),
        sin = Math.sin(t);
      const surface = x.tool === "Surface";
      ctx.translate(a, b);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "#d3d2e2";
      for (let i = -5; i <= 5; i++) {
        ctx.moveTo(i * 34, -170);
        ctx.lineTo(i * 34, 170);
        ctx.moveTo(-170, i * 34);
        ctx.lineTo(170, i * 34);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = "#5f5b7b";
      ctx.moveTo(-180, 0);
      ctx.lineTo(180, 0);
      ctx.moveTo(0, -180);
      ctx.lineTo(0, 180);
      ctx.stroke();
      ctx.strokeStyle = x.color;
      ctx.save();
      ctx.beginPath();
      ctx.rect(-180, -180, 360, 360);
      ctx.clip();
      ctx.lineWidth = surface ? 1.4 : 3;
      ctx.beginPath();
      if (surface) {
        for (let i = -10; i <= 10; i++)
          for (let dir = 0; dir < 2; dir++)
            for (let j = -20; j <= 20; j++) {
              const X = dir ? i / 5 : j / 10,
                Y = dir ? j / 10 : i / 5,
                Z = k * X * X + m * Y * Y + n;
              const px = 55 * (X * cos - Y * sin),
                py = 24 * (X * sin + Y * cos) - 12 * Z;
              if (j === -20) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
      } else
        for (let i = -170; i <= 170; i++) {
          const X = i / 34;
          ctx.lineTo(i, -34 * (k * X * X + m * X + n));
        }
      ctx.stroke();
      ctx.restore();
      ctx.font = "16px Inter";
      const units = ["x²", surface ? "y²" : "x", ""];
      const formula = [k, m, n].reduce(
        (label: string, value: number, index: number) => {
          if (!value) return label;
          const sign = label
            ? value < 0
              ? " − "
              : " + "
            : value < 0
              ? "−"
              : "";
          const factor =
            units[index] && Math.abs(value) === 1
              ? ""
              : String(Math.abs(value));
          return label + sign + factor + units[index];
        },
        "",
      );
      ctx.fillText((surface ? "z = " : "y = ") + (formula || "0"), -165, 203);
      ctx.beginPath(); // Do not stroke the curve again outside the clip.
      break;
    }
    default:
      if (x.points.length === 1) {
        ctx.arc(a, b, x.width / 2, 0, 2 * Math.PI);
        ctx.fill();
      } else {
        ctx.moveTo(a, b);
        for (const p of x.points.slice(1)) ctx.lineTo(...p);
      }
  }
  ctx.stroke();
  ctx.restore();
}
async function raster(room: string, x: Ink): Promise<Asset> {
  if (x.tool === "Slide") {
    const img = new Image();
    img.src = file(room, x.value);
    await img.decode();
    return img;
  }
  const { default: html2canvas } = await import("html2canvas");
  const tag = document.createElement("div");
  Object.assign(tag.style, {
    position: "absolute",
    left: "-10000px",
    top: "0",
    fontSize: "24px",
    padding: "6px 10px 24px 6px",
    color: x.color,
    width: "max-content",
  });
  katex.render(x.value, tag, {
    throwOnError: false,
    trust: false,
    maxExpand: 200,
    maxSize: 4,
  });
  document.body.append(tag);
  try {
    await document.fonts.ready;
    return await html2canvas(tag, {
      // The font metric probe must be inline. Tailwind makes images block-level.
      onclone(doc) {
        const style = doc.createElement("style");
        style.textContent = "img {display:inline !important}";
        doc.head.append(style);
      },
      scale: 2,
      logging: false,
      backgroundColor: null,
      width: Math.min(1700, tag.offsetWidth),
      height: Math.min(400, tag.offsetHeight),
    });
  } finally {
    tag.remove();
  }
}
type Cache = Map<string, Promise<Asset>>;
async function paint(
  room: string,
  lines: Message[],
  page: number,
  cache: Cache,
  teacherOnly = false,
) {
  const canvas = blank();
  for (const m of lines) {
    const x = ink(m);
    if (x.page !== page || (teacherOnly && !m.teacher)) continue;
    let asset: Asset;
    if (x.tool === "Slide" || x.tool === "Equation") {
      const key = x.tool + x.color + x.value;
      if (!cache.has(key)) cache.set(key, raster(room, x));
      asset = await cache.get(key);
    }
    trace(canvas, x, asset);
  }
  return canvas;
}
export function Notes({
  room,
  lines,
  pages = 1,
}: {
  room: string;
  lines: Message[];
  pages?: number;
}) {
  const [label, set] = useState("Download notes");
  return (
    <button
      className="btn-ghost"
      disabled={label === "Preparing…"}
      onClick={async () => {
        set("Preparing…");
        try {
          const { jsPDF } = await import("jspdf"),
            pdf = new jsPDF("landscape", "pt", [900, 500]),
            cache: Cache = new Map();
          for (let i = 0; i < pages; i++) {
            if (i) pdf.addPage();
            const c = await paint(room, lines, i, cache);
            pdf.addImage(c.toDataURL("image/png"), "PNG", 0, 0, 900, 500);
          }
          pdf.save("ApexJEE-notes.pdf");
          set("Download notes");
        } catch {
          set("Retry PDF");
        }
      }}
    >
      <Download size={16} />
      {label}
    </button>
  );
}

async function renderPage(f: File, num: number) {
  if (f.type !== "application/pdf") return photo(f);
  if (f.size > 40000000) throw Error("PDF must be under 40 MB");
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const task = pdf.getDocument({
    data: await f.arrayBuffer(),
    isEvalSupported: false,
  } as any);
  try {
    const doc = await task.promise;
    if (num < 1 || num > doc.numPages)
      throw Error("Choose a page from 1 to " + doc.numPages);
    const page = await doc.getPage(num),
      base = page.getViewport({ scale: 1 }),
      viewport = page.getViewport({
        scale: 1550 / Math.max(base.width, base.height),
      });
    const canvas = blank();
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    return await imageBlob(canvas, canvas.width, canvas.height);
  } finally {
    await task.destroy();
  }
}
export function Paper({
  s,
  lines,
  post,
  clean,
}: {
  s: Session;
  lines: Message[];
  post: (kind: string, text?: string) => Promise<boolean>;
  clean: RefObject<Canvas>;
}) {
  const canvas = useRef<Canvas>(null),
    cache = useRef<Cache>(new Map()),
    base = useRef<Canvas>(null);
  const [tool, choose] = useState<Ink["tool"]>("Pen"),
    [color, tint] = useState(colors[1]),
    [width, weight] = useState(4),
    [eq, equation] = useState("x^2 + y^2 = r^2"),
    [params, adjust] = useState([1, 1, 0, 0.8]),
    [num, pick] = useState(1),
    [busy, wait] = useState(false);
  const [doc, setDoc] = useState<File>();
  const page = s.state.page,
    can = s.state.canDraw;
  const pen = useRef<Ink>(null),
    queue = useRef(Promise.resolve());
  function push(x: Ink) {
    const next = JSON.stringify(x);
    queue.current = queue.current.then(async () => {
      await post("line", next);
    });
  }
  function flush(end = true) {
    const x = pen.current;
    if (!x) return;
    if (end || x.points.length > 1) push(x);
    pen.current = end ? null : { ...x, points: [x.points.at(-1)] };
  }
  useEffect(() => {
    pen.current = null;
  }, [page, can]);
  useEffect(() => {
    const t = setInterval(() => {
      if (["Pen", "Eraser"].includes(pen.current?.tool)) flush(false);
    }, 110);
    return () => clearInterval(t);
  }, [post]);
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      paint(s.room, lines, page, cache.current),
      s.teacher ? paint(s.room, lines, page, cache.current, true) : null,
    ])
      .then(([paper, record]) => {
        if (cancelled) return;
        base.current = paper;
        clean.current = record;
        const ctx = canvas.current.getContext("2d");
        ctx.clearRect(0, 0, 900, 500);
        ctx.drawImage(paper, 0, 0);
        if (pen.current) trace(canvas.current, pen.current);
      })
      .catch(() =>
        s.warn("A board image could not load. Refresh to try again."),
      );
    return () => {
      cancelled = true;
    };
  }, [lines, page, s.room, s.teacher]);
  const point = (e: React.PointerEvent<Canvas>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.round(((e.clientX - r.left) * 900) / r.width),
      Math.round(((e.clientY - r.top) * 500) / r.height),
    ];
  };
  function stroke(p: Point): Ink {
    return {
      points: [p],
      tool,
      color,
      width: tool === "Eraser" ? 18 : width,
      page,
      group: crypto.randomUUID(),
      value: tool === "Equation" ? eq : JSON.stringify(params),
    };
  }
  const graph = tool === "Graph" || tool === "Surface";
  return (
    <section className="paper">
      <div className="between">
        <div className="row">
          <strong>Whiteboard</strong>
          <small>
            {page + 1} / {s.state.pages}
          </small>
          {s.room !== "board" && s.teacher && (
            <>
              <button
                aria-label="Previous page"
                disabled={!page}
                onClick={() => s.act("page", { page: page - 1 })}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Next page"
                disabled={page + 1 >= s.state.pages}
                onClick={() => s.act("page", { page: page + 1 })}
              >
                <ChevronRight />
              </button>
              <button
                aria-label="New page"
                onClick={() => s.act("page", { page: s.state.pages })}
              >
                <Plus />
              </button>
            </>
          )}
        </div>
        <Notes room={s.room} lines={lines} pages={s.state.pages} />
      </div>
      {can && (
        <div className="row tools">
          <select
            aria-label="Drawing tool"
            value={tool}
            onChange={(e) => choose(e.target.value as Ink["tool"])}
          >
            {tools
              .filter((t) => t !== "Slide" || (s.teacher && s.room !== "board"))
              .map((t) => (
                <option key={t}>{t}</option>
              ))}
          </select>
          {colors.map((c) => (
            <button
              key={c}
              style={{ background: c }}
              aria-pressed={color === c}
              aria-label={"Ink " + c}
              className="swatch"
              onClick={() => tint(c)}
            />
          ))}
          <select
            aria-label="Pen width"
            value={width}
            onChange={(e) => weight(+e.target.value)}
          >
            {[2, 4, 8].map((w) => (
              <option key={w} value={w}>
                {w} px
              </option>
            ))}
          </select>
          {s.teacher &&
            ["Undo", "Redo", "Clear"].map((a, i) => (
              <button
                key={a}
                aria-label={a}
                title={a}
                onClick={async () => {
                  await queue.current;
                  await post(a.toLowerCase());
                }}
              >
                {[<Undo2 />, <Redo2 />, <Trash2 />][i]}
              </button>
            ))}
        </div>
      )}
      {can && tool === "Equation" && (
        <div className="stack">
          <input
            value={eq}
            maxLength={160}
            aria-label="LaTeX equation"
            onChange={(e) => equation(e.target.value)}
          />
          <MathRenderer content={"$" + eq + "$"} />
          <small>Tap the board to place the equation.</small>
        </div>
      )}
      {can && graph && (
        <>
          <div className="row">
            {(tool === "Graph"
              ? ["a", "b", "c"]
              : ["a", "b", "c", "Rotation"]
            ).map((name, i) => (
              <label key={name}>
                {name} {params[i]}
                <input
                  style={{ width: 95 }}
                  type="range"
                  min="-3"
                  max="3"
                  step=".1"
                  value={params[i]}
                  onChange={(e) =>
                    adjust(
                      params.map((v, j) => (i === j ? +e.target.value : v)),
                    )
                  }
                />
              </label>
            ))}
          </div>
          <small>
            {tool === "Graph" ? "y = ax² + bx + c" : "z = ax² + by² + c"} · Tap
            to place
          </small>
          <canvas
            aria-label="Graph preview"
            width={900}
            height={500}
            style={{ maxHeight: 180, objectFit: "contain" }}
            ref={(c) => {
              if (c) {
                c.getContext("2d").clearRect(0, 0, 900, 500);
                trace(c, stroke([450, 245]));
              }
            }}
          />
        </>
      )}
      {can && tool === "Slide" && (
        <div className="stack">
          <input
            type="file"
            accept="application/pdf,image/*"
            onChange={(e) => setDoc(e.target.files[0])}
          />
          <label>
            PDF page{" "}
            <input
              type="number"
              min={1}
              value={num}
              onChange={(e) => pick(+e.target.value)}
            />
          </label>
          <button
            disabled={!doc || busy}
            onClick={async () => {
              wait(true);
              try {
                const data = await renderPage(doc, num),
                  value = await upload(s, data, "&kind=slide");
                push({ ...stroke([0, 0]), value });
                choose("Pen");
              } catch (e) {
                s.warn(e.message || "Cannot import page");
              } finally {
                wait(false);
              }
            }}
          >
            <FileUp /> {busy ? "Importing…" : "Place on board"}
          </button>
        </div>
      )}
      <canvas
        ref={canvas}
        width={900}
        height={500}
        aria-label="Shared whiteboard"
        style={{
          touchAction: can ? "none" : "pan-y",
          cursor: can ? "crosshair" : "default",
        }}
        onPointerDown={(e) => {
          if (!can || !e.isPrimary || tool === "Slide") return;
          const x = stroke(point(e));
          if (graph || tool === "Equation") {
            push(x);
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          pen.current = x;
          trace(canvas.current, x);
        }}
        onPointerMove={(e) => {
          const x = pen.current;
          if (!x || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const p = point(e);
          if (x.tool === "Pen" || x.tool === "Eraser") {
            trace(canvas.current, { ...x, points: [x.points.at(-1), p] });
            x.points.push(p);
            if (x.points.length >= 30) flush(false);
          } else {
            x.points[1] = p;
            const ctx = canvas.current.getContext("2d");
            ctx.clearRect(0, 0, 900, 500);
            if (base.current) ctx.drawImage(base.current, 0, 0);
            trace(canvas.current, x);
          }
        }}
        onPointerUp={() => flush()}
        onLostPointerCapture={() => flush()}
        onPointerCancel={() => flush()}
      />
    </section>
  );
}
