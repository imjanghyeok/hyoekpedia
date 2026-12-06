import type { NextConfig } from "next";

const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:8080";
const parsedApiOrigin = new URL(apiOrigin);

if (
  !["http:", "https:"].includes(parsedApiOrigin.protocol) ||
  parsedApiOrigin.username ||
  parsedApiOrigin.password ||
  parsedApiOrigin.pathname !== "/" ||
  parsedApiOrigin.search ||
  parsedApiOrigin.hash
) {
  throw new Error("API_ORIGIN must be an HTTP(S) origin without credentials or a path");
}

const nextConfig: NextConfig = {
  output: "standalone",
  logging: {
    incomingRequests: { ignore: [/\/comments(?:\/|\?)|[?&]giscus=/i] },
    browserToTerminal: false,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/_next/static/:path*",
        headers: [{ key: "Link", value: '</third-party-notices.txt>; rel="license"' }],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${parsedApiOrigin.origin}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
