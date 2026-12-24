import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep ws optional bufferutil/utf-8-validate from breaking webpack/turbopack bundling
  serverExternalPackages: ["@neondatabase/serverless", "ws", "bcryptjs"],
};

export default nextConfig;
