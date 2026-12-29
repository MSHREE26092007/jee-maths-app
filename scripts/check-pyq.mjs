// Check self-contained arithmetic in KaTeX without evaluating JavaScript from
// the archive. Unsupported terms (variables, units, function notation, etc.)
// stay unverified. A matching equality cannot establish a whole derivation.
import fs from "node:fs";
import katex from "katex";

const dir = new URL("../public/past-papers/", import.meta.url);
const read = (name) =>
  JSON.parse(fs.readFileSync(new URL(name + ".json", dir)));
const { chapters, entries } = read("index");
const data = chapters.map((_, i) => read(i));
function scalar(tokens) {
  if (!Array.isArray(tokens)) return NaN;
  let i = 0;
  const at = () => tokens[i]?.text;
  function atom() {
    let token = tokens[i++];
    if (!token) return NaN;
    if (token.type === "ordgroup") return scalar(token.body);
    if (token.type === "genfrac" && token.hasBarLine && !token.leftDelim)
      return scalar(token.numer.body) / scalar(token.denom.body);
    if (token.type === "sqrt" && !token.index)
      return Math.sqrt(scalar(token.body.body));
    if (
      token.type === "supsub" &&
      !token.sub &&
      token.sup &&
      token.base?.type === "ordgroup"
    )
      return scalar(token.base.body) ** scalar(token.sup.body);
    if (token.text === "(") {
      const n = sum();
      return tokens[i++]?.text === ")" ? n : NaN;
    }
    if (!/^\d$/.test(token.text)) return NaN;
    let number = token.text;
    while (/^[0-9.]$/.test(at())) number += tokens[i++].text;
    const power = tokens[i];
    if (
      power?.type === "supsub" &&
      !power.sub &&
      power.sup?.body &&
      /^\d$/.test(power.base?.text)
    ) {
      i++;
      return Number(number + power.base.text) ** scalar(power.sup.body);
    }
    return Number(number);
  }
  function product() {
    const sign = at() === "-" ? -1 : 1;
    if (at() === "-" || at() === "+") i++;
    let n = sign * atom();
    while (["\\times", "\\cdot", "\\div", "/"].includes(at())) {
      let op = tokens[i++].text;
      const rhs = atom();
      n = op === "/" || op === "\\div" ? n / rhs : n * rhs;
    }
    return n;
  }
  function sum() {
    let n = product();
    while (at() === "+" || at() === "-") {
      const op = tokens[i++].text;
      const y = product();
      n = op === "+" ? n + y : n - y;
    }
    return n;
  }
  const result = sum();
  return i === tokens.length ? result : NaN;
}
let steps = 0,
  checked = 0,
  issues = 0;
const items = new Set();
for (const [id, c, , , k] of entries) {
  const item = data[c][k];
  for (const [s, text] of item.steps.entries()) {
    steps++;
    if (!text.trim() || text.replace(/\$[^$]+\$/g, "").includes("$"))
      throw Error("Empty or broken step " + id);
    for (const [, tex] of text.matchAll(/\$([^$]+)\$/g)) {
      const nodes = katex.__parse(tex, {
        strict: "ignore",
        throwOnError: true,
        maxSize: 20,
      });
      if (!tex.includes("=")) continue;
      const parts = [[]];
      for (const node of nodes) {
        if (node.text === "=") parts.push([]);
        else if (node.type !== "spacing") parts.at(-1).push(node);
      }
      const values = parts.map(scalar);
      for (let j = 1; j < values.length; j++) {
        const a = values[j - 1],
          b = values[j];
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        if (Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(a), Math.abs(b))) {
          console.warn(id, s + 1, a, b, tex.slice(-180));
          issues++;
        } else {
          checked++;
          items.add(id);
        }
      }
    }
  }
}
console.log({
  questions: entries.length,
  steps,
  arithmeticAgreements: checked,
  questionsWithChecks: items.size,
  issues,
});
if (issues) process.exitCode = 1;
