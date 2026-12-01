import type { NextConfig } from "next";

/**
 * Content-Security-Policy: only this site's own scripts (Next.js needs inline
 * bootstrap scripts; the offline food database runs as WebAssembly), product
 * photos from https, and no embedding in other sites (clickjacking).
 * Development keeps 'unsafe-eval' for hot reload.
 */
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Camera for barcode and meal photos; nothing else.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  ...(process.env.DOCKER_BUILD === "1" ? { output: "standalone" as const } : {}),
  experimental: {
    optimizePackageImports: ["lucide-react", "motion"],
  },
  outputFileTracingIncludes: {
    "/api/foods/**": [
      "./public/data/food-catalog.db.gz",
      "./public/data/catalog-manifest.json",
    ],
  },
  // Browser security headers on every page and API response.
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // The Diary tab was removed (it repeated Today); old links land on Today.
  async redirects() {
    return [{ source: "/log", destination: "/", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
