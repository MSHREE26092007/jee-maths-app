const { createHash } = require("node:crypto");

// Postgres jsonb can change object key order. Array order must stay intact
// because the index points to an exact offset within each chapter.
function bankDigest(value) {
  const json = JSON.stringify(value, (_, v) => {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      return Object.fromEntries(
        Object.keys(v)
          .sort()
          .map((k) => [k, v[k]]),
      );
    }
    return v;
  });
  return createHash("sha256").update(json).digest("hex");
}

module.exports = { bankDigest };
