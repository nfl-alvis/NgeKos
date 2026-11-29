"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
} from "lucide-react";
import AdminPageShell from "@/components/admin/AdminPageShell";
import { StatusBadge } from "@/components/StatusBadge";
import VerificationDetailDialog from "@/components/VerificationDetailDialog";
import { useSession } from "@/components/SessionProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { toast } from "@/hooks/use-toast";
import { formatReviewDate, useAdminReviewData } from "@/lib/adminReviewStore";
import type { AdminReviewEntry } from "@/lib/data/types";
import { getKosImage } from "@/lib/kosImages";
import { cn, formatIDR } from "@/lib/utils";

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

type QueueRow = AdminReviewEntry & { waitDays: number };

function toIsoString(val?: string | Date | null): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

function resolveCoverThumb(entry: AdminReviewEntry): string {
  const uploaded = entry.images?.find(
    (u) =>
      Boolean(u) &&
      !u.includes("/storage/v1/object/public/property-images/defaults/"),
  );
  return uploaded || getKosImage(entry.propertySlug || entry.propertyName, "main");
}

function mapApiRow(row: VerificationApiRow, nowMs: number): QueueRow {
  const p = row.property;
  const roomTypes = Array.isArray(p?.roomTypes)
    ? p.roomTypes.map((rt) => ({
        name: rt.name || "Standard",
        pricePerMonth: Number(rt.pricePerMonth || 0),
        total: typeof rt.total === "number" ? rt.total : undefined,
      }))
    : [];
  const countedRooms = roomTypes.reduce((acc, rt) => acc + (rt.total || 0), 0);
  const roomCount =
    countedRooms > 0
      ? countedRooms
      : typeof p?.maxRooms === "number" && p.maxRooms > 0
        ? p.maxRooms
        : roomTypes.length;

  const submittedIso = toIsoString(row.submittedAt) || new Date(nowMs).toISOString();
  const submittedMs = new Date(submittedIso).getTime();
  const waitDays = Number.isNaN(submittedMs)
    ? 0
    : Math.max(0, Math.floor((nowMs - submittedMs) / 86_400_000));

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
    depositAmount: p?.depositAmount != null ? Number(p.depositAmount) : null,
    distanceToCampusM: p?.distanceToCampusM ?? null,
    isVerified: p?.status === "VERIFIED",
    images: Array.isArray(p?.images)
      ? p.images.map((img) => img.url || "").filter(Boolean)
      : [],
    ownerName: p?.owner?.fullName || p?.owner?.email || "Owner",
    ownerEmail: p?.owner?.email || "—",
    ownerJoinedAt: toIsoString(p?.owner?.createdAt),
    submittedAt: submittedIso,
    decidedAt: row.decidedAt ? toIsoString(row.decidedAt) : undefined,
    decision:
      row.decision?.toLowerCase() === "rejected"
        ? "rejected"
        : row.decision
          ? "approved"
          : undefined,
    decidedBy: row.decidedBy?.fullName || "Admin",
    decidedByEmail: row.decidedBy?.email || undefined,
    rejectionReason: row.rejectionReason ?? undefined,
    waitDays,
  };
}

export default function AdminVerificationPage() {
  const t = useTranslations("admin.queue");
  const th = useTranslations("admin.history");
  const locale = useLocale();
  const { user, login } = useSession();
  const adminName = user?.name || "Admin";
  const { history: sessionHistory } = useAdminReviewData();

  const [queue, setQueue] = useState<QueueRow[]>([]);
  const [apiHistory, setApiHistory] = useState<QueueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [review, setReview] = useState<QueueRow | null>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"oldest" | "newest">("oldest");
  const [isSwitching, setIsSwitching] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const [qRes, hRes] = await Promise.all([
        fetch("/api/admin/verifications"),
        fetch("/api/admin/verifications?history=true"),
      ]);
      if (qRes.status === 401 || qRes.status === 403) {
        setAuthError("auth");
        return;
      }
      if (!qRes.ok) {
        setAuthError("server");
        return;
      }
      const nowMs = Date.now();
      const qJson = (await qRes.json()) as { data?: VerificationApiRow[] };
      if (Array.isArray(qJson?.data)) {
        setQueue(qJson.data.map((r) => mapApiRow(r, nowMs)));
      }
      if (hRes.ok) {
        const hJson = (await hRes.json()) as { data?: VerificationApiRow[] };
        if (Array.isArray(hJson?.data)) {
          setApiHistory(hJson.data.map((r) => mapApiRow(r, nowMs)));
        }
      }
    } catch {
      setAuthError("server");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/verifications"),
      fetch("/api/admin/verifications?history=true"),
    ])
      .then(async ([qRes, hRes]) => {
        if (!active) return;
        if (qRes.status === 401 || qRes.status === 403) {
          setAuthError("auth");
          return;
        }
        if (!qRes.ok) {
          setAuthError("server");
          return;
        }
        const nowMs = Date.now();
        const qJson = (await qRes.json()) as { data?: VerificationApiRow[] };
        if (active && Array.isArray(qJson?.data)) {
          setQueue(qJson.data.map((r) => mapApiRow(r, nowMs)));
        }
        if (hRes.ok) {
          const hJson = (await hRes.json()) as { data?: VerificationApiRow[] };
          if (active && Array.isArray(hJson?.data)) {
            setApiHistory(hJson.data.map((r) => mapApiRow(r, nowMs)));
          }
        }
      })
      .catch(() => {
        if (active) setAuthError("server");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const combinedHistory = useMemo(() => {
    const out: AdminReviewEntry[] = [...apiHistory];
    const seen = new Set(apiHistory.map((h) => h.id));
    for (const s of sessionHistory) {
      if (!seen.has(s.id)) out.push(s);
    }
    return out.sort((a, b) =>
      (b.decidedAt || b.submittedAt).localeCompare(a.decidedAt || a.submittedAt),
    );
  }, [apiHistory, sessionHistory]);

  const todayPrefix = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const decidedToday = useMemo(
    () =>
      combinedHistory.filter(
        (h) => (h.decidedAt ?? "").slice(0, 10) === todayPrefix,
      ).length,
    [combinedHistory, todayPrefix],
  );

  const oldestWait = useMemo(
    () => (queue.length > 0 ? Math.max(0, ...queue.map((p) => p.waitDays)) : 0),
    [queue],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rows = q
      ? queue.filter((p) =>
          [p.propertyName, p.district || "", p.city, p.ownerName, p.ownerEmail]
            .join(" ")
            .toLowerCase()
            .includes(q),
        )
      : [...queue];
    rows.sort((a, b) => {
      const cmp = a.submittedAt.localeCompare(b.submittedAt);
      return sort === "oldest" ? cmp : -cmp;
    });
    return rows;
  }, [queue, search, sort]);

  const decide = async (decision: "approved" | "rejected", reason?: string) => {
    if (!review) return;
    const current = review;
    try {
      const res = await fetch(`/api/admin/verifications/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision: decision === "approved" ? "APPROVED" : "REJECTED",
          ...(decision === "rejected"
            ? { reason: reason || t("defaultRejectReason") }
            : {}),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        toast.error(err?.error?.message || t("decidedErrorServer"));
        return;
      }

      const nowIso = new Date().toISOString();
      setQueue((prev) => prev.filter((p) => p.id !== current.id));
      setApiHistory((prev) => [
        {
          ...current,
          decision,
          decidedAt: nowIso,
          decidedBy: adminName,
          decidedByEmail: user?.email,
          rejectionReason: decision === "rejected" ? reason : undefined,
        },
        ...prev,
      ]);
      toast.success(
        t("decidedToast", {
          decision: t(
            decision === "approved" ? "decidedApproved" : "decidedRejected",
          ),
          name: current.propertyName,
        }),
      );
      setReview(null);
    } catch {
      toast.error(t("decidedErrorNetwork"));
    }
  };

  const roleDisplay = user?.role === "owner" ? t("roleOwner") : t("roleUser");

  if (loading) {
    return (
      <AdminPageShell
        title={t("title")}
        badge={<Skeleton className="h-5 w-24 rounded-full" />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-8 w-36 rounded-lg" />
            <Skeleton className="h-8 w-24 rounded-lg" />
          </div>
        }
      >
        <div aria-busy="true" className="space-y-8">
          {/* 4-card SLA summary skeleton */}
          <Card className="grid grid-cols-1 divide-y divide-nk-border overflow-hidden sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="space-y-2.5 px-5 py-4">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-7 w-16" />
                <Skeleton className="h-3 w-32" />
              </div>
            ))}
          </Card>

          {/* Pending Submissions full-card skeleton */}
          <Card>
            <CardHeader className="flex flex-col gap-4 border-b border-nk-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-3.5 w-80 max-w-full" />
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Skeleton className="h-9 w-full sm:w-64" />
                <Skeleton className="h-9 w-full sm:w-44" />
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-nk-border p-0">
              {[0, 1, 2].map((i) => (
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
                  <Skeleton className="hidden h-4 w-28 sm:block" />
                  <Skeleton className="hidden h-6 w-20 rounded-full md:block" />
                  <Skeleton className="h-8 w-20" />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Recent Decisions full-card skeleton */}
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-2 border-b border-nk-border px-5 py-4">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3.5 w-56 max-w-full" />
              </div>
              <Skeleton className="h-8 w-32" />
            </CardHeader>
            <CardContent className="divide-y divide-nk-border p-0">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-48" />
                  </div>
                  <Skeleton className="h-6 w-24 rounded-full" />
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
        !loading ? (
          <StatusBadge
            color={queue.length > 0 ? "yellow" : "gray"}
            className="tabular-nums"
          >
            {queue.length > 0
              ? t("pendingBadge", { count: queue.length })
              : t("badgeClear")}
          </StatusBadge>
        ) : null
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            href="/admin/verification/history"
          >
            {t("historyLink")}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw
              className={cn("size-3.5", loading && "animate-spin")}
              aria-hidden="true"
            />
            {t("refreshBtn")}
          </Button>
        </div>
      }
    >
      {/* Non-admin warning banner */}
      {(!user || user.role !== "admin" || authError === "auth") && (
        <div className="mb-6 rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 size-5 shrink-0 text-amber-700"
                aria-hidden="true"
              />
              <div>
                <h3 className="text-sm font-semibold text-amber-950">
                  {user && user.role !== "admin"
                    ? t("nonAdminRole", {
                        role: roleDisplay,
                        identity: user.email || user.name,
                      })
                    : t("nonAdminNeed")}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-amber-900">
                  {t("nonAdminDesc")}
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={isSwitching}
              onClick={async () => {
                setIsSwitching(true);
                try {
                  await login("admin@ngekost.id", "Password123!", "admin");
                  window.location.reload();
                } catch {
                  setIsSwitching(false);
                }
              }}
            >
              {isSwitching ? t("nonAdminSwitching") : t("nonAdminSwitch")}
            </Button>
          </div>
        </div>
      )}

      {authError === "server" && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {t("loadErrorServer")}
          </span>
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {t("retryBtn")}
          </Button>
        </div>
      )}

      {/* Unified hairline-divided verification SLA & throughput summary */}
      <section
        aria-label={t("title")}
        className="mb-8 grid grid-cols-1 divide-y divide-nk-border overflow-hidden rounded-lg border border-nk-border bg-nk-surface sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-nk-text-muted">
              {t("statWaiting")}
            </p>
            {!loading && queue.length > 0 && (
              <span
                className="size-2 rounded-full bg-[#8A6A1F]"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {loading ? "—" : queue.length}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {loading
              ? "—"
              : queue.length > 0
                ? t("oldestNote", { count: oldestWait })
                : t("badgeClear")}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statOldest")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {loading
              ? "—"
              : queue.length > 0
                ? t("daysUnit", { count: oldestWait })
                : "—"}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted">
            {queue.length > 0 ? t("statOldestNote") : t("statOldestClear")}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statDecidedToday")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {loading ? "—" : decidedToday}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted">
            {t("statDecidedTodayNote")}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statTotalReviewed")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {loading ? "—" : combinedHistory.length}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted">
            {t("statTotalReviewedNote")}
          </p>
        </div>
      </section>

      {/* Primary verification submission queue */}
      <section className="mb-8 min-w-0 overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
        <div className="flex flex-col gap-4 border-b border-nk-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-nk-text">
              {t("listTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-nk-text-muted">
              {t("listSubtitle")}
            </p>
          </div>

          {queue.length > 0 && (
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

              <Select
                value={sort}
                onValueChange={(v) => setSort(v as "oldest" | "newest")}
              >
                <SelectTrigger
                  className="h-9 w-full border-nk-border bg-nk-surface sm:w-44"
                  aria-label={t("sortLabel")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="oldest">{t("sortOldest")}</SelectItem>
                  <SelectItem value="newest">{t("sortNewest")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {queue.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <CheckCircle2
              className="mx-auto mb-2.5 size-6 text-[#2F6B3C]"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-nk-text">{t("empty")}</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-nk-text-muted">
              {t("emptySubtitle")}
            </p>
            <div className="mt-4">
              <Button
                variant="outline"
                size="sm"
                href="/admin/verification/history"
              >
                {t("viewHistory")}
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <p className="px-6 py-12 text-center text-sm text-nk-text-muted">
            {t("noSearch", { query: search })}
          </p>
        ) : (
          <>
            {/* Mobile & tablet cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {filtered.map((p) => {
                const loc = [p.district, p.city].filter(Boolean).join(", ");
                return (
                  <article key={p.id} className="space-y-3 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={resolveCoverThumb(p)}
                          alt={p.propertyName}
                          width={52}
                          height={40}
                          onError={(e) => {
                            const fallback = getKosImage(
                              p.propertySlug || p.propertyName,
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
                            {p.propertyName}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {loc || "—"}
                          </p>
                        </div>
                      </div>
                      <StatusBadge
                        color={
                          p.waitDays >= 5
                            ? "red"
                            : p.waitDays >= 2
                              ? "yellow"
                              : "gray"
                        }
                        className="shrink-0 tabular-nums"
                      >
                        <Clock className="mr-1 size-3" aria-hidden="true" />
                        {t("daysUnit", { count: p.waitDays })}
                      </StatusBadge>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-nk-text-muted">
                      <span className="truncate">{p.ownerName}</span>
                      <span className="shrink-0 tabular-nums">
                        {formatReviewDate(p.submittedAt, locale)}
                      </span>
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      className="w-full"
                      onClick={() => setReview(p)}
                    >
                      {t("review")}
                    </Button>
                  </article>
                );
              })}
            </div>

            {/* Desktop table (lg+) */}
            <div className="hidden min-w-0 lg:block">
              <Table className="w-full table-fixed text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border bg-nk-bg/60 text-xs text-nk-text-muted hover:bg-transparent">
                    <TableHead className="w-[34%] px-4 py-3 font-medium">
                      {t("colProperty")}
                    </TableHead>
                    <TableHead className="w-[22%] px-3 py-3 font-medium">
                      {t("colOwner")}
                    </TableHead>
                    <TableHead className="w-[16%] px-3 py-3 font-medium">
                      {t("colCity")}
                    </TableHead>
                    <TableHead className="w-[11%] px-3 py-3 font-medium">
                      {t("colDate")}
                    </TableHead>
                    <TableHead className="w-[9%] px-3 py-3 font-medium">
                      {t("colWaiting")}
                    </TableHead>
                    <TableHead className="w-[8%] px-4 py-3 text-right font-medium">
                      {t("colAction")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((p) => {
                    const priceNote =
                      p.minPrice && p.minPrice > 0
                        ? p.roomCount && p.roomCount > 0
                          ? t("roomsFrom", {
                              count: p.roomCount,
                              price: formatIDR(p.minPrice),
                            })
                          : t("fromPrice", { price: formatIDR(p.minPrice) })
                        : null;
                    return (
                      <TableRow
                        key={p.id}
                        className="border-b border-nk-border last:border-b-0 hover:bg-nk-warm/40"
                      >
                        <TableCell className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={resolveCoverThumb(p)}
                              alt={p.propertyName}
                              width={52}
                              height={40}
                              onError={(e) => {
                                const fallback = getKosImage(
                                  p.propertySlug || p.propertyName,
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
                                {p.propertyName}
                              </p>
                              <p className="truncate text-xs text-nk-text-muted">
                                {priceNote || "—"}
                              </p>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3.5">
                          <p className="truncate font-medium text-nk-text">
                            {p.ownerName}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {p.ownerEmail}
                          </p>
                        </TableCell>

                        <TableCell className="truncate px-3 py-3.5 text-nk-text-muted">
                          {[p.district, p.city].filter(Boolean).join(", ") ||
                            "—"}
                        </TableCell>

                        <TableCell className="px-3 py-3.5 whitespace-nowrap text-nk-text-muted tabular-nums">
                          {formatReviewDate(p.submittedAt, locale)}
                        </TableCell>

                        <TableCell className="px-3 py-3.5">
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  className={cn(
                                    "inline-flex cursor-default items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
                                    p.waitDays >= 5
                                      ? "bg-[#FAEAE8] text-[#9C3B32]"
                                      : p.waitDays >= 2
                                        ? "bg-[#FBF3DC] text-[#8A6A1F]"
                                        : "bg-nk-warm text-nk-text-muted",
                                  )}
                                >
                                  <Clock className="size-3" aria-hidden="true" />
                                  {t("daysUnit", { count: p.waitDays })}
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                {t("waitingTooltip", { days: p.waitDays })}
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-right whitespace-nowrap">
                          <Button
                            variant="primary"
                            size="sm"
                            className="whitespace-nowrap"
                            onClick={() => setReview(p)}
                          >
                            {t("review")}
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

      {/* Connected recent decisions context */}
      {!loading && combinedHistory.length > 0 && (
        <section className="min-w-0 overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-nk-border px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-nk-text">
                {t("recentTitle")}
              </h2>
              <p className="mt-0.5 text-xs text-nk-text-muted">
                {t("recentSubtitle")}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              href="/admin/verification/history"
            >
              {t("viewHistory")}
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
          <div className="divide-y divide-nk-border">
            {combinedHistory.slice(0, 4).map((h) => (
              <div
                key={`${h.id}-${h.decidedAt ?? "x"}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-nk-text">
                    {h.propertyName}
                  </p>
                  <p className="truncate text-xs text-nk-text-muted">
                    {[h.district, h.city].filter(Boolean).join(", ")} ·{" "}
                    {h.ownerName}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span className="text-nk-text-muted">
                    {h.decidedAt
                      ? formatReviewDate(h.decidedAt, locale)
                      : "—"}
                  </span>
                  <StatusBadge
                    color={h.decision === "approved" ? "green" : "red"}
                  >
                    {h.decision === "approved"
                      ? th("statusApproved")
                      : th("statusRejected")}
                  </StatusBadge>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Property eligibility inspection modal */}
      <VerificationDetailDialog
        key={review?.id ?? "none"}
        entry={review}
        mode="review"
        onOpenChange={(o) => !o && setReview(null)}
        onDecide={decide}
      />
    </AdminPageShell>
  );
}
