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
  expect(matched).toBeGreaterThanOrEqual(5419);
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
