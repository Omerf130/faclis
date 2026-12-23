import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  sassOptions: {
    includePaths: ["./src/styles"],
  },
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
