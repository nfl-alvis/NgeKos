"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { usePathname as useNextPathname } from "next/navigation";
import { NextIntlClientProvider, useTranslations } from "next-intl";
import { KeyRound, MapPin, Search, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useRouter } from "@/i18n/navigation";
import { getVerifiedProperties } from "@/lib/data/properties";
import { getKosImage } from "@/lib/kosImages";
import { formatIDR } from "@/lib/utils";

type Messages = Record<string, unknown>;
type LocaleKey = "id" | "en";

const QUICK_ROUTES: Array<{
  key: "shortcutLowokwaru" | "shortcutKlojen" | "shortcutUb" | "shortcutFemale";
  href: string;
}> = [
  { key: "shortcutLowokwaru", href: "/kost?q=Lowokwaru" },
  { key: "shortcutKlojen", href: "/kost?q=Klojen" },
  { key: "shortcutUb", href: "/kost?q=UB" },
  { key: "shortcutFemale", href: "/kost?gender=female" },
];

function NotFoundInner() {
  const t = useTranslations("notFound");
  const router = useRouter();
  const [query, setQuery] = useState("");

  const verified = getVerifiedProperties();
  const spotlight = verified.slice(0, 2);
  const heroProperty = verified[2] ?? verified[0];

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/kost?q=${encodeURIComponent(trimmed)}` : "/kost");
  }

  return (
    <section className="flex min-h-[76dvh] items-center bg-nk-bg py-14 sm:py-20">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 px-6 lg:grid-cols-12 lg:gap-14 lg:px-10">
        {/* Left column: clear wayfinding headline, inline kost search, quick shortcuts */}
        <div className="lg:col-span-7">
          <h1 className="max-w-[18ch] text-3xl leading-[1.1] font-semibold tracking-[-0.03em] text-nk-text sm:text-4xl lg:text-[2.75rem]">
            {t("title")}
          </h1>
          <p className="mt-4 max-w-[54ch] text-[15px] leading-relaxed text-nk-text-muted sm:text-base">
            {t("body")}
          </p>

          <form
            onSubmit={handleSearch}
            className="mt-8 flex max-w-xl flex-col gap-2 rounded-xl border border-nk-border bg-nk-surface p-2 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-colors focus-within:border-nk-accent sm:flex-row sm:items-center"
          >
            <label htmlFor="notfound-kost-search" className="sr-only">
              {t("searchPlaceholder")}
            </label>
            <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5">
              <Search className="size-4 shrink-0 text-nk-text-muted" aria-hidden="true" />
              <input
                id="notfound-kost-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("searchPlaceholder")}
                className="w-full min-w-0 bg-transparent text-sm text-nk-text placeholder:text-nk-text-muted/80 focus:outline-none"
              />
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="shrink-0 rounded-md p-1 text-nk-text-muted transition-colors hover:bg-nk-warm hover:text-nk-text"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <Button type="submit" className="shrink-0 rounded-lg px-5 py-2.5 text-sm font-medium">
              {t("searchButton")}
            </Button>
          </form>

          <div className="mt-6">
            <p className="text-xs font-medium text-nk-text-muted">{t("quickLabel")}</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {QUICK_ROUTES.map((item) => (
                <Link
                  key={item.key}
                  href={item.href as `/${string}`}
                  className="inline-flex items-center rounded-lg border border-nk-border bg-nk-surface px-3.5 py-1.5 text-xs font-medium text-nk-text transition-colors hover:border-nk-accent hover:bg-nk-warm/60"
                >
                  {t(item.key)}
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-9 flex max-w-xl flex-wrap items-center gap-5 border-t border-nk-border/80 pt-6">
            <Button variant="outline" href="/kost" className="px-5 py-2.5 text-sm">
              {t("ctaPrimary")}
            </Button>
            <Link
              href="/"
              className="text-sm font-medium text-nk-text-muted underline decoration-nk-border underline-offset-4 transition-colors hover:text-nk-text hover:decoration-nk-accent"
            >
              {t("ctaBack")}
            </Link>
          </div>
        </div>

        {/* Right column: grounded architectural Room 404 frame + live verified alternatives */}
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-nk-border bg-nk-surface shadow-[0_2px_10px_rgba(28,25,23,0.04)]">
            {heroProperty && (
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-nk-warm">
                <Image
                  src={getKosImage(heroProperty.imageSeed || heroProperty.slug, "room")}
                  alt={heroProperty.name}
                  fill
                  sizes="(max-width: 1024px) 100vw, 440px"
                  className="object-cover"
                  priority
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#1A1A1A]/75 via-[#1A1A1A]/25 to-transparent"
                />
                <div className="absolute bottom-3.5 left-4 right-4 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-[#1A1A1A]/85 px-3 py-1.5 text-xs font-medium text-[#FDFCF9] backdrop-blur-sm">
                    <KeyRound className="size-3.5 shrink-0 text-[#E5D3B3]" aria-hidden="true" />
                    <span className="tabular-nums">{t("badge")}</span>
                  </span>
                </div>
              </div>
            )}

            <div className="p-5">
              <p className="text-xs font-semibold text-nk-text-muted">{t("spotlightTitle")}</p>
              <div className="mt-3 divide-y divide-[#F1EFE9]">
                {spotlight.map((prop) => (
                  <Link
                    key={prop.slug}
                    href={`/kost/${prop.slug}` as `/${string}`}
                    className="group flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative size-11 shrink-0 overflow-hidden rounded-lg border border-nk-border bg-nk-warm">
                        <Image
                          src={getKosImage(prop.imageSeed || prop.slug, "main")}
                          alt={prop.name}
                          fill
                          sizes="44px"
                          className="object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-nk-text transition-colors group-hover:text-nk-accent sm:text-sm">
                          {prop.name}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-nk-text-muted">
                          <MapPin className="size-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {prop.district}, {prop.city}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-xs font-semibold text-nk-text tabular-nums">
                        {formatIDR(prop.minPrice)}
                        <span className="font-normal text-nk-text-muted">{t("perMonth")}</span>
                      </p>
                      <p className="mt-0.5 inline-flex items-center justify-end gap-1 text-[11px] text-nk-text-muted tabular-nums">
                        <Star className="size-3 fill-nk-star text-nk-star" aria-hidden="true" />
                        <span>{prop.rating.toFixed(1)}</span>
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Localized architectural 404 wayfinding page rendered for missing or unmatched routes. */
export default function NotFoundContent({
  messages,
  messagesByLocale,
}: {
  messages?: Messages;
  messagesByLocale?: Record<LocaleKey, Messages>;
}) {
  const pathname = useNextPathname();
  const locale: LocaleKey = pathname?.startsWith("/en") ? "en" : "id";
  const resolvedMessages = messagesByLocale ? messagesByLocale[locale] : (messages ?? {});

  return (
    <NextIntlClientProvider messages={resolvedMessages} locale={locale}>
      <NotFoundInner />
    </NextIntlClientProvider>
  );
}
