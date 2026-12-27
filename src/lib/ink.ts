export type Point = [number, number];
export const tools = [
  "Pen",
  "Line",
  "Rectangle",
  "Circle",
  "Triangle",
  "Equation",
  "Graph",
  "Surface",
  "Slide",
  "Eraser",
] as const;
export type Ink = {
  tool: (typeof tools)[number];
  points: Point[];
  color: string;
  width: number;
  value?: string;
  page: number;
  group: string;
  teacher?: boolean;
};
export function validInk(x: Ink) {
  return (
    x &&
    tools.includes(x.tool) &&
    Array.isArray(x.points) &&
    x.points.length >= 1 &&
    x.points.length <= 140 &&
    x.points.every(
      (p) =>
        Array.isArray(p) &&
        p.length === 2 &&
        p.every((n) => Number.isFinite(n) && Math.abs(n) < 4000),
    ) &&
    /^#[0-9a-f]{6}$/i.test(x.color) &&
    [2, 4, 8, 18].includes(x.width) &&
    Number.isInteger(x.page) &&
    x.page >= 0 &&
    x.page < 40 &&
    typeof x.group === "string" &&
    x.group.length <= 60 &&
    (!x.value || (typeof x.value === "string" && x.value.length <= 160))
  );
}
export function ink(m: { text?: string; teacher?: boolean }): Ink {
  const v = JSON.parse(m.text);
  return Array.isArray(v)
    ? {
        tool: "Pen",
        points: v,
        page: 0,
        width: 2,
        color: "#4939bc",
        group: "legacy",
      }
    : { ...v, teacher: m.teacher };
}
