import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The SQLite file lives on this Node process. Keep the native driver external.
  serverExternalPackages: ["better-sqlite3"],
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
