import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfjs-dist"],
  outputFileTracingIncludes: {
    "/api/meals{,/*}": ["./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"],
  },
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
