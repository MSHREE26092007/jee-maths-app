"use client";
import { useState, useEffect } from "react";
import { topics, Lesson } from "@/lib/tutor";
import Ring, { Toggle, useMotion } from "./Ring";
import Tutor from "./Tutor";
import MathRenderer from "../MathRenderer";

const round = (x: number) => Number(x.toFixed(3));
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Graph({ index, lesson }: { index: number; lesson: Lesson | null }) {
  const [three, view] = useState(false),
    [failed, fail] = useState(false);
  const [play, setPlay] = useMotion(),
    [tick, setTick] = useState(60),
    [zoom, scale] = useState(1);
  useEffect(() => {
    if (!play || (index === 0 && failed)) return;
    let n = tick,
      dir = 1;
    const id = setInterval(() => {
      if (document.hidden) return;
      if (n >= 100) dir = -1;
      if (n <= 0) dir = 1;
      n += dir;
      setTick(n);
    }, 85);
    return () => clearInterval(id);
  }, [play, failed, index]);
  const t = tick / 100,
    x = 4 * t - 2,
    r = 0.25 + t * 0.6;
  const { a, b, c } = lesson ?? { a: 1, b: 0, c: 0 };
  const f = (x: number) => a * x * x + b * x + c;
  const m = 2 * a * x + b,
    upper = 2 * t,
    angle = t * Math.PI;
  const u = 2 * Math.cos(angle);
  const h = 2 ** (-1 - 7 * t);
  const probability = range(6).map(
    (k) => [1, 5, 10, 10, 5, 1][k] * t ** k * (1 - t) ** (5 - k),
  );
  const formula = [
    "V=2\\pi^2(1.48)r^2\\approx " + round(2 * Math.PI ** 2 * 1.48 * r * r),
    "f'(x)=2ax+b,\\quad f'(" + round(x) + ")\\approx " + round(m),
    "\\int_0^{" +
      round(upper) +
      "} f(x)\\,dx\\approx " +
      round((a * upper ** 3) / 3 + (b * upper ** 2) / 2 + c * upper),
    "u\\cdot v=4\\cos\\theta\\approx " + round(2 * u),
    "A=\\begin{pmatrix}1&" + round(x) + "\\\\0&1\\end{pmatrix},\\quad\\det A=1",
    "\\frac{(1+h)^2-1}{h}=2+h\\approx " + round(2 + h),
    "(x-" + (x < 0 ? "(" + round(x) + ")" : round(x)) + ")^2+y^2=1",
    "P(X\\ge 3)\\approx " +
      round(probability.slice(3).reduce((s, p) => s + p, 0)),
  ][index];
  const [label, value, tip] = [
    [
      "Tube radius",
      round(r),
      "Keep the major radius fixed at 1.48. Doubling the tube radius quadruples the volume.",
    ],
    [
      "Point x",
      round(x),
      "The gold line touches the curve at the selected point. Its slope is the derivative.",
    ],
    [
      "Upper bound",
      round(upper),
      "The integral measures signed area. Regions below the horizontal axis subtract from the total.",
    ],
    [
      "Angle",
      round(t * 180) + "°",
      "Both vectors have length 2. Their dot product changes sign as the angle crosses 90°.",
    ],
    [
      "Shear",
      round(x),
      "Watch the top edge slide. A horizontal shear preserves the area of the unit square.",
    ],
    [
      "Step h",
      round(h),
      "Move the second point towards (1, 1). The secant slope approaches the tangent slope of 2.",
    ],
    [
      "Centre x",
      round(x),
      "Translate a unit circle along the horizontal axis. Its radius stays fixed.",
    ],
    [
      "Heads probability",
      round(t),
      "Five independent tosses. The gold bars show three or more heads.",
    ],
  ][index];
  const poly = index === 1 || index === 2;
  const Y =
    index === 5
      ? 5
      : poly
        ? Math.max(5, ...range(61).map((i) => Math.abs(f(i / 10 - 3)) * 1.12))
        : 2;
  const X = (n: number) => 250 + 70 * n,
    P = (n: number) => 160 - (140 * n) / Y;
  const curve = (fn: (n: number) => number, end = 3, start = -3) =>
    range(121)
      .map((i) => {
        const n = start + ((end - start) * i) / 120;
        return X(n) + "," + P(fn(n));
      })
      .join(" ");
  const gold = "#ffd184",
    blue = "#64dcff";
  const line = (x: number, y: number, z: number, w: number, color = gold) => (
    <line
      x1={X(x)}
      y1={P(y)}
      x2={X(z)}
      y2={P(w)}
      stroke={color}
      strokeWidth="3"
    />
  );
  const dot = (x: number, y: number) => (
    <circle cx={X(x)} cy={P(y)} r="5" fill={gold} />
  );
  return (
    <>
      {poly && (
        <MathRenderer
          content={
            "$f(x)=" +
            a +
            "x^2" +
            (b >= 0 ? "+" : "") +
            b +
            "x" +
            (c >= 0 ? "+" : "") +
            c +
            "$"
          }
        />
      )}
      {index === 5 && <MathRenderer content="$f(x)=x^2$" />}
      {index !== 0 && (
        <div className="between">
          <button
            className="glass"
            disabled={failed}
            onClick={() => view(!three)}
          >
            {failed
              ? "3D unavailable · 2D view"
              : three
                ? "Show 2D graph"
                : "Explore in 3D"}
          </button>
        </div>
      )}
      {index === 0 || three ? (
        <Ring
          radius={r}
          playing={play}
          toggle={() => setPlay(!play)}
          plot={
            index
              ? { index, x, angle, upper, h, probability, f, m, Y }
              : undefined
          }
          fallback={
            index
              ? () => {
                  fail(true);
                  view(false);
                }
              : () => fail(true)
          }
        />
      ) : (
        <div className="graph">
          <svg
            viewBox="0 0 500 320"
            aria-label={topics[index] + " diagram"}
            role="img"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                setPlay(false);
                setTick(
                  Math.min(
                    100,
                    Math.max(
                      0,
                      Math.round(
                        ((e.clientX -
                          e.currentTarget.getBoundingClientRect().left) *
                          100) /
                          e.currentTarget.clientWidth,
                      ),
                    ),
                  ),
                );
              }
            }}
          >
            <g
              transform={
                "translate(250 160) scale(" + zoom + ") translate(-250 -160)"
              }
            >
              {index === 7 ? (
                probability.map((p, k) => (
                  <g key={k} fill="white" textAnchor="middle">
                    <rect
                      x={42 + k * 72}
                      y={282 - 245 * p}
                      width="56"
                      height={245 * p}
                      rx="4"
                      fill={k >= 3 ? gold : blue}
                    />
                    <text x={70 + k * 72} y="304">
                      {k}
                    </text>
                    <text x={70 + k * 72} y={274 - 245 * p}>
                      {round(100 * p)}%
                    </text>
                  </g>
                ))
              ) : (
                <>
                  {range(7).map((i) => (
                    <g key={i} stroke={i === 3 ? "#728ebd" : "#263759"}>
                      <path
                        d={
                          "M" +
                          X(i - 3) +
                          " 10v300 M10 " +
                          (160 + (i - 3) * 42) +
                          "h480"
                        }
                      />
                      <text
                        stroke="none"
                        fill="#99adcd"
                        x={X(i - 3) + 4}
                        y="178"
                      >
                        {i - 3}
                      </text>
                    </g>
                  ))}
                  <text fill="#99adcd" x="258" y="24">
                    {round(Y)}
                  </text>
                  {(poly || index === 5) && (
                    <polyline
                      points={curve(index === 5 ? (n) => n * n : f)}
                      fill="none"
                      stroke={blue}
                      strokeWidth="3"
                    />
                  )}
                  {index === 1 && (
                    <>
                      {line(-3, f(x) + m * (-3 - x), 3, f(x) + m * (3 - x))}
                      {dot(x, f(x))}
                    </>
                  )}
                  {index === 2 && (
                    <polygon
                      points={
                        "250,160 " +
                        curve(f, upper, 0) +
                        " " +
                        X(upper) +
                        ",160"
                      }
                      fill={gold}
                      opacity=".55"
                    />
                  )}
                  {index === 3 && (
                    <g transform="translate(250 160)">
                      <path
                        d="M0 0H140l-10 -5v10l10 -5"
                        stroke={blue}
                        strokeWidth="3"
                        fill={blue}
                      />
                      <path
                        transform={"rotate(" + -t * 180 + ")"}
                        d="M0 0H140l-10 -5v10l10 -5"
                        stroke={gold}
                        strokeWidth="3"
                        fill={gold}
                      />
                    </g>
                  )}
                  {index === 4 && (
                    <g transform="translate(250 160)">
                      <rect
                        y="-70"
                        width="70"
                        height="70"
                        fill="none"
                        stroke={blue}
                        strokeDasharray="5"
                      />
                      <rect
                        y="-70"
                        width="70"
                        height="70"
                        fill="#784dff66"
                        stroke={gold}
                        transform={"matrix(1 0 " + -x + " 1 0 0)"}
                      />
                    </g>
                  )}
                  {index === 5 && (
                    <>
                      {line(-1, 1 - 2 * (2 + h), 3, 1 + 2 * (2 + h))}
                      {dot(1, 1)}
                      {dot(1 + h, (1 + h) ** 2)}
                    </>
                  )}
                  {index === 6 && (
                    <>
                      <circle
                        cx={X(x)}
                        cy="160"
                        r="70"
                        stroke={blue}
                        fill="#438aff22"
                        strokeWidth="3"
                      />
                      {line(x, 0, x + 1, 0)}
                      {dot(x, 0)}
                    </>
                  )}
                </>
              )}
            </g>
          </svg>
          <div className="row">
            <Toggle play={play} toggle={() => setPlay(!play)} />
            <button
              className="glass"
              aria-label="Zoom out"
              onClick={() => scale(Math.max(0.5, zoom - 0.25))}
            >
              −
            </button>
            <button
              className="glass"
              aria-label="Reset zoom"
              onClick={() => scale(1)}
            >
              {zoom}×
            </button>
            <button
              className="glass"
              aria-label="Zoom in"
              onClick={() => scale(Math.min(3, zoom + 0.25))}
            >
              +
            </button>
          </div>
        </div>
      )}
      <label className="between">
        {label}
        <b>{value}</b>
        <input
          type="range"
          min="0"
          max="100"
          value={tick}
          onChange={(e) => {
            setPlay(false);
            setTick(+e.target.value);
          }}
        />
      </label>
      <div className="result">
        <MathRenderer content={"$" + formula + "$"} />
      </div>
      <p>{tip}</p>
    </>
  );
}
export default function Board({
  initial,
  signed,
  configured,
  doubt,
}: {
  initial: number;
  signed: boolean;
  configured: boolean;
  doubt: boolean;
}) {
  const [index, select] = useState(initial),
    [lesson, set] = useState<Lesson | null>(null),
    [version, bump] = useState(0);
  return (
    <main className={"container-x studio " + (doubt ? "doubt" : "")}>
      <div className="panel blackboard">
        <div className="between">
          <h1>Interactive board</h1>
          <select
            aria-label="Topic"
            value={index}
            onChange={(e) => select(+e.target.value)}
          >
            {topics.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <small>
          {lesson && lesson.topic === topics[index] && [1, 2].includes(index)
            ? "From your question"
            : "Interactive example"}
        </small>
        <Graph
          key={index + "-" + version}
          index={index}
          lesson={lesson?.topic === topics[index] ? lesson : null}
        />
      </div>
      <Tutor
        signed={signed}
        configured={configured}
        doubt={doubt}
        onLesson={(l) => {
          set(l);
          bump((v) => v + 1);
          if (l && topics.includes(l.topic)) select(topics.indexOf(l.topic));
        }}
      />
    </main>
  );
}
