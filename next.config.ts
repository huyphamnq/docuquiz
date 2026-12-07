import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/exams/[id]/export": ["./public/fonts/**/*"],
  },
  experimental: {
    // Giữ Router Cache cho route động 30s để điều hướng Back/Forward tức thì
    staleTimes: {
      dynamic: 30,
    },
    optimizePackageImports: ["lucide-react"],
  },
  turbopack: {
    resolveAlias: {
      canvas: "./src/lib/pdf/empty-canvas.ts",
    },
  },
  webpack: (config) => {
    // Tránh lỗi thiếu module canvas phía server khi dùng react-pdf / pdfjs-dist
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
