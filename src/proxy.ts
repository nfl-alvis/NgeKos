import createIntlMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import {
  buildContentSecurityPolicy,
  buildStaticSecurityHeaders,
  generateCspNonce,
  hardenCookieOptions,
  matchLegacyRedirect,
  resolveCorsOrigin,
  resolveDefaultSiteOrigin,
} from "./lib/security-headers";
import { refreshSupabaseSession } from "./lib/supabase/proxy";
import { SESSION_COOKIE_NAME, getSessionSecret, verifySessionToken } from "./server/session-token";

const handleI18n = createIntlMiddleware(routing);
const protectedArea = /^\/(id|en)\/(dashboard|tenant|owner|admin)(?:\/|$)/;
const publicAdminLogin = /^\/(id|en)\/admin\/login(?:\/|$)/;

function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto) return forwardedProto === "https";
  return request.nextUrl.protocol === "https:";
}

function isLocalHostRequest(request: NextRequest): boolean {
  const host = (request.headers.get("host") ?? request.nextUrl.host ?? "").toLowerCase();
  const hostname = host.split(":")[0];
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
}

function finalizeResponse(
  request: NextRequest,
  response: NextResponse,
  csp: string,
  siteOrigin: string,
  isHttps: boolean,
): NextResponse {
  for (const { key, value } of buildStaticSecurityHeaders({
    siteOrigin,
    includeCsp: false,
    includeCors: false,
  })) {
    response.headers.set(key, value);
  }

  response.headers.set("Content-Security-Policy", csp);
  response.headers.set(
    "Access-Control-Allow-Origin",
    resolveCorsOrigin(request.headers.get("origin"), siteOrigin),
  );

  const existingVary = response.headers.get("Vary");
  if (!existingVary) {
    response.headers.set("Vary", "Origin");
  } else if (!existingVary.split(",").some((part) => part.trim().toLowerCase() === "origin")) {
    response.headers.set("Vary", `${existingVary}, Origin`);
  }

  // Per-request CSP nonces require uncached HTML so cached responses never carry stale nonces.
  response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Expires", "0");

  for (const cookie of response.cookies.getAll()) {
    const { name, value, path, domain, maxAge, expires, httpOnly, secure, sameSite } = cookie;
    const normalizedExpires =
      expires instanceof Date ? expires : typeof expires === "number" ? new Date(expires) : undefined;
    const hardened = hardenCookieOptions(
      name,
      { path, domain, maxAge, expires: normalizedExpires, httpOnly, secure, sameSite },
      isHttps,
    );
    response.cookies.set(name, value, hardened);
  }

  return response;
}

export default async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isHttps = isHttpsRequest(request);
  const upgradeInsecure = isHttps && !isLocalHostRequest(request);
  const siteOrigin = resolveDefaultSiteOrigin();
  const nonce = generateCspNonce();
  const csp = buildContentSecurityPolicy({
    nonce,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    isDev: process.env.NODE_ENV !== "production",
    upgradeInsecure,
  });

  // Expose nonce + CSP on request headers BEFORE next-intl runs so Next.js 16 injects the nonce
  // into framework/hydration scripts and server components can read `x-nonce`.
  request.headers.set("x-nonce", nonce);
  request.headers.set("Content-Security-Policy", csp);

  const legacyRedirect = matchLegacyRedirect(pathname);
  if (legacyRedirect) {
    const redirectUrl = new URL(legacyRedirect.destination, request.url);
    redirectUrl.search = request.nextUrl.search;
    return finalizeResponse(
      request,
      NextResponse.redirect(redirectUrl, legacyRedirect.status),
      csp,
      siteOrigin,
      isHttps,
    );
  }

  const intlResponse = handleI18n(request);
  const { response, user } = await refreshSupabaseSession(request, intlResponse);

  // PERBAIKAN F-03: `request.cookies.has()` hanya memastikan ada cookie dengan
  // nama itu — tanpa validasi tanda tangan, attacker bisa membuat cookie ADMIN
  // palsu dan lolos. Sekarang token diverifikasi HMAC lebih dulu; cookie yang
  // tidak valid diperlakukan sebagai tidak ada sesi.
  const session = verifySessionToken(
    request.cookies.get(SESSION_COOKIE_NAME)?.value,
    getSessionSecret(),
  );
  const hasSession = !!user || !!session;

  if (protectedArea.test(pathname) && !publicAdminLogin.test(pathname) && !hasSession) {
    const locale = pathname.split("/")[1] === "en" ? "en" : "id";
    const loginUrl = new URL(`/${locale}/login`, request.url);
    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    const redirect = NextResponse.redirect(loginUrl);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return finalizeResponse(request, redirect, csp, siteOrigin, isHttps);
  }

  return finalizeResponse(request, response, csp, siteOrigin, isHttps);
}

export const config = {
  matcher: ["/((?!api|auth|trpc|_next|_vercel|.*\\..*).*)"],
};
