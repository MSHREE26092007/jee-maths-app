import { expect, test } from "bun:test";
import fs from "node:fs";
import katex from "katex";
import { grade, keyText } from "../src/lib/pyq";
import { roundView, week } from "../src/lib/learn/rounds";
const dir = "public/past-papers/";
const data = (name) =>
  JSON.parse(fs.readFileSync(dir + name + ".json", "utf8"));
test("Main and Advanced archive has unique references, chapters, solutions and usable answers", () => {
  const { entries, chapters, papers } = data("index");
  const buckets = chapters.map((_, i) => data(i));
  expect(entries.length).toBeGreaterThanOrEqual(5839);
  expect(new Set(entries.map(([i]) => i)).size).toBe(entries.length);
  expect(new Set(entries.map(([, c, , , k]) => c + "/" + k)).size).toBe(
    entries.length,
  );
  expect(new Set(entries.map((e) => e[2])).size).toBe(papers.length);
  expect(buckets.every((b) => b.length > 0)).toBe(true);
  for (let year = 2013; year <= 2026; year++)
    for (let exam of ["Main", "Advanced"])
      expect(papers.some((p) => p.exam === exam && p.year === year)).toBe(true);
  for (const [id, c, p, type, k] of entries) {
    const x = buckets[c][k];
    if (
      !x.stem.trim() ||
      x.steps.length < 2 ||
      x.steps.some((s) => !s.trim()) ||
      x.options.some((o) => !o.trim()) ||
      !papers[p]
    )
      throw new Error("Incomplete entry " + id);
    if (type === "review") {
      expect(x.answer).toBeNull();
      continue;
    }
    const a = x.answer;
    const good = type === "numeric" ? String(a.min ?? a[0]) : a.join("");
    if (
      grade(a, good) !== true ||
      (type !== "numeric" && a.some((v) => !x.options["ABCDEFGH".indexOf(v)]))
    )
      throw new Error("Unusable answer " + id);
  }
});
test("Every linked figure is local and every distinct expression parses", () => {
  const { chapters } = data("index");
  const seen = new Set();
  for (const [i] of chapters.entries())
    for (const x of data(i))
      for (const text of [
        x.stem,
        ...x.options,
        ...x.steps,
        x.figure?.caption ?? "",
        x.check ?? "",
      ]) {
        if (
          text.replace(/\$[^$]+\$/g, "").includes("$") ||
          /<img|<style|data:image/.test(text)
        )
          throw Error("Unprocessed content " + text.slice(0, 70));
        for (const [, id] of text.matchAll(/\[\[([a-f0-9]{16})\]\]/g))
          if (!fs.existsSync(dir + "fig/" + id + ".webp"))
            throw Error("Unresolved figure " + id);
        for (const [, s] of text.matchAll(/\$([^$]+)\$/g)) {
          if (seen.has(s)) continue;
          seen.add(s);
          katex.__parse(s, {
            strict: "ignore",
            throwOnError: true,
            maxSize: 20,
          });
        }
      }
  expect(seen.size).toBeGreaterThan(65000);
}, 60000);
test("Grading accepts unordered selections and inclusive ranges without counting empty input", () => {
  expect(grade(["B", "C"], "CB")).toBe(true);
  expect(grade(["B", "C"], "B")).toBe(false);
  expect(grade([0], " ")).toBeNull();
  expect(grade([0], "0")).toBe(true);
  expect(grade([38, -38], "-38")).toBe(true);
  expect(grade(null, "3")).toBeNull();
  expect(grade({ min: 3, max: 5 }, "5.01")).toBe(false);
  expect(grade({ min: 3, max: 5 }, "3")).toBe(true);
  expect(keyText({ min: 0, max: 1 })).toBe("0 to 1");
});
test("The weekly standing handles ties and excludes private results", () => {
  const users = [0, 1, 2, 3, 4].map((n) => ({
    id: String(n),
    role: "student",
    ranked: n !== 4,
  }));
  const rounds = [40, 30, 30, 20, 40].map((score, n) => ({
    week: week(),
    mode: "Weekly",
    userId: String(n),
    result: { score },
  }));
  const db = { users, rounds };
  const { standing } = roundView(db, users[2]);
  expect(standing).toMatchObject({
    rank: 2,
    tied: 2,
    count: 4,
    percentile: 75,
  });
  expect(roundView(db, users[4]).standing).toBeUndefined();
});

test("Paper counts, key status and all 92 redrawn solution figures are consistent", () => {
  const { entries, papers, chapters } = data("index");
  const buckets = chapters.map((_, i) => data(i));
  const figures = new Set();
  let matched = 0;
  const counts = papers.map(() => 0);
  const exams = { Main: 0, Advanced: 0 };
  for (const [id, c, p, type, k] of entries) {
    const x = buckets[c][k];
    counts[p]++;
    exams[papers[p].exam]++;
    if (x.diagramNote || (x.keyMatched && !x.answer))
      throw Error("Stale review metadata " + id);
    if (x.keyMatched) matched++;
    if (x.figure) {
      const { id: key, title, caption } = x.figure;
      expect(key).toMatch(/^[0-9a-f]{16}$/);
      expect(title.trim().length).toBeGreaterThan(4);
      expect(caption.trim()).toBeTruthy();
      const bytes = fs.readFileSync(dir + "fig/" + key + ".webp");
      expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
      expect(
        new Bun.CryptoHasher("sha256").update(bytes).digest("hex").slice(0, 16),
      ).toBe(key);
      figures.add(key);
    }
  }
  expect(exams.Main).toBeGreaterThanOrEqual(5331);
  expect(exams.Advanced).toBeGreaterThanOrEqual(508);
  expect(figures.size).toBeGreaterThanOrEqual(92);
  expect(matched).toBeGreaterThanOrEqual(5619);
  const gaps = {};
  for (const [i, paper] of papers.entries()) {
    expect(counts[i]).toBeLessThanOrEqual(paper.expected);
    if (counts[i] < paper.expected)
      gaps[paper.key] = paper.expected - counts[i];
  }
  expect(gaps).toEqual({
    "jee-main-2022-online-30th-june-morning-shift": 1,
    "jee-main-2022-online-30th-july-evening-shift": 8,
  });
  const item = (id) => {
    const [, c, , , k] = entries.find(([ref]) => ref === id);
    return buckets[c][k];
  };
  expect(grade(item("jm20150411s1q89").answer, "D")).toBe(true);
  expect(grade(item("FxrHLpBJBnUdwvlp1iuzC").answer, "C")).toBe(true);
  expect(grade(item("m9gxgbx3").answer, "38")).toBe(false);
  expect(grade(item("m9gxgbx3").answer, "-38")).toBe(true);
  for (const id of [
    "mnswhtxb",
    "ml98p59h",
    "9rwVQ5XrboppQiu5tE7k9k2k5gqvdkp",
    "jm20220727s2q64",
  ])
    expect(item(id).answer).toBeNull();
});

test("Every original dispute has a decision, all reviewed keys use a single evidence category", () => {
  const { entries, chapters } = data("index");
  const buckets = chapters.map((_, i) => data(i));
  const counts = { keyMatched: 0, check: 0, derived: 0, decision: 0 };
  const values = { june: [], july: [] };
  for (const [id, c, , mode, pos] of entries) {
    const item = buckets[c][pos];
    const fields = Object.keys(counts).filter((k) => item[k]);
    if (fields.length !== 1 || !!item.decision !== (mode === "review"))
      throw Error("Invalid check status " + id);
    counts[fields[0]]++;
    if (item.nta) values[item.nta].push(item.answer[0]);
  }
  expect(counts).toEqual({
    keyMatched: 5619,
    check: 68,
    derived: 114,
    decision: 38,
  });
  // NTA Paper 1, session 1 page 13 and session 2 page 11. Compare multisets
  // because the source order is not the order of the chapter archive.
  expect([...values.june, 4].sort((a, b) => a - b)).toEqual([
    2, 4, 4, 6, 14, 16, 25, 75, 90, 360,
  ]);
  expect(values.july.sort((a, b) => a - b)).toEqual([
    0, 2, 4, 26, 27, 34, 47, 68, 75, 118,
  ]);
});
test("Corrected keys and excluded variants use the displayed conditions", () => {
  const index = data("index");
  const item = (id) => {
    const [, c, , , pos] = index.entries.find((e) => e[0] === id);
    return data(c)[pos];
  };
  const dice = item("4bNYHheppxaPWQtl7Bkzm");
  let valid = 0,
    max = 0,
    maxima = 0;
  for (let a = 1; a <= 6; a++)
    for (let b = 1; b <= 6; b++)
      for (let c = 1; c <= 6; c++) {
        if (new Set([a, b, c]).size === 3) continue;
        const area16 = (a + b + c) * (b + c - a) * (a + c - b) * (a + b - c);
        if (area16 <= 0) continue;
        valid++;
        if (area16 > max) {
          maxima = 0;
          max = area16;
        }
        if (area16 === max) maxima++;
      }
  expect(dice.options["ABCD".indexOf(dice.answer[0])]).toBe(
    "$\\frac" + maxima + "{" + valid + "}$",
  );
  expect(grade(item("1l5vz59za").answer, "B")).toBe(true);
  expect(grade(item("k0jFMPAB7RIVNOTskF1kmhxhsc1").answer, "D")).toBe(true);
  expect(grade(item("y1O9ASDQ4I3iqhyAwRaOV").answer, "DC")).toBe(true);
  for (const [id, a] of [
    ["3EvGB4JDbb7CRrEJIt1kmknn38u", 3.75],
    ["1krq14l9w", 1.25],
    ["0m8EX9yisbE45d5O431klrmflld", 56.25],
  ]) {
    expect(grade(item(id).answer, String(a))).toBe(true);
    expect(grade(item(id).answer, String(Math.round(a)))).toBe(false);
  }
  for (const id of [
    "1lh2xxw75",
    "mvjekt3b",
    "l79mOqWrm4oKN8xh1VHfS",
    "QSrJQ2AfPTZ4XZS1lw1kjxp45qr",
  ]) {
    expect(item(id).decision).toBeTruthy();
    expect(grade(item(id).answer, "A")).toBeNull();
  }
});
