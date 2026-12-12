import { describe, expect, it } from "vitest";
import {
  buildContentSecurityPolicy,
  buildStaticSecurityHeaders,
  generateCspNonce,
  hardenCookieOptions,
  matchLegacyRedirect,
  resolveCorsOrigin,
  sanitizeSafeRedirectPath,
} from "./security-headers";

describe("security-headers seam", () => {
  it("generates unique valid base64 CSP nonces matching Next.js extraction format", () => {
    const first = generateCspNonce();
    const second = generateCspNonce();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9+/_-]+={0,2}$/);
    expect(first.length).toBeGreaterThanOrEqual(16);
  });

  it("builds strict nonced CSP without unsafe-inline or unsafe-eval in production page mode", () => {
    const csp = buildContentSecurityPolicy({
      nonce: "testNonce123==",
      supabaseUrl: "https://abcxyz.supabase.co",
      isDev: false,
      upgradeInsecure: true,
    });

    expect(csp).toContain("script-src 'self' 'nonce-testNonce123==' 'strict-dynamic'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("https://abcxyz.supabase.co");
    expect(csp).toContain("wss://abcxyz.supabase.co");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("omits upgrade-insecure-requests for local http environments", () => {
    const csp = buildContentSecurityPolicy({
      nonce: "localNonce==",
      isDev: false,
      upgradeInsecure: false,
    });

    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  it("never sets wildcard Access-Control-Allow-Origin and includes baseline anti-clickjacking + nosniff headers", () => {
    const headers = buildStaticSecurityHeaders({ siteOrigin: "https://www.ngekos.biz.id" });
    const headerMap = new Map(headers.map((h) => [h.key, h.value]));

    expect(headerMap.get("X-Frame-Options")).toBe("DENY");
    expect(headerMap.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headerMap.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headerMap.get("Access-Control-Allow-Origin")).toBe("https://www.ngekos.biz.id");
    expect(headerMap.get("Access-Control-Allow-Origin")).not.toBe("*");
  });

  it("allows only trusted NgeKos origins and falls back instead of reflecting arbitrary origins", () => {
    expect(resolveCorsOrigin("https://dev.ngekos.biz.id", "https://www.ngekos.biz.id")).toBe(
      "https://dev.ngekos.biz.id",
    );
    expect(resolveCorsOrigin("https://evil.attacker.com", "https://www.ngekos.biz.id")).toBe(
      "https://www.ngekos.biz.id",
    );
    expect(resolveCorsOrigin(null, "https://www.ngekos.biz.id")).toBe("https://www.ngekos.biz.id");
  });

  it("hardens NEXT_LOCALE with HttpOnly and Secure on HTTPS while leaving Supabase sb-* JS-accessible", () => {
    const localeHttps = hardenCookieOptions("NEXT_LOCALE", { path: "/" }, true);
    expect(localeHttps.httpOnly).toBe(true);
    expect(localeHttps.secure).toBe(true);
    expect(localeHttps.sameSite).toBe("lax");

    const localeHttpLocal = hardenCookieOptions("NEXT_LOCALE", { path: "/" }, false);
    expect(localeHttpLocal.httpOnly).toBe(true);
    expect(localeHttpLocal.secure).toBe(false);

    const supabaseCookie = hardenCookieOptions("sb-proj-auth-token", { path: "/" }, true);
    expect(supabaseCookie.httpOnly).toBeUndefined();
    expect(supabaseCookie.secure).toBe(true);
    expect(supabaseCookie.sameSite).toBe("lax");
  });

  it("sanitizes auth callback redirect targets against protocol-relative and backslash open redirects", () => {
    const origin = "https://www.ngekos.biz.id";
    expect(sanitizeSafeRedirectPath("/id/owner/properties", "/id/dashboard", origin)).toBe(
      "/id/owner/properties",
    );
    expect(sanitizeSafeRedirectPath("//evil.com", "/id/dashboard", origin)).toBe("/id/dashboard");
    expect(sanitizeSafeRedirectPath("/\\evil.com", "/id/dashboard", origin)).toBe("/id/dashboard");
    expect(sanitizeSafeRedirectPath("https://evil.attacker.com/phish", "/id/dashboard", origin)).toBe(
      "/id/dashboard",
    );
  });

  it("maps legacy booking, help, career, tenant, and blog aliases to zero-body HTTP redirects", () => {
    expect(matchLegacyRedirect("/en/bookings")).toEqual({
      destination: "/en/dashboard/bookings",
      status: 307,
    });
    expect(matchLegacyRedirect("/id/bookings/bk-123/bayar")).toEqual({
      destination: "/id/dashboard/bookings/bk-123/pay",
      status: 307,
    });
    expect(matchLegacyRedirect("/id/bantuan/cara-bayar")).toEqual({
      destination: "/id/help/cara-bayar",
      status: 307,
    });
    expect(matchLegacyRedirect("/en/tenant")).toEqual({
      destination: "/en/tenant/dashboard",
      status: 307,
    });
    expect(matchLegacyRedirect("/id/daftar")).toEqual({
      destination: "/id/register",
      status: 308,
    });
    expect(matchLegacyRedirect("/en/dashboard/bookings")).toBeNull();
  });
});
