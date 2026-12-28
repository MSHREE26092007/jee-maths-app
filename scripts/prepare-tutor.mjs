import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { embed } from "../src/lib/teacher/embeddings.mjs";

await mkdir("public/ocr", { recursive: true });
for (const [from, to] of [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  [
    "tesseract.js-core/tesseract-core-lstm.wasm.js",
    "tesseract-core-lstm.wasm.js",
  ],
  [
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    "eng.traineddata.gz",
  ],
  ["tesseract.js/LICENSE.md", "LICENSE.txt"],
  ["tesseract.js-core/LICENSE", "LICENSE-core.txt"],
])
  await copyFile("node_modules/" + from, "public/ocr/" + to);

// Apache-2.0, sentence-transformers/all-MiniLM-L6-v2, quantized by Xenova.
// Download immutable, integrity-checked assets during builds only.
const revision = "751bff37182d3f1213fa05d7196b954e230abad9";
const url =
  "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/" + revision + "/";
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
await mkdir(".tutor", { recursive: true });
await Promise.all(
  [
    [
      "onnx/model_quantized.onnx",
      "mini.onnx",
      "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
    ],
    [
      "tokenizer.json",
      "tokenizer.json",
      "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0",
    ],
    [
      "tokenizer_config.json",
      "tokenizer_config.json",
      "9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3",
    ],
  ].map(async ([source, file, sha]) => {
    const path = ".tutor/" + file;
    const cached = await readFile(path).catch(() => null);
    if (cached && digest(cached) === sha) return;
    const response = await fetch(url + source, {
      signal: AbortSignal.timeout(90000),
    });
    if (!response.ok)
      throw new Error("Tutor asset " + source + " failed: " + response.status);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (digest(bytes) !== sha)
      throw new Error("Tutor asset checksum mismatch: " + source);
    await writeFile(path, bytes);
  }),
);
const lessons = JSON.parse(
  await readFile("src/lib/teacher/lessons.json", "utf8"),
);
const vectors = [];
for (const { prompts } of lessons) {
  const row = [];
  for (const prompt of prompts)
    row.push((await embed(prompt)).map((x) => +x.toFixed(6)));
  vectors.push(row);
}
await writeFile(".tutor/index.json", JSON.stringify(vectors));
console.log(
  "Indexed " + lessons.length + " maths lessons for the student tutor.",
);

if (process.env.VERCEL_ENV === "production" || process.env.PREPARE_REASONER === "1")
  await import("./prepare-reasoner.mjs");
