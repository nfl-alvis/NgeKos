"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Eye, EyeOff, Flag, MessageSquare, RefreshCw, Star } from "lucide-react";
import AdminPageShell, { useAdminToast } from "@/components/admin/AdminPageShell";
import {
  AdminDirectorySkeleton,
  AdminEmptyState,
  AdminFilterTabs,
  AdminGuardBanners,
  AdminKpiStrip,
  AdminSearchInput,
  AdminSurface,
} from "@/components/admin/AdminPrimitives";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { formatReviewDate } from "@/lib/adminReviewStore";
import { cn } from "@/lib/utils";

type ReviewFilter = "all" | "flagged" | "hidden";

interface AdminReviewRow {
  id: string;
  authorName: string;
  rating: number;
  propertyName: string;
  createdAt: string;
  flagged: boolean;
  body: string;
  status: "PUBLISHED" | "HIDDEN" | "FLAGGED";
}

interface ApiReviewDto {
  id: string;
  authorName?: string | null;
  rating?: number | null;
  propertyName?: string | null;
  createdAt?: string | null;
  flagged?: boolean | null;
  body?: string | null;
  status?: string | null;
}

async function fetchReviewsSnapshot(): Promise<
  { kind: "ok"; items: AdminReviewRow[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/reviews", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as { data?: ApiReviewDto[] };
    const raw = Array.isArray(json.data) ? json.data : [];
    const mapped: AdminReviewRow[] = raw.map((r) => ({
      id: r.id,
      authorName: r.authorName || "Tenant",
      rating: Number(r.rating || 0),
      propertyName: r.propertyName || "—",
      createdAt:
        typeof r.createdAt === "string" ? r.createdAt.slice(0, 10) : "",
      flagged: Boolean(r.flagged) || r.status === "FLAGGED",
      body: r.body || "",
      status:
        r.status === "HIDDEN"
          ? "HIDDEN"
          : r.status === "FLAGGED"
            ? "FLAGGED"
            : "PUBLISHED",
    }));
    return { kind: "ok", items: mapped };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminReviewsPage() {
  const t = useTranslations("admin.reviews");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();
  const { show } = useAdminToast();

  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [tab, setTab] = useState<ReviewFilter>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const applyOutcome = useCallback(
    (
      outcome:
        | { kind: "ok"; items: AdminReviewRow[] }
        | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setReviews(outcome.items);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setReviews([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadReviews = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchReviewsSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchReviewsSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const metrics = useMemo(() => {
    const flaggedCount = reviews.filter(
      (r) => r.flagged && r.status !== "HIDDEN",
    ).length;
    const hiddenCount = reviews.filter((r) => r.status === "HIDDEN").length;
    const visible = reviews.filter((r) => r.status !== "HIDDEN");
    const avg =
      visible.length > 0
        ? visible.reduce((sum, r) => sum + r.rating, 0) / visible.length
        : 0;
    return {
      total: reviews.length,
      flaggedCount,
      hiddenCount,
      avg: avg.toFixed(1),
    };
  }, [reviews]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reviews
      .filter((r) => {
        if (tab === "flagged") return r.flagged && r.status !== "HIDDEN";
        if (tab === "hidden") return r.status === "HIDDEN";
        return true;
      })
      .filter((r) => {
        if (!q) return true;
        return [r.authorName, r.propertyName, r.body]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [reviews, tab, search]);

  const handleToggleVisibility = async (
    review: AdminReviewRow,
    nextStatus: "HIDDEN" | "PUBLISHED",
  ) => {
    const prevStatus = review.status;
    setBusyId(review.id);
    setReviews((prev) =>
      prev.map((r) => (r.id === review.id ? { ...r, status: nextStatus } : r)),
    );

    try {
      const res = await fetch(`/api/admin/reviews/${review.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error("PATCH failed");

      show(nextStatus === "HIDDEN" ? t("toastHidden") : t("toastShown"));
    } catch {
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, status: prevStatus } : r)),
      );
      show(ts("updateError"), "error");
    } finally {
      setBusyId(null);
    }
  };

  if (isLoading) {
    return (
      <AdminDirectorySkeleton
        title={t("title")}
        kpis={3}
        rows={5}
        actionButtons={1}
      />
    );
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge
          color={metrics.flaggedCount > 0 ? "red" : "green"}
          className="tabular-nums"
        >
          {metrics.flaggedCount > 0
            ? t("badgeFlagged", { count: metrics.flaggedCount })
            : t("badgeClear")}
        </StatusBadge>
      }
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={reloadReviews}
          disabled={isLoading}
        >
          <RefreshCw
            className={cn("size-3.5", isLoading && "animate-spin")}
            aria-hidden="true"
          />
          {ts("refreshBtn")}
        </Button>
      }
    >
      <AdminGuardBanners authError={authError} onRetry={reloadReviews} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statFlagged"),
            value: metrics.flaggedCount,
            note: t("statFlaggedNote"),
            icon: Flag,
            tone: metrics.flaggedCount > 0 ? "red" : "neutral",
          },
          {
            label: t("statTotal"),
            value: metrics.total,
            note: t("statTotalNote", { hidden: metrics.hiddenCount }),
            icon: MessageSquare,
            tone: "terracotta",
          },
          {
            label: t("statAvg"),
            value: metrics.avg,
            note: t("statAvgNote"),
            icon: Star,
            tone: "amber",
          },
        ]}
      />

      <AdminSurface
        title={t("listTitle")}
        subtitle={t("listSubtitle")}
        icon={Star}
        toolbar={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <AdminSearchInput
              value={search}
              onChange={setSearch}
              placeholder={t("searchPlaceholder")}
            />
            <AdminFilterTabs
              ariaLabel={t("filterLabel")}
              value={tab}
              onChange={setTab}
              tabs={[
                { id: "all", label: t("filterAll"), count: metrics.total },
                {
                  id: "flagged",
                  label: t("filterFlagged"),
                  count: metrics.flaggedCount,
                },
                {
                  id: "hidden",
                  label: t("filterHidden"),
                  count: metrics.hiddenCount,
                },
              ]}
            />
          </div>
        }
      >
        {rows.length === 0 ? (
          <AdminEmptyState
            icon={Star}
            title={t("empty")}
            subtitle={ts("emptySubtitle")}
            onReset={
              search || tab !== "all"
                ? () => {
                    setSearch("");
                    setTab("all");
                  }
                : undefined
            }
          />
        ) : (
          <div className="divide-y divide-nk-border">
            {rows.map((r) => {
              const hidden = r.status === "HIDDEN";
              const isBusy = busyId === r.id;
              return (
                <article
                  key={r.id}
                  className={cn(
                    "flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between",
                    hidden && "bg-nk-warm/30 opacity-75",
                  )}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-nk-text">
                        {r.authorName}
                      </p>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-nk-text tabular-nums">
                        <Star
                          className="size-3.5 fill-[#B47D18] text-[#B47D18]"
                          aria-hidden="true"
                        />
                        {r.rating.toFixed(1)}
                      </span>
                      <span className="text-xs text-nk-text-muted">
                        {r.propertyName} ·{" "}
                        {r.createdAt
                          ? formatReviewDate(r.createdAt, locale)
                          : "—"}
                      </span>
                      {r.flagged && !hidden && (
                        <StatusBadge color="red">{t("flaggedBadge")}</StatusBadge>
                      )}
                      {hidden ? (
                        <StatusBadge color="gray">{t("hiddenBadge")}</StatusBadge>
                      ) : (
                        <StatusBadge color="green">
                          {t("publishedBadge")}
                        </StatusBadge>
                      )}
                    </div>

                    <p className="max-w-3xl text-sm leading-relaxed text-nk-text">
                      {r.body}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {hidden ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleToggleVisibility(r, "PUBLISHED")}
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
                        {t("actShow")}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={isBusy}
                        onClick={() => handleToggleVisibility(r, "HIDDEN")}
                      >
                        <EyeOff className="size-3.5" aria-hidden="true" />
                        {t("actHide")}
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </AdminSurface>
    </AdminPageShell>
  );
}
