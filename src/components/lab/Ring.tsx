"use client";
import dynamic from "next/dynamic";
import { Component, ReactNode, useState, useEffect, useRef } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import MathRenderer from "../MathRenderer";
const Scene = dynamic(() => import("./Scene"), { ssr: false });
class Safety extends Component<{ children: ReactNode; lost: () => void }> {
  static getDerivedStateFromError() {
    return { failed: true };
  }
  state = { failed: false };
  componentDidCatch() {
    this.props.lost();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export function useMotion() {
  const [play, set] = useState(false);
  useEffect(() => {
    const m = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => set(!m.matches);
    update();
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  return [play, set] as const;
}
export function Toggle({
  play,
  toggle,
}: {
  play: boolean;
  toggle: () => void;
}) {
  return (
    <button
      className="glass"
      aria-label={play ? "Pause animation" : "Play animation"}
      onClick={toggle}
    >
      {play ? <Pause size={16} /> : <Play size={16} />}
    </button>
  );
}
import type { PlotData } from "./Plot";
export default function Ring({
  radius = 0.58,
  plot,
  playing,
  toggle,
  fallback,
}: {
  radius?: number;
  plot?: PlotData;
  playing?: boolean;
  toggle?: () => void;
  fallback?: () => void;
}) {
  const [auto, set] = useMotion(),
    play = playing ?? auto,
    [gl, enable] = useState(false),
    [ready, show] = useState(false),
    [visible, see] = useState(false),
    [version, reset] = useState(0);
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ctx = document.createElement("canvas").getContext("webgl2");
    enable(!!ctx);
    if (!ctx) fallback?.();
    ctx?.getExtension("WEBGL_lose_context")?.loseContext();
    const io = new IntersectionObserver(([entry]) => see(entry.isIntersecting));
    io.observe(el.current);
    return () => io.disconnect();
  }, []);
  const lost = () => {
    fallback?.();
    enable(false);
    show(false);
  };
  return (
    <div className="space" ref={el}>
      {!plot && (
        <svg viewBox="0 0 600 500" className="orbit" aria-hidden>
          <defs>
            <linearGradient id="aura">
              <stop stopColor="#52edff" />
              <stop offset="1" stopColor="#ad70ff" />
            </linearGradient>
          </defs>
          {Array.from({ length: 125 }, (_, i) => (
            <circle
              key={i}
              cx={(i * i * 19) % 599}
              cy={(i * 79) % 499}
              r={i % 7 === 0 ? 1.6 : 0.8}
              fill="#94beff"
              opacity=".65"
            />
          ))}
          {[-27, -20, 27].map((a) => (
            <g key={a} transform={"rotate(" + a + " 300 250)"}>
              <ellipse
                cx="300"
                cy="250"
                rx="278"
                ry="104"
                stroke="url(#aura)"
                strokeOpacity=".4"
                fill="none"
              />
              <circle cx="578" cy="250" r="4" fill="#8eebff" />
            </g>
          ))}
          {(!ready || !gl) && (
            <g transform="rotate(-29 300 250)" stroke="url(#aura)" fill="none">
              {Array.from({ length: 80 }, (_, i) => {
                const a = (i * Math.PI) / 40;
                return (
                  <ellipse
                    key={i}
                    cx={300 + 134 * Math.cos(a)}
                    cy={250 + 89 * Math.sin(a)}
                    rx={radius * 90}
                    ry={radius * 90 * Math.sqrt(1 - 0.56 * Math.sin(a) ** 2)}
                  />
                );
              })}
            </g>
          )}
        </svg>
      )}
      {gl && (
        <Safety lost={lost}>
          <Scene
            key={version}
            radius={radius}
            plot={plot}
            play={play && visible}
            lost={lost}
            ready={() => show(true)}
          />
        </Safety>
      )}
      {!plot && (
        <>
          <span className="float">
            <MathRenderer content="$V=2\pi^2 Rr^2$" />
          </span>
          <span className="float second">
            <MathRenderer content="$S=4\pi^2 Rr$" />
          </span>
        </>
      )}
      <div className="hud">
        {gl ? (
          <>
            <Toggle play={play} toggle={toggle ?? (() => set(!play))} /> Drag to
            rotate · Scroll to zoom{" "}
            <button
              className="glass"
              aria-label="Reset view"
              onClick={() => reset(version + 1)}
            >
              <RotateCcw size={15} />
            </button>
          </>
        ) : plot ? (
          "Loading model…"
        ) : (
          "Torus · Surface area and volume"
        )}
      </div>
    </div>
  );
}
