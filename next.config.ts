import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      // Keep next dev on the local Node route; production uses the Rust list API.
      beforeFiles: process.env.NODE_ENV === "production" ? [{
        source: "/api/scrape",
        destination: "https://dongguk-notice-rust-api.vercel.app/api/notices",
      }] : [],
    };
  },
};

export default nextConfig;
