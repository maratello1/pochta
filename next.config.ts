import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const isGithubPages = process.env.GITHUB_PAGES === "1";
const ghBasePath = isGithubPages
  ? (process.env.NEXT_PUBLIC_BASE_PATH || "/pochta").replace(/\/$/, "")
  : "";

const CSP_POLICY = [
  "default-src 'self'",
  isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' https: data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ["node:sqlite"],
  images: {
    unoptimized: true,
  },
  ...(isGithubPages
    ? {
        output: "export" as const,
        trailingSlash: true,
        ...(ghBasePath
          ? {
              basePath: ghBasePath,
              assetPrefix: `${ghBasePath}/`,
            }
          : {}),
      }
    : {
        output: "standalone" as const,
      }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(isGithubPages
    ? {}
    : {
        async headers() {
          return [
            {
              source: "/(.*)",
              headers: [
                { key: "Content-Security-Policy", value: CSP_POLICY },
                { key: "X-Frame-Options", value: "DENY" },
                { key: "X-Content-Type-Options", value: "nosniff" },
                {
                  key: "Referrer-Policy",
                  value: "strict-origin-when-cross-origin",
                },
                {
                  key: "Permissions-Policy",
                  value:
                    "camera=(), microphone=(), geolocation=(), payment=()",
                },
                { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
                {
                  key: "X-Permitted-Cross-Domain-Policies",
                  value: "none",
                },
                { key: "X-DNS-Prefetch-Control", value: "off" },
                ...(isProd
                  ? [
                      {
                        key: "Strict-Transport-Security",
                        value: "max-age=63072000; includeSubDomains; preload",
                      },
                    ]
                  : []),
              ],
            },
            {
              source: "/admin",
              headers: [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, noarchive",
                },
              ],
            },
            {
              source: "/admin/:path*",
              headers: [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, noarchive",
                },
              ],
            },
            {
              source: "/cabinet",
              headers: [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, noarchive",
                },
              ],
            },
            {
              source: "/orders",
              headers: [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, noarchive",
                },
              ],
            },
            {
              source: "/cart",
              headers: [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, noarchive",
                },
              ],
            },
            {
              source: "/checkout",
              headers: [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, noarchive",
                },
              ],
            },
            {
              source: "/favorites",
              headers: [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, noarchive",
                },
              ],
            },
            {
              source: "/api/:path*",
              headers: [
                {
                  key: "X-Robots-Tag",
                  value: "noindex, nofollow, noarchive",
                },
                {
                  key: "Cross-Origin-Resource-Policy",
                  value: "same-origin",
                },
              ],
            },
            {
              source: "/api/media/:path*",
              headers: [
                {
                  key: "Content-Security-Policy",
                  value: "default-src 'none'; frame-ancestors 'none'; sandbox",
                },
              ],
            },
            {
              source: "/api/admin/uploads/:path*",
              headers: [
                {
                  key: "Content-Security-Policy",
                  value: "default-src 'none'; frame-ancestors 'none'; sandbox",
                },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
