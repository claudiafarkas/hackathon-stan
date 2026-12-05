import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // SQLite and QR generation use Node APIs. Load them from node_modules.
  serverExternalPackages: ["better-sqlite3", "qrcode"],
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
