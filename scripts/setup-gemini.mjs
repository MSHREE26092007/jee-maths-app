// Run from a private terminal. The key never becomes a shell argument.
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { lstatSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error("Use an interactive terminal so the key can be hidden.");
  process.exit(1);
}

const file = new URL("../.env.local", import.meta.url);
const existing = lstatSync(file, { throwIfNoEntry: false });
if (existing && !existing.isFile()) {
  console.error("Expected .env.local to be a regular file.");
  process.exit(1);
}
console.log(
  "For a private adult-only test environment. Do not use on the student site.",
);
console.log("Use a free-tier project without billing. Press Ctrl+C to cancel.");
const prompt = createInterface({
  input: process.stdin,
  terminal: true,
  output: new Writable({
    write(_data, _encoding, done) {
      done();
    },
  }),
  historySize: 0,
});
prompt.on("SIGINT", () => {
  prompt.close();
  process.exitCode = 1;
});
process.stdout.write("Paste the new Gemini API key (hidden) and press Enter: ");
const key = (await prompt.question("")).trim();
prompt.close();
console.log();
if (!/^[A-Za-z0-9._-]{20,256}$/.test(key)) {
  console.error("Unexpected key format. Nothing was saved.");
  process.exit(1);
}
const current = existing ? readFileSync(file, "utf8") : "";
const other = current.replace(
  /^[ \t]*(?:export[ \t]+)?GEMINI_API_KEY[ \t]*=.*$/gm,
  "",
);
const temp = new URL("../.env.local." + randomUUID(), import.meta.url);
writeFileSync(temp, other.trimEnd() + "\nGEMINI_API_KEY=" + key + "\n", {
  flag: "wx",
  mode: 0o600,
});
renameSync(temp, file);
console.log(
  "Saved GEMINI_API_KEY in .env.local. Restart Next.js if needed and refresh /classroom.",
);
