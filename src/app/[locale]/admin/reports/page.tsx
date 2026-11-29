"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CheckCheck, Flag, RefreshCw, ShieldAlert, Users } from "lucide-react";
import AdminPageShell, {
  RowActions,
  useAdminToast,
} from "@/components/admin/AdminPageShell";
import {
  AdminDirectorySkeleton,
  AdminEmptyState,
  AdminFilterTabs,
  AdminGuardBanners,
  AdminKpiStrip,
  AdminSearchInput,
  AdminSurface,
} from "@/components/admin/AdminPrimitives";
import { StatusBadge, type StatusColor } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatReviewDate } from "@/lib/adminReviewStore";
import { cn } from "@/lib/utils";

type ReportCategory = "properti" | "pengguna" | "review" | "konten";
type ReportState = "OPEN" | "RESOLVED" | "DISMISSED";
type FilterTab = "all" | ReportState;

interface ApiReportRow {
  id: string;
  targetType: string;
  targetId: string;
  targetName?: string | null;
  targetSlug?: string | null;
  reason?: string | null;
  details?: string | null;
  status: string;
  createdAt: string;
  reporter?: { fullName?: string | null; email?: string | null } | null;
}

interface ReportRow {
  id: string;
  category: ReportCategory;
  target: string;
  reason: string;
  reporter: string;
  createdAt: string;
  status: ReportState;
}

const CATEGORY_COLOR: Record<ReportCategory, StatusColor> = {
  properti: "blue",
  pengguna: "yellow",
  review: "gray",
  konten: "gray",
};

const STATE_COLOR: Record<ReportState, StatusColor> = {
  OPEN: "yellow",
  RESOLVED: "green",
  DISMISSED: "gray",
};

function mapCategory(targetType: string): ReportCategory {
  if (targetType === "PROPERTY") return "properti";
  if (targetType === "USER") return "pengguna";
  if (targetType === "REVIEW") return "review";
  return "konten";
}

function mapState(raw: string): ReportState {
  if (raw === "RESOLVED") return "RESOLVED";
  if (raw === "DISMISSED") return "DISMISSED";
  return "OPEN";
}

async function fetchReportsSnapshot(): Promise<
  { kind: "ok"; items: ReportRow[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/reports", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as { data?: ApiReportRow[] };
    const raw = Array.isArray(json.data) ? json.data : [];
    const mapped: ReportRow[] = raw.map((r) => ({
      id: r.id,
      category: mapCategory(r.targetType),
      target: r.targetName || r.targetSlug || r.targetId,
      reason: r.reason || "—",
      reporter: r.reporter?.fullName || r.reporter?.email || "—",
      createdAt:
        typeof r.createdAt === "string" ? r.createdAt.slice(0, 10) : "",
      status: mapState(r.status),
    }));
    return { kind: "ok", items: mapped };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminReportsPage() {
  const t = useTranslations("admin.reports");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();
  const { show } = useAdminToast();

  const [reports, setReports] = useState<ReportRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<FilterTab>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const applyOutcome = useCallback(
    (outcome: { kind: "ok"; items: ReportRow[] } | { kind: "auth" | "server" }) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setReports(outcome.items);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setReports([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadReports = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchReportsSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchReportsSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const counts = useMemo(() => {
    const open = reports.filter((r) => r.status === "OPEN").length;
    const resolved = reports.filter((r) => r.status === "RESOLVED").length;
    const dismissed = reports.filter((r) => r.status === "DISMISSED").length;
    const uniqueReporters = new Set(reports.map((r) => r.reporter)).size;
    return {
      total: reports.length,
      open,
      resolved,
      dismissed,
      uniqueReporters,
    };
  }, [reports]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports
      .filter((r) => (tab === "all" ? true : r.status === tab))
      .filter((r) => {
        if (!q) return true;
        return [r.id, r.target, r.reason, r.reporter, r.category]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [reports, tab, search]);

  const handleAction = async (
    report: ReportRow,
    nextState: "RESOLVED" | "DISMISSED",
  ) => {
    const prevState = report.status;
    setBusyId(report.id);
    setReports((prev) =>
      prev.map((r) => (r.id === report.id ? { ...r, status: nextState } : r)),
    );

    try {
      const res = await fetch(`/api/reports/${report.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextState }),
      });
      if (!res.ok) throw new Error("PATCH failed");

      show(
        nextState === "RESOLVED" ? t("toastResolved") : t("toastDismissed"),
      );
    } catch {
      setReports((prev) =>
        prev.map((r) => (r.id === report.id ? { ...r, status: prevState } : r)),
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

  const categoryLabel = (cat: ReportCategory) =>
    t(`type${cat.charAt(0).toUpperCase()}${cat.slice(1)}`);

  const stateLabel = (st: ReportState) =>
    st === "OPEN"
      ? t("stBaru")
      : st === "RESOLVED"
        ? t("stSelesai")
        : t("stDiabaikan");

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge
          color={counts.open > 0 ? "yellow" : "green"}
          className="tabular-nums"
        >
          {counts.open > 0
            ? t("badgeOpen", { count: counts.open })
            : t("badgeClear")}
        </StatusBadge>
      }
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={reloadReports}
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
      <AdminGuardBanners authError={authError} onRetry={reloadReports} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statNew"),
            value: counts.open,
            note: t("statNewNote"),
            icon: ShieldAlert,
            tone: counts.open > 0 ? "amber" : "neutral",
          },
          {
            label: t("statTotal"),
            value: counts.total,
            note: t("statTotalNote"),
            icon: Flag,
            tone: "terracotta",
          },
          {
            label: t("statUsers"),
            value: counts.uniqueReporters,
            note: t("statUsersNote"),
            icon: Users,
            tone: "neutral",
          },
        ]}
      />

      <AdminSurface
        title={t("listTitle")}
        subtitle={t("listSubtitle")}
        icon={Flag}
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
                { id: "all", label: t("filterAll"), count: counts.total },
                { id: "OPEN", label: t("stBaru"), count: counts.open },
                {
                  id: "RESOLVED",
                  label: t("stSelesai"),
                  count: counts.resolved,
                },
                {
                  id: "DISMISSED",
                  label: t("stDiabaikan"),
                  count: counts.dismissed,
                },
              ]}
            />
          </div>
        }
      >
        {rows.length === 0 ? (
          <AdminEmptyState
            icon={Flag}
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
          <>
            {/* Mobile cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {rows.map((r) => (
                <article key={r.id} className="space-y-2.5 px-4 py-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge color={CATEGORY_COLOR[r.category]}>
                        {categoryLabel(r.category)}
                      </StatusBadge>
                      <StatusBadge color={STATE_COLOR[r.status]}>
                        {stateLabel(r.status)}
                      </StatusBadge>
                    </div>
                    {r.status === "OPEN" && (
                      <RowActions ariaLabel={`${t("colAction")}: ${r.target}`}>
                        <DropdownMenuItem
                          disabled={busyId === r.id}
                          className="flex items-center gap-2"
                          onSelect={() => handleAction(r, "RESOLVED")}
                        >
                          <CheckCheck className="size-4" aria-hidden="true" />
                          {t("actResolve")}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={busyId === r.id}
                          className="flex items-center gap-2"
                          onSelect={() => handleAction(r, "DISMISSED")}
                        >
                          <Flag className="size-4" aria-hidden="true" />
                          {t("actDismiss")}
                        </DropdownMenuItem>
                      </RowActions>
                    )}
                  </div>

                  <p className="text-sm font-semibold text-nk-text">
                    {r.target}
                  </p>
                  <p className="text-xs text-nk-text-muted">{r.reason}</p>
                  <p className="text-xs text-nk-text-muted tabular-nums">
                    {r.reporter} ·{" "}
                    {r.createdAt
                      ? formatReviewDate(r.createdAt, locale)
                      : "—"}
                  </p>
                </article>
              ))}
            </div>

            {/* Desktop table (lg+) */}
            <div className="hidden min-w-0 lg:block">
              <Table className="w-full table-fixed text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border bg-[#F5F3EE]/80 text-xs font-medium text-[#57534E] hover:bg-[#F5F3EE]/80">
                    <TableHead className="w-[11%] px-5 py-3 font-medium">
                      {t("colType")}
                    </TableHead>
                    <TableHead className="w-[21%] px-3 py-3 font-medium">
                      {t("colTarget")}
                    </TableHead>
                    <TableHead className="w-[23%] px-3 py-3 font-medium">
                      {t("colReason")}
                    </TableHead>
                    <TableHead className="w-[15%] px-3 py-3 font-medium">
                      {t("colReporter")}
                    </TableHead>
                    <TableHead className="w-[11%] px-3 py-3 font-medium">
                      {t("colDate")}
                    </TableHead>
                    <TableHead className="w-[10%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[9%] px-5 py-3 text-right font-medium">
                      <span className="sr-only">{t("colAction")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow
                      key={r.id}
                      className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                    >
                      <TableCell className="px-5 py-3.5">
                        <StatusBadge
                          color={CATEGORY_COLOR[r.category]}
                          className="whitespace-nowrap"
                        >
                          {categoryLabel(r.category)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="truncate px-3 py-3.5 font-medium text-nk-text">
                        {r.target}
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <p className="line-clamp-2 text-xs text-nk-text-muted">
                          {r.reason}
                        </p>
                      </TableCell>
                      <TableCell className="truncate px-3 py-3.5 text-xs text-nk-text">
                        {r.reporter}
                      </TableCell>
                      <TableCell className="px-3 py-3.5 text-xs whitespace-nowrap text-nk-text-muted tabular-nums">
                        {r.createdAt
                          ? formatReviewDate(r.createdAt, locale)
                          : "—"}
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <StatusBadge
                          color={STATE_COLOR[r.status]}
                          className="whitespace-nowrap"
                        >
                          {stateLabel(r.status)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="px-5 py-3.5 text-right whitespace-nowrap">
                        {r.status === "OPEN" ? (
                          <div className="inline-flex justify-end">
                            <RowActions
                              ariaLabel={`${t("colAction")}: ${r.target}`}
                            >
                              <DropdownMenuItem
                                disabled={busyId === r.id}
                                className="flex items-center gap-2"
                                onSelect={() => handleAction(r, "RESOLVED")}
                              >
                                <CheckCheck
                                  className="size-4"
                                  aria-hidden="true"
                                />
                                {t("actResolve")}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={busyId === r.id}
                                className="flex items-center gap-2"
                                onSelect={() => handleAction(r, "DISMISSED")}
                              >
                                <Flag className="size-4" aria-hidden="true" />
                                {t("actDismiss")}
                              </DropdownMenuItem>
                            </RowActions>
                          </div>
                        ) : (
                          <span className="text-xs text-nk-text-muted">
                            {t("handled")}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </AdminSurface>
    </AdminPageShell>
  );
}
