import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import {
  buildContentSecurityPolicy,
  buildStaticSecurityHeaders,
  resolveDefaultSiteOrigin,
} from "./src/lib/security-headers";

const withNextIntl = createNextIntlPlugin();

const NO_STORE_HEADERS = [
  { key: "Cache-Control", value: "no-store, no-cache, must-revalidate, private" },
  { key: "Pragma", value: "no-cache" },
  { key: "Expires", value: "0" },
];

const PUBLIC_SEO_CACHE_HEADERS = [
  { key: "Cache-Control", value: "public, max-age=3600, must-revalidate" },
];

const IMMUTABLE_ASSET_CACHE_HEADERS = [
  { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
];

const NON_PROXY_STATIC_PATHS = [
  "/api/:path*",
  "/auth/:path*",
  "/_next/:path*",
  "/.well-known/:path*",
  "/assets/:path*",
  "/images/:path*",
  "/icons/:path*",
  "/robots.txt",
  "/sitemap.xml",
  "/llms.txt",
  "/llms-full.txt",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/file.svg",
  "/globe.svg",
  "/next.svg",
  "/vercel.svg",
  "/window.svg",
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "picsum.photos",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async headers() {
    const siteOrigin = resolveDefaultSiteOrigin();
    const upgradeInsecure = process.env.VERCEL === "1";
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

    // CSP for HTML pages is issued per-request with a cryptographic nonce in src/proxy.ts.
    // Defining Content-Security-Policy on "/:path*" here would overwrite the nonced policy.
    const commonSecurityHeaders = buildStaticSecurityHeaders({
      siteOrigin,
      supabaseUrl,
      includeCsp: false,
      includeCors: true,
      upgradeInsecure,
    });
    const baselineCspHeader = [
      {
        key: "Content-Security-Policy",
        value: buildContentSecurityPolicy({ supabaseUrl, upgradeInsecure }),
      },
    ];

    return [
      {
        source: "/:path*",
        headers: commonSecurityHeaders,
      },
      ...NON_PROXY_STATIC_PATHS.map((source) => ({
        source,
        headers: baselineCspHeader,
      })),
      { source: "/api/:path*", headers: NO_STORE_HEADERS },
      { source: "/auth/:path*", headers: NO_STORE_HEADERS },
      { source: "/robots.txt", headers: PUBLIC_SEO_CACHE_HEADERS },
      { source: "/sitemap.xml", headers: PUBLIC_SEO_CACHE_HEADERS },
      { source: "/llms.txt", headers: PUBLIC_SEO_CACHE_HEADERS },
      { source: "/llms-full.txt", headers: PUBLIC_SEO_CACHE_HEADERS },
      { source: "/assets/:path*", headers: IMMUTABLE_ASSET_CACHE_HEADERS },
      { source: "/images/:path*", headers: IMMUTABLE_ASSET_CACHE_HEADERS },
      { source: "/icons/:path*", headers: IMMUTABLE_ASSET_CACHE_HEADERS },
    ];
  },
};

export default withNextIntl(nextConfig);
