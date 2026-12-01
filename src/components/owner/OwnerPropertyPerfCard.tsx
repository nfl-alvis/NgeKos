"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Award, ChevronDown, ChevronUp, Ellipsis, Star } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusBadge } from "@/components/StatusBadge";
import { Link } from "@/i18n/navigation";
import { getKosImage } from "@/lib/kosImages";
import { formatIDR } from "@/lib/utils";

export interface PropertyPerfRow {
  property: {
    id: string;
    slug: string;
    name: string;
    city: string;
    verified?: boolean;
    rating: number;
    reviewCount: number;
    imageSeed?: string;
  };
  rooms: number;
  occ: number;
  pct: number;
  monthly: number;
  tenantCount: number;
}

const DEFAULT_VISIBLE_ROWS = 6;

/** Full-width property performance table (desktop) and card stack (mobile) with collapsible row cap. */
export default function OwnerPropertyPerfCard({
  rows,
  bestPropertySlug,
}: {
  rows: PropertyPerfRow[];
  bestPropertySlug?: string;
}) {
  const t = useTranslations("owner");
  const router = useRouter();
  const locale = useLocale();
  const isEn = locale === "en";
  const [showAll, setShowAll] = useState(false);

  const sortedRows = [...rows].sort((a, b) => {
    if (b.monthly !== a.monthly) return b.monthly - a.monthly;
    return b.pct - a.pct;
  });

  const visibleRows = showAll ? sortedRows : sortedRows.slice(0, DEFAULT_VISIBLE_ROWS);
  const canExpand = sortedRows.length > DEFAULT_VISIBLE_ROWS;
  const bestRow = bestPropertySlug
    ? sortedRows.find((r) => r.property.slug === bestPropertySlug)
    : sortedRows[0];

  return (
    <div className="rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
      <div className="flex flex-col gap-3 border-b border-nk-border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-nk-text">{t("perfTitle")}</h2>
          <p className="text-xs text-nk-text-muted">
            {isEn
              ? "Occupancy, monthly run-rate, and rating across your active portfolio"
              : "Okupansi, estimasi sewa bulanan, dan rating seluruh properti Anda"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {bestRow && bestRow.property.rating > 0 && (
            <Link
              href={`/owner/properties/${bestRow.property.slug}`}
              className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#EAD9A8] bg-[#FBF3DC]/70 px-3 py-1 text-xs text-[#8A6A1F] transition-colors hover:bg-[#FBF3DC]"
            >
              <Award className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="flex items-center gap-1 truncate max-w-[260px] sm:max-w-[360px]">
                <span className="shrink-0 opacity-85">{t("topPerformer")}:</span>
                <span className="truncate font-semibold">{bestRow.property.name}</span>
              </span>
            </Link>
          )}
          <Link
            href="/owner/properties"
            className="text-xs font-medium text-nk-accent underline underline-offset-4 hover:text-nk-accent-dark"
          >
            {t("seeAll")}
          </Link>
        </div>
      </div>

      {/* Desktop 6-column table (full width, no clipping) */}
      <div className="hidden lg:block overflow-x-auto">
        <Table className="w-full text-sm">
          <TableHeader>
            <TableRow className="border-b border-nk-border text-left text-xs text-nk-text-muted">
              <TableHead className="px-5 py-3 font-semibold">{t("perfColProperty")}</TableHead>
              <TableHead className="px-4 py-3 font-semibold">{t("perfColTenants")}</TableHead>
              <TableHead className="px-4 py-3 font-semibold">{t("perfColOccupancy")}</TableHead>
              <TableHead className="px-4 py-3 font-semibold">{t("perfColRevenue")}</TableHead>
              <TableHead className="px-4 py-3 font-semibold">{t("perfColRating")}</TableHead>
              <TableHead className="w-12 px-4 py-3 text-right">
                <span className="sr-only">{t("perfColAction")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-xs text-nk-text-muted">
                  {isEn ? "No properties registered yet." : "Belum ada properti terdaftar."}
                </TableCell>
              </TableRow>
            ) : (
              visibleRows.map((r) => (
                <TableRow
                  key={r.property.slug}
                  className="border-b border-[#F1EFE9] transition-colors hover:bg-nk-warm/30 last:border-b-0"
                >
                  <TableCell className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="relative size-9 shrink-0 overflow-hidden rounded-lg border border-nk-border">
                        <Image
                          src={getKosImage(r.property.slug || r.property.imageSeed, "main")}
                          alt={r.property.name}
                          fill
                          sizes="36px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <Link
                          href={`/owner/properties/${r.property.slug}`}
                          className="block truncate font-semibold text-nk-text hover:underline text-xs"
                        >
                          {r.property.name}
                        </Link>
                        <p className="truncate text-[11px] text-nk-text-muted">
                          {r.property.city}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3.5 tabular-nums text-xs text-nk-text">
                    {r.tenantCount}
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    {r.rooms > 0 ? (
                      <div className="flex items-center gap-2.5">
                        <Progress
                          value={r.pct}
                          className="h-1.5 w-24 bg-nk-section [&>div]:bg-[#2F6B3C]"
                        />
                        <span className="text-xs font-semibold tabular-nums text-nk-text">
                          {r.pct}%
                        </span>
                        <span className="text-[11px] text-nk-text-muted tabular-nums">
                          ({r.occ}/{r.rooms})
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-nk-text-muted">{t("perfNoRooms")}</span>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3.5 whitespace-nowrap text-xs font-semibold tabular-nums text-nk-text">
                    {r.monthly > 0 ? `${formatIDR(r.monthly)}${t("perMonth")}` : "-"}
                  </TableCell>
                  <TableCell className="px-4 py-3.5">
                    {r.property.rating > 0 ? (
                      <span className="flex items-center gap-1 whitespace-nowrap text-xs tabular-nums text-nk-text font-medium">
                        <Star className="size-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                        <span>{r.property.rating.toFixed(1)}</span>
                        <span className="text-[11px] text-nk-text-muted">
                          ({r.property.reviewCount})
                        </span>
                      </span>
                    ) : (
                      <StatusBadge color="gray">{t("perfNoRating")}</StatusBadge>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3.5 text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        aria-label={t("perfColAction")}
                        className="inline-flex size-7 items-center justify-center rounded-lg text-nk-text-muted transition-colors hover:bg-nk-warm hover:text-nk-text focus-visible:outline-2 focus-visible:outline-nk-accent cursor-pointer"
                      >
                        <Ellipsis className="size-4" aria-hidden="true" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => router.push(`/owner/properties/${r.property.slug}`)}
                        >
                          {t("perfViewDetail")}
                        </DropdownMenuItem>
                        {r.property.verified && (
                          <DropdownMenuItem
                            onClick={() => router.push(`/kost/${r.property.slug}`)}
                          >
                            {t("perfViewPublic")}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => router.push("/owner/bookings")}>
                          {t("perfManageBookings")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Mobile card list (clean 390px presentation without clipped columns) */}
      <div className="divide-y divide-[#F1EFE9] lg:hidden">
        {visibleRows.length === 0 ? (
          <p className="py-8 text-center text-xs text-nk-text-muted">
            {isEn ? "No properties registered yet." : "Belum ada properti terdaftar."}
          </p>
        ) : (
          visibleRows.map((r) => (
            <div key={r.property.slug} className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-nk-border">
                    <Image
                      src={getKosImage(r.property.slug || r.property.imageSeed, "main")}
                      alt={r.property.name}
                      fill
                      sizes="40px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/owner/properties/${r.property.slug}`}
                      className="block truncate text-sm font-semibold text-nk-text hover:underline"
                    >
                      {r.property.name}
                    </Link>
                    <p className="truncate text-xs text-nk-text-muted">
                      {r.property.city} · {r.tenantCount} {t("perfColTenants").toLowerCase()}
                    </p>
                  </div>
                </div>
                {r.property.rating > 0 && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium tabular-nums text-nk-text">
                    <Star className="size-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                    {r.property.rating.toFixed(1)}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 text-xs">
                <div className="flex flex-1 items-center gap-2 min-w-0">
                  <Progress
                    value={r.pct}
                    className="h-1.5 flex-1 max-w-28 bg-nk-section [&>div]:bg-[#2F6B3C]"
                  />
                  <span className="font-semibold tabular-nums text-nk-text">{r.pct}%</span>
                </div>
                <span className="shrink-0 font-semibold tabular-nums text-nk-text">
                  {r.monthly > 0 ? `${formatIDR(r.monthly)}${t("perMonth")}` : "-"}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {canExpand && (
        <div className="flex justify-center border-t border-[#F1EFE9] px-5 py-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowAll((prev) => !prev)}
            className="text-xs text-nk-text-muted hover:text-nk-text"
          >
            {showAll ? (
              <>
                <ChevronUp className="size-3.5" aria-hidden="true" />
                <span>{isEn ? "Show fewer properties" : "Ringkas daftar"}</span>
              </>
            ) : (
              <>
                <ChevronDown className="size-3.5" aria-hidden="true" />
                <span>
                  {isEn
                    ? `Show all ${sortedRows.length} properties`
                    : `Tampilkan semua ${sortedRows.length} properti`}
                </span>
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
