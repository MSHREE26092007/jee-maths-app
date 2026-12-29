import { expect, test } from "bun:test";
import { publicBank } from "../src/lib/public-bank";
import { bankDigest } from "../src/lib/bank-digest";

const chapter = [
  { stem: "First", answer: [1] },
  { stem: "Second", answer: [2] },
];
const catalog = { chapters: ["Sets"], papers: [], entries: [] };
const hashes = { index: bankDigest(catalog), 0: bankDigest(chapter) };
const read = (part, request) =>
  publicBank(part, hashes, "https://bank.example", "test-publishable", request);

test("only the bank key and ordered public query go upstream", async () => {
  let sent;
  const result = await read("0", async (url, options) => {
    sent = [url.href, options];
    return Response.json(
      chapter.map(({ stem, answer }) => ({ item: { answer, stem } })),
    );
  });
  expect(sent[0]).toBe(
    "https://bank.example/rest/v1/apexjee_questions?select=item&chapter=eq.0&order=ordinal.asc",
  );
  expect(sent[1].headers).toEqual({ apikey: "test-publishable" });
  expect(sent[1].redirect).toBe("error");
  expect(result.headers.get("x-apexjee-source")).toBe("supabase");
  expect(await result.json()).toEqual(chapter);
  const index = await read("index", async () => Response.json([catalog]));
  expect(await index.json()).toEqual(catalog);
});

test("reject unknown parts and skip the network without credentials", async () => {
  let calls = 0;
  const request = () => calls++;
  for (const s of ["__proto__", "constructor", "33", "0&select=id", "00"]) {
    expect((await read(s, request)).status).toBe(404);
  }
  expect((await publicBank("index", hashes, "", "", request)).status).toBe(204);
  expect(calls).toBe(0);
});

test("outages, reordered rows and incorrect answers activate an uncached fallback", async () => {
  for (const request of [
    async () => {
      throw new Error("network");
    },
    async () => new Response("failure", { status: 503 }),
    async () => Response.json([{ item: chapter[0] }]),
    async () =>
      Response.json(
        chapter
          .slice()
          .reverse()
          .map((item) => ({ item })),
      ),
    async () =>
      Response.json(
        chapter.map((item) => ({ item: { ...item, answer: [3] } })),
      ),
  ]) {
    const result = await read("0", request);
    expect(result.status).toBe(204);
    expect(result.headers.get("cache-control")).toBe("no-store");
  }
});
