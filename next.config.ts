import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Dev: cho phép origin của Preview Panel/sandbox truy cập tài nguyên /_next/* (Next 16)
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "*.z.ai",
    "*.zai.ai",
    "*.codeium.com",
    "*.zeta-ai.com",
  ],
};

export default nextConfig;
