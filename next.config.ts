import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // better-sqlite3 is a native module — exclude it from the webpack bundle
  // so it runs only in the Node.js runtime (API routes / server components)
  serverExternalPackages: ["better-sqlite3", "pdf-parse"],
};

export default nextConfig;
