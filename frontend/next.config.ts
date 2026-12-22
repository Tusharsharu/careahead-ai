import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// Where the FastAPI backend runs. Server-side only: the browser never sees it.
const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:8000";

// This Mac's Wi-Fi/LAN addresses, so a phone on the same Wi-Fi can open the
// dev server (Next.js blocks unknown origins in development).
function lanAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flat()
    .filter((net) => net && net.family === "IPv4" && !net.internal)
    .map((net) => net!.address);
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: lanAddresses(),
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
