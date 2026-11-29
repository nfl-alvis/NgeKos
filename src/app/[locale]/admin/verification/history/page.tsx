"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertCircle,
  ArrowUpRight,
  Download,
  Inbox,
  RefreshCw,
  Search,
} from "lucide-react";
import AdminPageShell from "@/components/admin/AdminPageShell";
import { StatusBadge } from "@/components/StatusBadge";
import VerificationDetailDialog from "@/components/VerificationDetailDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AdminReviewEntry } from "@/lib/data/types";
import { formatReviewDate, useAdminReviewData } from "@/lib/adminReviewStore";
import { getKosImage } from "@/lib/kosImages";
import { formatIDR } from "@/lib/utils";

interface VerificationApiRow {
  id: string;
  submittedAt: string | Date;
  decidedAt?: string | Date | null;
  decision?: "APPROVED" | "REJECTED" | string | null;
  rejectionReason?: string | null;
  decidedBy?: {
    id?: string;
    fullName?: string | null;
    email?: string | null;
  } | null;
  property?: {
    id?: string;
    name?: string | null;
    slug?: string | null;
    city?: string | null;
    district?: string | null;
    address?: string | null;
    gender?: string | null;
    status?: string | null;
    minMonthlyPrice?: number | string | null;
    depositAmount?: number | string | null;
    distanceToCampusM?: number | null;
    maxRooms?: number | null;
    owner?: {
      fullName?: string | null;
      email?: string | null;
      createdAt?: string | Date | null;
    } | null;
    roomTypes?: Array<{
      name?: string | null;
      pricePerMonth?: number | string | null;
      total?: number | null;
    }>;
    images?: Array<{ url?: string | null }>;
  } | null;
}

type DecisionFilter = "all" | "approved" | "rejected";

function toIsoDate(value?: string | Date | null): string {
  if (!value) return "";
  if (typeof value === "string") return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function getInitials(name?: string | null): string {
  const clean = (name || "A").replace(/\(.*?\)/g, "").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase() || "A";
}

function resolveCoverThumb(entry: AdminReviewEntry): string {
  const uploaded = entry.images?.find(
    (u) =>
      Boolean(u) &&
      !u.includes("/storage/v1/object/public/property-images/defaults/"),
  );
  return uploaded || getKosImage(entry.propertySlug || entry.propertyName, "main");
}

function formatTurnaround(
  submittedAt: string,
  decidedAt: string | undefined,
  locale: string,
): string | null {
  if (!decidedAt) return null;
  const start = new Date(submittedAt).getTime();
  const end = new Date(decidedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  const hours = Math.round((end - start) / 3_600_000);
  if (hours < 1) return locale === "id" ? "< 1 jam" : "< 1h";
  if (hours < 24) return locale === "id" ? `${hours} jam` : `${hours}h`;
  const days = Math.round(hours / 24);
  return locale === "id" ? `${days} hari` : `${days}d`;
}

function mapApiRow(row: VerificationApiRow): AdminReviewEntry {
  const p = row.property;
  const roomTypes = Array.isArray(p?.roomTypes)
    ? p.roomTypes.map((rt) => ({
        name: rt.name || "Standard",
        pricePerMonth: Number(rt.pricePerMonth || 0),
        total: typeof rt.total === "number" ? rt.total : undefined,
      }))
    : [];
  const countedRooms = roomTypes.reduce(
    (acc, rt) => acc + (rt.total || 0),
    0,
  );
  const roomCount =
    countedRooms > 0
      ? countedRooms
      : typeof p?.maxRooms === "number" && p.maxRooms > 0
        ? p.maxRooms
        : roomTypes.length;

  return {
    id: row.id,
    propertyId: p?.id || "",
    propertyName: p?.name || "Kost",
    propertySlug: p?.slug || "",
    city: p?.city || "",
    district: p?.district || "",
    address: p?.address || "",
    gender: p?.gender || "",
    roomCount,
    roomTypes,
    minPrice: Number(p?.minMonthlyPrice || 0),
    depositAmount:
      p?.depositAmount != null ? Number(p.depositAmount) : null,
    distanceToCampusM: p?.distanceToCampusM ?? null,
    isVerified: p?.status === "VERIFIED",
    images: Array.isArray(p?.images)
      ? p.images.map((img) => img.url || "").filter(Boolean)
      : [],
    ownerName: p?.owner?.fullName || (p?.owner?.email ?? "Owner"),
    ownerEmail: p?.owner?.email || "—",
    ownerJoinedAt: toIsoDate(p?.owner?.createdAt),
    submittedAt: toIsoDate(row.submittedAt),
    decidedAt: row.decidedAt ? toIsoDate(row.decidedAt) : undefined,
    decision:
      row.decision?.toLowerCase() === "rejected" ? "rejected" : "approved",
    decidedBy: row.decidedBy?.fullName || "Admin",
    decidedByEmail: row.decidedBy?.email || undefined,
    rejectionReason: row.rejectionReason ?? undefined,
  };
}

function downloadHistoryCsv(rows: AdminReviewEntry[]) {
  const esc = (v: string | number | null | undefined) =>
    `"${String(v ?? "").replaceAll('"', '""')}"`;
  const header = [
    "Verification ID",
    "Property",
    "District",
    "City",
    "Owner",
    "Owner Email",
    "Submitted At",
    "Decided At",
    "Decision",
    "Reviewed By",
    "Rejection Reason",
  ].join(",");
  const lines = rows.map((h) =>
    [
      esc(h.id),
      esc(h.propertyName),
      esc(h.district || ""),
      esc(h.city),
      esc(h.ownerName),
      esc(h.ownerEmail),
      esc(h.submittedAt),
      esc(h.decidedAt || ""),
      esc(h.decision || ""),
      esc(h.decidedBy || ""),
      esc(h.rejectionReason || ""),
    ].join(","),
  );
  const blob = new Blob([[header, ...lines].join("\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ngekos-verification-history-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Log audit riwayat keputusan verifikasi properti kost admin. */
export default function AdminVerificationHistoryPage() {
  const t = useTranslations("admin.history");
  const locale = useLocale();
  const { history: localHistory } = useAdminReviewData();

  const [apiHistory, setApiHistory] = useState<AdminReviewEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState(false);
  const [filter, setFilter] = useState<DecisionFilter>("all");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<AdminReviewEntry | null>(null);

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    setFetchError(false);
    try {
      const res = await fetch("/api/admin/verifications?history=true");
      if (!res.ok) {
        setFetchError(true);
        return;
      }
      const json = (await res.json()) as { data?: VerificationApiRow[] };
      if (Array.isArray(json?.data)) {
        setApiHistory(json.data.map(mapApiRow));
      }
    } catch {
      setFetchError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/verifications?history=true")
      .then((res) => {
        if (!res.ok) throw new Error("fetch_failed");
        return res.json() as Promise<{ data?: VerificationApiRow[] }>;
      })
      .then((json) => {
        if (active && Array.isArray(json?.data)) {
          setApiHistory(json.data.map(mapApiRow));
        }
      })
      .catch(() => {
        if (active) setFetchError(true);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const history = useMemo(() => {
    const combined = [...apiHistory];
    const seen = new Set(apiHistory.map((h) => h.id));
    for (const item of localHistory) {
      if (!seen.has(item.id)) {
        combined.push(item);
      }
    }
    return combined.sort((a, b) =>
      (b.decidedAt || b.submittedAt).localeCompare(a.decidedAt || a.submittedAt),
    );
  }, [apiHistory, localHistory]);

  const approvedCount = useMemo(
    () => history.filter((h) => h.decision === "approved").length,
    [history],
  );
  const rejectedCount = useMemo(
    () => history.filter((h) => h.decision === "rejected").length,
    [history],
  );
  const approvalRate = useMemo(
    () =>
      history.length > 0
        ? Math.round((approvedCount / history.length) * 100)
        : 0,
    [approvedCount, history.length],
  );

  const avgTurnaroundLabel = useMemo(() => {
    const durations: number[] = [];
    for (const item of history) {
      if (!item.decidedAt || !item.submittedAt) continue;
      const ms =
        new Date(item.decidedAt).getTime() - new Date(item.submittedAt).getTime();
      if (!Number.isNaN(ms) && ms >= 0) durations.push(ms);
    }
    if (durations.length === 0) return "—";
    const avgHours = Math.round(
      durations.reduce((a, v) => a + v, 0) / durations.length / 3_600_000,
    );
    if (avgHours < 1) return locale === "id" ? "< 1 jam" : "< 1h";
    if (avgHours < 24) return locale === "id" ? `${avgHours} jam` : `${avgHours}h`;
    const days = Math.round(avgHours / 24);
    return locale === "id" ? `${days} hari` : `${days}d`;
  }, [history, locale]);

  const latestDecisionDate = useMemo(() => {
    const first = history[0];
    return first?.decidedAt ? formatReviewDate(first.decidedAt, locale) : null;
  }, [history, locale]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history
      .filter((h) => (filter === "all" ? true : h.decision === filter))
      .filter((h) => {
        if (!q) return true;
        return [
          h.propertyName,
          h.district || "",
          h.city,
          h.ownerName,
          h.ownerEmail,
          h.decidedBy || "",
          h.id,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [history, filter, search]);

  const filterTabs: { id: DecisionFilter; label: string; count: number }[] = [
    { id: "all", label: t("filterAll"), count: history.length },
    { id: "approved", label: t("filterApproved"), count: approvedCount },
    { id: "rejected", label: t("filterRejected"), count: rejectedCount },
  ];

  if (isLoading) {
    return (
      <AdminPageShell
        title={t("title")}
        badge={<Skeleton className="h-5 w-24 rounded-full" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-8 w-32 rounded-lg" />
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>
        }
      >
        <div aria-busy="true" className="space-y-8">
          {/* 4-card verification audit summary skeleton */}
          <Card className="grid grid-cols-1 divide-y divide-nk-border overflow-hidden sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2.5 px-5 py-4">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-3 w-36" />
              </div>
            ))}
          </Card>

          {/* Decision Log full-card skeleton */}
          <Card>
            <CardHeader className="flex flex-col gap-4 border-b border-nk-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-3.5 w-72 max-w-full" />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Skeleton className="h-9 w-full sm:w-64" />
                <Skeleton className="h-9 w-56" />
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-nk-border p-0">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-10 w-14 shrink-0" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-44" />
                      <Skeleton className="h-3 w-32" />
                    </div>
                  </div>
                  <div className="hidden space-y-1.5 md:block">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                  <Skeleton className="hidden h-4 w-24 sm:block" />
                  <Skeleton className="h-6 w-20 rounded-full" />
                  <Skeleton className="h-8 w-24" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </AdminPageShell>
    );
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        !isLoading && history.length > 0 ? (
          <StatusBadge color="gray" className="tabular-nums">
            {t("badgeReviewed", { count: history.length })}
          </StatusBadge>
        ) : null
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" href="/admin/verification">
            {t("reviewQueueLink")}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadHistoryCsv(filtered)}
            disabled={filtered.length === 0}
          >
            <Download className="size-3.5" aria-hidden="true" />
            {t("exportCsv")}
          </Button>
        </div>
      }
    >
      {/* Unified hairline-divided verification audit summary */}
      <section
        aria-label={t("title")}
        className="mb-8 grid grid-cols-1 divide-y divide-nk-border overflow-hidden rounded-lg border border-nk-border bg-nk-surface sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statTotal")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {isLoading ? "—" : history.length}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {latestDecisionDate
              ? t("statTotalLatest", { date: latestDecisionDate })
              : t("statTotalNote")}
          </p>
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-nk-text-muted">
              {t("statApproved")}
            </p>
            {!isLoading && approvedCount > 0 && (
              <span
                className="size-2 rounded-full bg-[#2F6B3C]"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {isLoading ? "—" : approvedCount}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {t("statApprovedRate", { rate: approvalRate })}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statRejected")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {isLoading ? "—" : rejectedCount}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {t("statRejectedNote", { count: rejectedCount })}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statTurnaround")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {isLoading ? "—" : avgTurnaroundLabel}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted">
            {t("statTurnaroundNote")}
          </p>
        </div>
      </section>

      {/* Primary verification decision ledger */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
        <div className="flex flex-col gap-4 border-b border-nk-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-nk-text">
              {t("logTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-nk-text-muted">
              {t("logSubtitle")}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-nk-text-muted"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("searchPlaceholder")}
                aria-label={t("searchPlaceholder")}
                className="h-9 w-full pl-9 sm:w-64"
              />
            </div>

            <div
              role="tablist"
              aria-label={t("colStatus")}
              className="inline-flex overflow-x-auto rounded-lg border border-nk-border bg-nk-warm p-1"
            >
              {filterTabs.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors tabular-nums ${
                      active
                        ? "bg-nk-surface text-nk-text shadow-xs ring-1 ring-nk-border"
                        : "text-nk-text-muted hover:text-nk-text"
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {fetchError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EBC4C0] bg-[#FAEAE8] px-5 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {t("errorTitle")}
            </span>
            <Button variant="outline" size="sm" onClick={loadHistory}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              {t("retryBtn")}
            </Button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Inbox
              className="mx-auto mb-2.5 size-6 text-nk-text-muted"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-nk-text">
              {history.length === 0 ? t("emptyNoData") : t("empty")}
            </p>
            {history.length > 0 && (
              <p className="mt-1 text-xs text-nk-text-muted">
                {t("emptySubtitle")}
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Mobile & tablet cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {filtered.map((h) => {
                const turnaround = formatTurnaround(
                  h.submittedAt,
                  h.decidedAt,
                  locale,
                );
                const loc = [h.district, h.city].filter(Boolean).join(", ");
                return (
                  <article
                    key={`${h.id}-${h.decidedAt ?? "x"}`}
                    className="space-y-3 px-4 py-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveCoverThumb(h)}
                          alt={h.propertyName}
                          width={52}
                          height={40}
                          onError={(e) => {
                            const fallback = getKosImage(
                              h.propertySlug || h.propertyName,
                              "main",
                            );
                            if (
                              e.currentTarget.src !==
                              window.location.origin + fallback
                            ) {
                              e.currentTarget.src = fallback;
                            }
                          }}
                          className="h-10 w-13 shrink-0 rounded-md object-cover ring-1 ring-nk-border"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-nk-text">
                            {h.propertyName}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {loc || "—"}
                          </p>
                        </div>
                      </div>
                      <StatusBadge
                        color={h.decision === "approved" ? "green" : "red"}
                      >
                        {h.decision === "approved"
                          ? t("statusApproved")
                          : t("statusRejected")}
                      </StatusBadge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="text-nk-text-muted">{t("colOwner")}</p>
                        <p className="truncate font-medium text-nk-text">
                          {h.ownerName}
                        </p>
                      </div>
                      <div className="min-w-0 text-right tabular-nums">
                        <p className="text-nk-text-muted">{t("colDecided")}</p>
                        <p className="font-medium text-nk-text">
                          {h.decidedAt
                            ? formatReviewDate(h.decidedAt, locale)
                            : "—"}
                          {turnaround ? ` · ${turnaround}` : ""}
                        </p>
                      </div>
                    </div>

                    {h.decision === "rejected" && h.rejectionReason && (
                      <p className="line-clamp-2 rounded-md border border-[#EBC4C0] bg-[#FAEAE8] px-2.5 py-1.5 text-xs text-[#9C3B32]">
                        {h.rejectionReason}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2 text-xs text-nk-text-muted">
                        <span
                          aria-hidden="true"
                          className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-nk-border bg-nk-warm text-xs font-medium text-nk-text"
                        >
                          {getInitials(h.decidedBy)}
                        </span>
                        <span className="truncate">{h.decidedBy || "Admin"}</span>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDetail(h)}
                      >
                        {t("viewDetail")}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop audit ledger table (lg+) */}
            <div className="hidden min-w-0 lg:block">
              <Table className="w-full table-fixed text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border bg-nk-bg/60 text-xs text-nk-text-muted hover:bg-transparent">
                    <TableHead className="w-[30%] px-4 py-3 font-medium">
                      {t("colProperty")}
                    </TableHead>
                    <TableHead className="w-[18%] px-3 py-3 font-medium">
                      {t("colOwner")}
                    </TableHead>
                    <TableHead className="w-[16%] px-3 py-3 font-medium">
                      {t("colTimeline")}
                    </TableHead>
                    <TableHead className="w-[10%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[16%] px-3 py-3 font-medium">
                      {t("colBy")}
                    </TableHead>
                    <TableHead className="w-[10%] px-4 py-3 text-right font-medium whitespace-nowrap">
                      {t("colAction")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((h) => {
                    const turnaround = formatTurnaround(
                      h.submittedAt,
                      h.decidedAt,
                      locale,
                    );
                    const loc = [h.district, h.city].filter(Boolean).join(", ");
                    const priceNote =
                      h.minPrice && h.minPrice > 0
                        ? h.roomCount && h.roomCount > 0
                          ? t("roomsFrom", {
                              count: h.roomCount,
                              price: formatIDR(h.minPrice),
                            })
                          : t("fromPrice", { price: formatIDR(h.minPrice) })
                        : null;

                    return (
                      <TableRow
                        key={`${h.id}-${h.decidedAt ?? "x"}`}
                        className="border-b border-nk-border last:border-b-0 hover:bg-nk-warm/40"
                      >
                        <TableCell className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={resolveCoverThumb(h)}
                              alt={h.propertyName}
                              width={52}
                              height={40}
                              onError={(e) => {
                                const fallback = getKosImage(
                                  h.propertySlug || h.propertyName,
                                  "main",
                                );
                                if (
                                  e.currentTarget.src !==
                                  window.location.origin + fallback
                                ) {
                                  e.currentTarget.src = fallback;
                                }
                              }}
                              className="h-10 w-13 shrink-0 rounded-md object-cover ring-1 ring-nk-border"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-nk-text">
                                {h.propertyName}
                              </p>
                              <p className="truncate text-xs text-nk-text-muted">
                                {[loc, priceNote].filter(Boolean).join(" · ") ||
                                  "—"}
                              </p>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3.5">
                          <p className="truncate font-medium text-nk-text">
                            {h.ownerName}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {h.ownerEmail}
                          </p>
                        </TableCell>

                        <TableCell className="px-3 py-3.5 tabular-nums">
                          <p className="truncate font-medium text-nk-text">
                            {h.decidedAt
                              ? formatReviewDate(h.decidedAt, locale)
                              : "—"}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {t("submittedNote", {
                              date: formatReviewDate(h.submittedAt, locale),
                            })}
                            {turnaround ? ` · ${turnaround}` : ""}
                          </p>
                        </TableCell>

                        <TableCell className="px-3 py-3.5">
                          <div className="space-y-1">
                            <StatusBadge
                              color={h.decision === "approved" ? "green" : "red"}
                            >
                              {h.decision === "approved"
                                ? t("statusApproved")
                                : t("statusRejected")}
                            </StatusBadge>
                            {h.decision === "rejected" && h.rejectionReason && (
                              <p className="truncate text-xs text-[#9C3B32]">
                                {h.rejectionReason}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-nk-border bg-nk-warm text-xs font-medium text-nk-text"
                            >
                              {getInitials(h.decidedBy)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-nk-text">
                                {h.decidedBy || "Admin"}
                              </p>
                              {h.decidedByEmail && (
                                <p className="truncate text-xs text-nk-text-muted">
                                  {h.decidedByEmail}
                                </p>
                              )}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-right whitespace-nowrap">
                          <Button
                            variant="outline"
                            size="sm"
                            className="whitespace-nowrap"
                            onClick={() => setDetail(h)}
                          >
                            {t("viewDetail")}
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>

      {/* Verification detail & outcome modal */}
      <VerificationDetailDialog
        key={detail?.id ?? "none"}
        entry={detail}
        mode="detail"
        onOpenChange={(o) => !o && setDetail(null)}
      />
    </AdminPageShell>
  );
}
