// Qwen3.5-2B (Apache-2.0), Unsloth Q4_K_M. Stream to a private build
// directory so no browser or runtime needs to fetch the weights.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";

const url =
  "https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf";
const expected =
  "aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223";
const path = "server-assets/qwen.gguf";
async function digest(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
if ((await digest(path).catch(() => null)) !== expected) {
  await mkdir("server-assets", { recursive: true });
  const temp = path + ".part";
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(270000) });
    if (!res.ok) throw new Error("Model download failed " + res.status);
    await pipeline(res.body, createWriteStream(temp));
    if ((await digest(temp)) !== expected)
      throw new Error("Invalid model checksum");
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}
console.log("Verified private Qwen weights.");
