import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Postgres and QR generation use Node APIs. Load them from node_modules.
  serverExternalPackages: ["postgres", "qrcode"],
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
