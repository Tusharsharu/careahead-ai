import type { NextConfig } from "next";

// Where the FastAPI backend runs. Server-side only: the browser never sees it.
const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:8000";

// Let a phone on the same home Wi-Fi open the dev server. Next.js blocks
// unknown addresses in development, and the router can give this Mac a new
// address any day, so we allow the private home-network ranges.
const LOCAL_NETWORK_ORIGINS = ["192.168.*.*", "10.*.*.*", "172.*.*.*"];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: LOCAL_NETWORK_ORIGINS,
  devIndicators: false, // the floating dev button would cover the bottom tabs
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The app calls /api/...; Next.js forwards it to the backend. This works the
  // same on a laptop and on a phone, and needs no CORS setup.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
};

export default nextConfig;
