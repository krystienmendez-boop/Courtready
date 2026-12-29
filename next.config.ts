import type { NextConfig } from "next";

const ownerStatsHeaders = [
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  { key: "Cache-Control", value: "private, no-store" },
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  async headers() {
    return [
      { source: "/owner-stats", headers: ownerStatsHeaders },
      { source: "/owner-stats/:path*", headers: ownerStatsHeaders },
    ];
  },
};

export default nextConfig;
