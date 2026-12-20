/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  experimental: { cpus: 2 },
  reactStrictMode: false,
  images: {
    domains: ["images.unsplash.com", "assets.vedantu.com", "byjus.com"],
  },
};

module.exports = nextConfig;
