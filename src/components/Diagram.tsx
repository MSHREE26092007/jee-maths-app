import { useMemo } from "react";
export default function Diagram() {
  const mesh = useMemo(() => {
    const { cos, sin, PI } = Math;
    function point(i: number, j: number) {
      const t = (i * PI) / 72,
        p = (j * PI) / 24,
        r = 149 + 64 * cos(p);
      const x = r * cos(t),
        y = r * sin(t),
        z = 64 * sin(p) + 42 * sin(2 * t - 0.7);
      const v = y * 0.61 - z * 0.79;
      return [
        277 + 0.866 * x + 0.5 * v,
        230 - 0.5 * x + 0.866 * v,
        0.79 * y + 0.61 * z,
      ].map((x) => Math.round(x * 10) / 10);
    }
    const items = [];
    for (let i = 0; i < 144; i++)
      for (let j = 0; j < 48; j++) {
        const ps = [
          point(i, j),
          point(i + 1, j),
          point(i + 1, j + 1),
          point(i, j + 1),
        ];
        items.push({
          depth: ps.reduce((a, p) => a + p[2], 0),
          points: ps.map((p) => p.slice(0, 2).join(",")).join(" "),
          light: 86 + 10 * sin((j * PI) / 24 - 0.45) + 3 * cos((i * PI) / 72),
        });
      }
    return items
      .sort((a, b) => a.depth - b.depth)
      .map(
        (p) =>
          '<polygon points="' +
          p.points +
          '" fill="hsl(252 94% ' +
          p.light +
          '%)"/>',
      )
      .join("");
  }, []);
  return (
    <svg
      className="diagram"
      viewBox="0 0 560 460"
      aria-label="A curved torus plotted as a three-dimensional mesh"
      role="img"
    >
      <defs>
        <pattern id="dots" width="19" height="19" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#a89bd7" opacity=".5" />
        </pattern>
      </defs>
      <rect width="560" height="460" fill="url(#dots)" />
      <g fill="none" stroke="#8b81b7" strokeDasharray="5 6">
        <circle cx="277" cy="230" r="206" />
        <path d="M18 365L535 95M277 0V446M33 121L524 340" />
      </g>
      <g
        stroke="#5942bc"
        strokeWidth=".72"
        strokeLinejoin="round"
        dangerouslySetInnerHTML={{ __html: mesh }}
      />
      <g fill="#ff8554">
        <circle cx="99" cy="126" r="6" />
        <circle cx="459" cy="326" r="6" />
        <circle cx="277" cy="24" r="5" />
      </g>
      <g fontSize="24" fontStyle="italic" fontFamily="serif" fill="#4d3e8d">
        <text x="36" y="94">
          f (x, y)
        </text>
        <text x="398" y="388">
          ∫ sin θ dθ
        </text>
        <text x="500" y="80">
          x
        </text>
        <text x="293" y="22">
          z
        </text>
      </g>
    </svg>
  );
}
