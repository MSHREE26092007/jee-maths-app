const { bankDigest } = require("./src/lib/bank-digest");
const index = require("./public/past-papers/index.json");
const bankHashes = { index: bankDigest(index) };
index.chapters.forEach((_, i) => {
  bankHashes[i] = bankDigest(require(`./public/past-papers/${i}.json`));
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  env: { APEXJEE_BANK_HASHES: JSON.stringify(bankHashes) },
  serverExternalPackages: ["onnxruntime-node", "mathjs"],
  outputFileTracingIncludes: {
    "/api/tutor": [
      ".tutor/*",
      "node_modules/onnxruntime-node/bin/napi-v3/linux/x64/*",
    ],
  },
  outputFileTracingExcludes: {
    "/api/tutor": [
      "node_modules/onnxruntime-node/bin/napi-v3/{darwin,win32,linux/arm64}/**",
    ],
  },
  experimental: { cpus: 2 },
  reactStrictMode: false,
  images: {
    domains: ["images.unsplash.com", "assets.vedantu.com", "byjus.com"],
  },
};

module.exports = nextConfig;
