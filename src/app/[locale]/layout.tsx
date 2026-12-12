import type { Metadata } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { routing } from "@/i18n/routing";
import "@/app/globals.css";
import ConditionalNavbar from "@/components/ConditionalNavbar";
import ConditionalFooter from "@/components/ConditionalFooter";
import { SessionProvider } from "@/components/SessionProvider";
import { Toaster } from "@/components/ui/sonner";
import JsonLd from "@/components/seo/JsonLd";
import { getWebSiteSchema, getOrganizationSchema } from "@/lib/seo/schema";

const sans = localFont({
  src: "../../fonts/Inter-VariableFont.woff2",
  variable: "--font-sans",
  display: "swap",
  weight: "100 900",
});

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.ngekos.biz.id";

// Every localized HTML response receives a per-request CSP nonce from src/proxy.ts.
export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === "en";

  const defaultTitle = isEn
    ? "NgeKos — Verified Boarding House & Kost Rental Platform in Indonesia"
    : "NgeKos — Platform Cari, Sewa & Kelola Kost Terpercaya di Indonesia";

  const description = isEn
    ? "NgeKos: Verified boarding house & kost rental platform in Indonesia. 100% real photos, transparent prices, and zero scams. Find and book your dream room today!"
    : "NgeKos: Platform cari, sewa & kelola kost terverifikasi di Indonesia. Foto 100% asli, harga transparan, bebas penipuan. Cari kamar kost impianmu sekarang!";

  const keywords = [
    "ngekos",
    "ngekost",
    "ngekos.biz.id",
    "ngekos online",
    "ngekos indonesia",
    "aplikasi ngekos",
    "web ngekos",
    "cari kost",
    "sewa kost",
    "kelola kost",
    "manajemen kost",
    "kost malang",
    "kost terverifikasi",
    "kost dekat kampus",
    "kost ub",
    "kost um",
    "kost polinema",
    "kost murah",
    "kost putri",
    "kost putra",
    "kost campur",
    "kost eksklusif",
    "aplikasi kost",
    "sewa kamar kos",
    "kost indonesia",
    "boarding house malang",
    "juragan kos",
  ];

  return {
    metadataBase: new URL(BASE_URL),
    title: {
      default: defaultTitle,
      template: "%s | NgeKos",
    },
    description,
    keywords,
    applicationName: "NgeKos",
    authors: [{ name: "NgeKos Team", url: BASE_URL }],
    creator: "NgeKos",
    publisher: "NgeKos",
    formatDetection: {
      email: false,
      address: false,
      telephone: false,
    },
    alternates: {
      canonical: `/${locale}`,
      languages: {
        "id-ID": "/id",
        "en-US": "/en",
        "x-default": "/id",
      },
    },
    openGraph: {
      title: defaultTitle,
      description,
      url: `${BASE_URL}/${locale}`,
      siteName: "NgeKos",
      locale: isEn ? "en_US" : "id_ID",
      type: "website",
      images: [
        {
          url: `${BASE_URL}/assets/hero-bg.png`,
          width: 1200,
          height: 630,
          alt: "NgeKos - Platform Cari & Sewa Kost Terverifikasi Indonesia",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: defaultTitle,
      description,
      images: [`${BASE_URL}/assets/hero-bg.png`],
      site: "@ngekosid",
      creator: "@ngekosid",
    },
    robots: {
      index: true,
      follow: true,
      nocache: false,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    other: {
      "geo.region": "ID-JI",
      "geo.placename": "Indonesia",
      "geo.position": "-7.983908;112.621391",
      "ICBM": "-7.983908, 112.621391",
      rating: "general",
      target: "all",
      HandheldFriendly: "True",
      MobileOptimized: "320",
    },
    verification: {
      google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || "ouA13kvHIsdN4FJ65Ugx3_phY2wqgmUVeSijcREiwjU",
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  setRequestLocale(locale);
  const messages = await getMessages();
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  const webSiteSchema = getWebSiteSchema(locale);
  const organizationSchema = getOrganizationSchema();

  return (
    <html lang={locale} data-scroll-behavior="smooth" className={`${sans.variable}`}>
      <head>
        <meta name="google-site-verification" content="ouA13kvHIsdN4FJ65Ugx3_phY2wqgmUVeSijcREiwjU" />
        <JsonLd data={webSiteSchema} nonce={nonce} />
        <JsonLd data={organizationSchema} nonce={nonce} />
      </head>
      <body className={`${sans.className} ${sans.variable} grain min-h-dvh flex flex-col bg-nk-bg text-nk-text antialiased selection:bg-nk-accent selection:text-white`}>
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[99] focus:rounded-md focus:bg-nk-accent focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-white">
          {(messages as unknown as { common?: { skip?: string } })?.common?.skip || "Skip to content"}
        </a>
        <NextIntlClientProvider messages={messages}>
          <SessionProvider>
            <ConditionalNavbar />
            <main id="main-content" className="flex-1">{children}</main>
            <ConditionalFooter />
            <Toaster position="top-center" richColors />
          </SessionProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
