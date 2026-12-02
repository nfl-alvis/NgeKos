"use client";

import { useState, type FormEvent } from "react";
import { Loader2, LocateFixed, Navigation, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { buildExploreQuery, type ExploreFilterState } from "@/lib/explore-query";
import { clearUserLocation, requestUserLocation, useUserLocation } from "@/lib/userLocationClient";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface KostExploreSearchBarProps {
  state: ExploreFilterState;
}

/** Inline search + live GPS proximity bar for `/[locale]/kost` that preserves active sidebar filters. */
export default function KostExploreSearchBar({ state }: KostExploreSearchBarProps) {
  const t = useTranslations("list");
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState(state.q ?? "");
  const locationStore = useUserLocation();

  const hasActiveCoords = Boolean(state.lat && state.lon);
  const isLocating = locationStore.status === "locating";

  function applyQuery(next: Partial<ExploreFilterState>) {
    const built = buildExploreQuery(state, next);
    router.replace({ pathname, query: built });
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    applyQuery({ q: query });
  }

  function handleClearSearch() {
    setQuery("");
    applyQuery({ q: "" });
  }

  async function handleUseMyLocation() {
    const loc = await requestUserLocation();
    if (!loc) {
      toast.error(t("locationDenied"));
      return;
    }
    applyQuery({
      lat: String(loc.lat),
      lon: String(loc.lon),
      sort: "distance-asc",
    });
  }

  function handleClearLocation() {
    clearUserLocation();
    applyQuery({
      lat: "",
      lon: "",
      sort: state.sort === "distance-asc" ? "rating" : state.sort,
    });
  }

  return (
    <div className="mt-7 w-full max-w-2xl">
      <form
        role="search"
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 rounded-xl border border-nk-border bg-nk-surface p-1.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] transition-colors focus-within:border-nk-accent sm:flex-row sm:items-center"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-1.5">
          <Search className="size-4 shrink-0 text-nk-text-muted" aria-hidden="true" />
          <label htmlFor="explore-kost-search" className="sr-only">
            {t("searchPlaceholder")}
          </label>
          <input
            id="explore-kost-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="w-full min-w-0 bg-transparent text-sm text-nk-text placeholder:text-nk-text-muted/80 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label={t("clearSearch")}
              className="shrink-0 rounded-md p-1 text-nk-text-muted transition-colors hover:bg-nk-warm hover:text-nk-text"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:border-l sm:border-nk-border sm:pl-2">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={isLocating}
            className={cn(
              "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors sm:flex-initial",
              hasActiveCoords
                ? "border-nk-accent/40 bg-nk-warm text-nk-accent"
                : "border-nk-border bg-nk-bg text-nk-text-muted hover:border-nk-accent hover:text-nk-text",
            )}
          >
            {isLocating ? (
              <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : hasActiveCoords ? (
              <Navigation className="size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <LocateFixed className="size-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isLocating ? t("locating") : hasActiveCoords ? t("locationActive") : t("useMyLocation")}
            </span>
          </button>

          <button
            type="submit"
            className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg bg-nk-accent px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            {t("searchButton")}
          </button>
        </div>
      </form>

      {hasActiveCoords && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-nk-text-muted">
          <span className="inline-flex items-center gap-1.5 text-nk-text">
            <Navigation className="size-3 text-nk-accent" aria-hidden="true" />
            <span>{t("locationActiveDetail")}</span>
          </span>
          <button
            type="button"
            onClick={handleClearLocation}
            className="cursor-pointer font-medium text-nk-accent underline underline-offset-4 hover:opacity-80"
          >
            {t("clearLocation")}
          </button>
        </div>
      )}
    </div>
  );
}
