export type Mode = "single" | "multi" | "numeric" | "review";
export type Item = {
  stem: string;
  options: string[];
  steps: string[];
  answer: string[] | number[] | { min: number; max: number } | null;
  figure?: { id: string; title: string; caption: string };
  keyMatched?: boolean;
  check?: string;
  decision?: string;
  derived?: boolean;
  nta?: "june" | "july";
  source?: number;
};
export type Entry = [
  id: string,
  chapter: number,
  paper: number,
  mode: Mode,
  position: number,
  topic: string,
];
export type Paper = {
  key: string;
  name: string;
  exam: "Main" | "Advanced";
  year: number;
  expected: number;
};
export type Index = { papers: Paper[]; chapters: string[]; entries: Entry[] };
export function keyText(a: Item["answer"]) {
  if (!a) return "Unscored";
  return Array.isArray(a)
    ? a.join(typeof a[0] === "number" ? " or " : ", ")
    : a.min + " to " + a.max;
}
export function grade(a: Item["answer"], value: string) {
  if (!a || !value.trim()) return null;
  if (Array.isArray(a) && typeof a[0] === "string")
    return value.split("").sort().join("") === a.slice().sort().join("");
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) return null;
  const num = Number(value);
  return Array.isArray(a)
    ? a.some((n) => n === num)
    : num >= a.min && num <= a.max;
}
