export interface CspOptions {
  nonce?: string;
  supabaseUrl?: string | null;
  isDev?: boolean;
  upgradeInsecure?: boolean;
}

export interface StaticSecurityHeadersOptions {
  siteOrigin?: string;
  supabaseUrl?: string | null;
  includeCsp?: boolean;
  includeCors?: boolean;
  upgradeInsecure?: boolean;
}

export interface CookieOptionsLike {
  path?: string;
  domain?: string;
  maxAge?: number;
  expires?: Date;
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: boolean | "lax" | "strict" | "none";
}

const DEFAULT_SITE_ORIGIN = "https://www.ngekos.biz.id";

const TRUSTED_BASE_ORIGINS = [
  "https://www.ngekos.biz.id",
  "https://ngekos.biz.id",
  "https://dev.ngekos.biz.id",
  "http://localhost:3000",
  "http://localhost:3005",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3005",
];

function normalizeOrigin(value?: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

/** Resolves the canonical site origin for non-wildcard CORS fallback headers. */
export function resolveDefaultSiteOrigin(): string {
  return (
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ??
    normalizeOrigin(process.env.APP_ORIGIN) ??
    normalizeOrigin(
      process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : undefined,
    ) ??
    DEFAULT_SITE_ORIGIN
  );
}

/** Generates a 128-bit cryptographic Base64 nonce compatible with Next.js CSP extraction. */
export function generateCspNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/** Builds a defense-in-depth Content-Security-Policy header without wildcards or prod eval. */
export function buildContentSecurityPolicy({
  nonce,
  supabaseUrl,
  isDev = false,
  upgradeInsecure = false,
}: CspOptions = {}): string {
  const supabaseOrigin = normalizeOrigin(supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL);
  const supabaseWsOrigin = supabaseOrigin ? supabaseOrigin.replace(/^https:/, "wss:").replace(/^http:/, "ws:") : null;

  const scriptSources = [
    "'self'",
    ...(nonce ? [`'nonce-${nonce}'`, "'strict-dynamic'"] : []),
    ...(isDev ? ["'unsafe-eval'"] : []),
  ];

  const imgSources = [
    "'self'",
    "data:",
    "blob:",
    ...(supabaseOrigin ? [supabaseOrigin] : []),
    "https://tile.openstreetmap.org",
    "https://images.unsplash.com",
    "https://picsum.photos",
    "https://fastly.picsum.photos",
    "https://api.dicebear.com",
  ];

  const connectSources = [
    "'self'",
    ...(supabaseOrigin ? [supabaseOrigin] : []),
    ...(supabaseWsOrigin ? [supabaseWsOrigin] : []),
    "https://app.midtrans.com",
    "https://app.sandbox.midtrans.com",
    "https://api.midtrans.com",
    "https://api.sandbox.midtrans.com",
  ];

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self' https://app.midtrans.com https://app.sandbox.midtrans.com",
    `script-src ${scriptSources.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imgSources.join(" ")}`,
    "font-src 'self' data:",
    "media-src 'self'",
    `connect-src ${connectSources.join(" ")}`,
    "frame-src 'self' https://app.midtrans.com https://app.sandbox.midtrans.com https://simulator.sandbox.midtrans.com",
    ...(upgradeInsecure ? ["upgrade-insecure-requests"] : []),
  ];

  return directives.join("; ");
}

/** Returns trusted CORS allowlist origin or falls back to canonical siteOrigin (never `*`). */
export function resolveCorsOrigin(
  requestOrigin: string | null | undefined,
  fallbackOrigin = resolveDefaultSiteOrigin(),
): string {
  const allowed = new Set<string>(TRUSTED_BASE_ORIGINS);
  const envOrigins = [
    normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL),
    normalizeOrigin(process.env.APP_ORIGIN),
    normalizeOrigin(fallbackOrigin),
  ];
  for (const origin of envOrigins) {
    if (origin) allowed.add(origin);
  }

  const parsedRequestOrigin = normalizeOrigin(requestOrigin);
  if (parsedRequestOrigin && allowed.has(parsedRequestOrigin)) {
    return parsedRequestOrigin;
  }

  return normalizeOrigin(fallbackOrigin) ?? DEFAULT_SITE_ORIGIN;
}

/** Builds baseline HTTP security headers aligned with OWASP recommendations. */
export function buildStaticSecurityHeaders(
  options: StaticSecurityHeadersOptions = {},
): Array<{ key: string; value: string }> {
  const siteOrigin = normalizeOrigin(options.siteOrigin) ?? resolveDefaultSiteOrigin();
  const headers: Array<{ key: string; value: string }> = [
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(self), interest-cohort=()",
    },
    { key: "X-DNS-Prefetch-Control", value: "off" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];

  if (options.includeCors !== false) {
    headers.push({ key: "Access-Control-Allow-Origin", value: siteOrigin });
    headers.push({ key: "Vary", value: "Origin" });
  }

  if (options.includeCsp) {
    headers.push({
      key: "Content-Security-Policy",
      value: buildContentSecurityPolicy({
        supabaseUrl: options.supabaseUrl,
        upgradeInsecure: options.upgradeInsecure ?? false,
      }),
    });
  }

  return headers;
}

/** Enforces Secure, SameSite, and HttpOnly attributes appropriately per cookie boundary. */
export function hardenCookieOptions(
  cookieName: string,
  existing: CookieOptionsLike = {},
  isHttps = false,
): CookieOptionsLike {
  const forceHttpOnly = cookieName === "NEXT_LOCALE" || cookieName === "nk_session";
  return {
    ...existing,
    path: existing.path ?? "/",
    sameSite: existing.sameSite ?? "lax",
    secure: isHttps || existing.secure === true,
    ...(forceHttpOnly ? { httpOnly: true } : {}),
  };
}

/** Rejects open-redirect targets (`//evil.com`, `/\evil.com`, external origins, control chars). */
export function sanitizeSafeRedirectPath(
  candidate: string | null | undefined,
  fallbackPath: string,
  allowedOrigin: string,
): string {
  if (!candidate) return fallbackPath;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith("/") || /^\/[\/\\]/.test(trimmed) || /[\u0000-\u001F\u007F]/.test(trimmed)) {
    return fallbackPath;
  }
  try {
    const base = new URL(allowedOrigin);
    const resolved = new URL(trimmed, base);
    if (resolved.origin !== base.origin) {
      return fallbackPath;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallbackPath;
  }
}

export interface LegacyRedirectMatch {
  destination: string;
  status: 307 | 308;
}

const LEGACY_REDIRECT_RULES: Array<{
  pattern: RegExp;
  buildDestination: (match: RegExpMatchArray) => string;
  status: 307 | 308;
}> = [
  {
    pattern: /^\/(id|en)\/daftar(\/.*)?$/,
    buildDestination: (m) => `/${m[1]}/register${m[2] ?? ""}`,
    status: 308,
  },
  {
    pattern: /^\/owner\/booking\/?$/,
    buildDestination: () => "/owner/bookings",
    status: 308,
  },
  {
    pattern: /^\/(id|en)\/owner\/booking\/?$/,
    buildDestination: (m) => `/${m[1]}/owner/bookings`,
    status: 308,
  },
  {
    pattern: /^\/bookings\/?$/,
    buildDestination: () => "/dashboard/bookings",
    status: 307,
  },
  {
    pattern: /^\/(id|en)\/bookings\/?$/,
    buildDestination: (m) => `/${m[1]}/dashboard/bookings`,
    status: 307,
  },
  {
    pattern: /^\/(id|en)\/bookings\/([^/]+)\/(?:pay|bayar)\/?$/,
    buildDestination: (m) => `/${m[1]}/dashboard/bookings/${m[2]}/pay`,
    status: 307,
  },
  {
    pattern: /^\/bantuan\/?$/,
    buildDestination: () => "/help",
    status: 307,
  },
  {
    pattern: /^\/(id|en)\/bantuan\/?$/,
    buildDestination: (m) => `/${m[1]}/help`,
    status: 307,
  },
  {
    pattern: /^\/(id|en)\/bantuan\/([^/]+)\/?$/,
    buildDestination: (m) => `/${m[1]}/help/${m[2]}`,
    status: 307,
  },
  {
    pattern: /^\/karir\/?$/,
    buildDestination: () => "/careers",
    status: 307,
  },
  {
    pattern: /^\/(id|en)\/karir\/?$/,
    buildDestination: (m) => `/${m[1]}/careers`,
    status: 307,
  },
  {
    pattern: /^\/tenant\/?$/,
    buildDestination: () => "/tenant/dashboard",
    status: 307,
  },
  {
    pattern: /^\/(id|en)\/tenant\/?$/,
    buildDestination: (m) => `/${m[1]}/tenant/dashboard`,
    status: 307,
  },
  {
    pattern: /^\/(id|en)\/blog\/kategori\/([^/]+)\/?$/,
    buildDestination: (m) => `/${m[1]}/blog/category/${m[2]}`,
    status: 307,
  },
];

/** Matches legacy path aliases so src/proxy.ts emits thin 0-byte HTTP redirects with security headers. */
export function matchLegacyRedirect(pathname: string): LegacyRedirectMatch | null {
  for (const rule of LEGACY_REDIRECT_RULES) {
    const match = pathname.match(rule.pattern);
    if (match) {
      const candidate = rule.buildDestination(match);
      const safePath = sanitizeSafeRedirectPath(candidate, "/id", DEFAULT_SITE_ORIGIN);
      return { destination: safePath, status: rule.status };
    }
  }
  return null;
}
