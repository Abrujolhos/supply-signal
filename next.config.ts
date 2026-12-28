import type { NextConfig } from "next";

// Fully static export: the app runs from any static host (or `npm run preview`)
// with no server, which keeps every uploaded file inside the browser.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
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
