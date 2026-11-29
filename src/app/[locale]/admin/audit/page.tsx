"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Filter,
  History,
  RefreshCw,
} from "lucide-react";
import AdminPageShell from "@/components/admin/AdminPageShell";
import {
  AdminDirectorySkeleton,
  AdminEmptyState,
  AdminGuardBanners,
  AdminKpiStrip,
  AdminSearchInput,
  AdminSurface,
} from "@/components/admin/AdminPrimitives";
import { StatusBadge, type StatusColor } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";

export interface FormattedAuditLog {
  id: string;
  at: string;
  actor: string;
  actorId: string | null;
  actorEmail: string | null;
  type: string;
  action: string;
  entityType: string;
  entityId: string | null;
  target: string;
  description: string;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
}

interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const TYPE_GROUP: Record<
  string,
  "verification" | "platform" | "account" | "finance" | "moderation" | "notify"
> = {
  "verify.approve": "verification",
  "verify.reject": "verification",
  "property.disable": "platform",
  "property.enable": "platform",
  "property.delete": "platform",
  "property.update": "platform",
  "owner.suspend": "account",
  "owner.reactivate": "account",
  "user.ban": "account",
  "user.unban": "account",
  "user.suspend": "account",
  "user.update": "account",
  "refund.approve": "finance",
  "refund.reject": "finance",
  "refund.process": "finance",
  "payout.approve": "finance",
  "payout.reject": "finance",
  "report.resolve": "moderation",
  "report.dismiss": "moderation",
  "review.hide": "moderation",
  "review.show": "moderation",
  "notify.send": "notify",
  "notify.delete": "notify",
  "admin.role": "account",
  "auth.login": "account",
  "auth.logout": "account",
  "room.update": "platform",
  "room.delete": "platform",
  "booking.transition": "platform",
};

const GROUP_COLOR: Record<string, StatusColor> = {
  verification: "blue",
  platform: "yellow",
  account: "gray",
  finance: "green",
  moderation: "red",
  notify: "gray",
};

/** Sanitasi cell CSV untuk melindungi dari CSV Formula Injection (CWE-1236). */
export function sanitizeCsvCell(v: unknown): string {
  if (v === null || v === undefined) return '""';
  let str = String(v);
  if (/^[\t\r ]*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replaceAll('"', '""')}"`;
}

async function fetchAuditSnapshot(paramsObj: {
  page: number;
  search: string;
  group: string;
  startDate: string;
  endDate: string;
}): Promise<
  | { kind: "ok"; logs: FormattedAuditLog[]; meta: PaginationMeta }
  | { kind: "auth" | "server" }
> {
  try {
    const params = new URLSearchParams();
    params.set("page", String(paramsObj.page));
    params.set("limit", "20");
    if (paramsObj.search.trim()) params.set("search", paramsObj.search.trim());
    if (paramsObj.group !== "all") params.set("group", paramsObj.group);
    if (paramsObj.startDate) params.set("startDate", paramsObj.startDate);
    if (paramsObj.endDate) params.set("endDate", paramsObj.endDate);

    const res = await fetch(`/api/admin/audit?${params.toString()}`, {
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as {
      success?: boolean;
      data?: FormattedAuditLog[];
      meta?: PaginationMeta;
    };
    const list = Array.isArray(json.data) ? json.data : [];
    return {
      kind: "ok",
      logs: list,
      meta: json.meta ?? {
        total: list.length,
        page: paramsObj.page,
        limit: 20,
        totalPages: 1,
      },
    };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminAuditPage() {
  const t = useTranslations("admin.audit");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();

  const [logs, setLogs] = useState<FormattedAuditLog[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    total: 0,
    page: 1,
    limit: 20,
    totalPages: 1,
  });
  const [initialLoading, setInitialLoading] = useState(true);
  const [fetchingRows, setFetchingRows] = useState(false);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [group, setGroup] = useState<"all" | keyof typeof GROUP_COLOR>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [selectedLog, setSelectedLog] = useState<FormattedAuditLog | null>(
    null,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const applyOutcome = useCallback(
    (
      outcome:
        | { kind: "ok"; logs: FormattedAuditLog[]; meta: PaginationMeta }
        | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setLogs(outcome.logs);
        setMeta(outcome.meta);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setLogs([]);
      }
      setInitialLoading(false);
      setFetchingRows(false);
    },
    [],
  );

  useEffect(() => {
    let active = true;
    fetchAuditSnapshot({
      page,
      search: debouncedSearch,
      group,
      startDate,
      endDate,
    }).then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [page, debouncedSearch, group, startDate, endDate, applyOutcome]);

  const reloadLogs = useCallback(async () => {
    setFetchingRows(true);
    setAuthError(null);
    const outcome = await fetchAuditSnapshot({
      page,
      search: debouncedSearch,
      group,
      startDate,
      endDate,
    });
    applyOutcome(outcome);
  }, [page, debouncedSearch, group, startDate, endDate, applyOutcome]);

  const exportCsv = async () => {
    setIsExporting(true);
    try {
      const params = new URLSearchParams();
      params.set("page", "1");
      params.set("limit", "500");
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());
      if (group !== "all") params.set("group", group);
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);

      const res = await fetch(`/api/admin/audit?${params.toString()}`);
      const json = (await res.json()) as {
        success?: boolean;
        data?: FormattedAuditLog[];
      };
      const exportRows =
        json.success && Array.isArray(json.data) ? json.data : logs;

      const header = [
        "ID",
        "Timestamp",
        "Actor",
        "Actor_Email",
        "Action",
        "Entity_Type",
        "Entity_ID",
        "Target",
        "IP_Address",
        "User_Agent",
      ];
      const lines = exportRows.map((e) =>
        [
          e.id,
          e.at,
          e.actor,
          e.actorEmail || "",
          e.action,
          e.entityType,
          e.entityId || "",
          e.target,
          e.ipAddress || "",
          e.userAgent || "",
        ]
          .map(sanitizeCsvCell)
          .join(","),
      );

      const blob = new Blob([`\uFEFF${[header.join(","), ...lines].join("\n")}`], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  const fmt = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(locale === "id" ? "id-ID" : "en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  };

  const formatActionName = (action: string) => {
    const pascal = action
      .split(".")
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join("");
    const key = `action${pascal}`;
    try {
      const label = (t as unknown as (k: string) => string)(key);
      if (label && !label.startsWith("admin.audit.")) return label;
    } catch {}
    return action;
  };

  const groupOptions = [
    { label: t("filterAll"), value: "all" },
    ...(Object.keys(GROUP_COLOR) as (keyof typeof GROUP_COLOR)[]).map((g) => ({
      label: t(`group${g.charAt(0).toUpperCase()}${g.slice(1)}`),
      value: g,
    })),
  ];

  const activeGroupLabel =
    groupOptions.find((g) => g.value === group)?.label ?? t("filterAll");

  if (initialLoading) {
    return (
      <AdminDirectorySkeleton
        title={t("title")}
        kpis={3}
        rows={6}
        actionButtons={2}
      />
    );
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge color="gray" className="tabular-nums">
          {t("countBadge", { count: meta.total })}
        </StatusBadge>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={reloadLogs}
            disabled={fetchingRows}
          >
            <RefreshCw
              className={cn("size-3.5", fetchingRows && "animate-spin")}
              aria-hidden="true"
            />
            {ts("refreshBtn")}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={isExporting || logs.length === 0}
          >
            <Download className="size-3.5" aria-hidden="true" />
            {isExporting ? t("exporting") : t("export")}
          </Button>
        </div>
      }
    >
      <AdminGuardBanners authError={authError} onRetry={reloadLogs} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statTotal"),
            value: meta.total,
            note: t("statTotalNote"),
            icon: History,
            tone: "terracotta",
          },
          {
            label: t("statPage"),
            value: meta.page,
            note: t("statPageNote", {
              page: meta.page,
              pages: meta.totalPages,
            }),
            icon: FileText,
            tone: "neutral",
          },
          {
            label: t("statScope"),
            value: activeGroupLabel,
            note:
              startDate || endDate
                ? `${startDate || "…"} → ${endDate || "…"}`
                : t("filterAll"),
            icon: Filter,
            tone: group === "all" ? "neutral" : "amber",
          },
        ]}
      />

      <AdminSurface
        title={t("listTitle")}
        subtitle={t("listSubtitle")}
        icon={History}
        toolbar={
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <AdminSearchInput
              value={search}
              onChange={(val) => {
                setSearch(val);
              }}
              placeholder={t("searchPlaceholder")}
            />

            <Select
              value={group}
              onValueChange={(v) => {
                setFetchingRows(true);
                setGroup(v as typeof group);
                setPage(1);
              }}
              items={groupOptions}
            >
              <SelectTrigger
                className="h-9 w-full border-nk-border bg-nk-surface sm:w-44"
                aria-label={t("filterLabel")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {groupOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-nk-text-muted">
              <DatePicker
                value={startDate}
                onChange={(val) => {
                  setFetchingRows(true);
                  setStartDate(val);
                  setPage(1);
                }}
                placeholder={t("dateFromPlaceholder")}
                ariaLabel={t("dateFromAria")}
                clearLabel={t("clearDate")}
                locale={locale}
                maxDate={endDate || undefined}
                className="w-36"
              />
              <span>–</span>
              <DatePicker
                value={endDate}
                onChange={(val) => {
                  setFetchingRows(true);
                  setEndDate(val);
                  setPage(1);
                }}
                placeholder={t("dateToPlaceholder")}
                ariaLabel={t("dateToAria")}
                clearLabel={t("clearDate")}
                locale={locale}
                minDate={startDate || undefined}
                className="w-36"
              />
            </div>
          </div>
        }
      >
        {fetchingRows ? (
          <div className="divide-y divide-nk-border">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 px-5 py-4"
              >
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="hidden h-4 w-44 sm:block" />
                <Skeleton className="h-8 w-16" />
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <AdminEmptyState
            icon={History}
            title={t("empty")}
            subtitle={ts("emptySubtitle")}
            onReset={
              search || group !== "all" || startDate || endDate
                ? () => {
                    setFetchingRows(true);
                    setSearch("");
                    setDebouncedSearch("");
                    setGroup("all");
                    setStartDate("");
                    setEndDate("");
                    setPage(1);
                  }
                : undefined
            }
          />
        ) : (
          <>
            {/* Mobile cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {logs.map((e) => {
                const grp =
                  TYPE_GROUP[e.type] || TYPE_GROUP[e.action] || "account";
                const color = GROUP_COLOR[grp] || "gray";
                return (
                  <article key={e.id} className="space-y-2.5 px-4 py-4">
                    <div className="flex items-start justify-between gap-2">
                      <StatusBadge color={color}>
                        {formatActionName(e.action)}
                      </StatusBadge>
                      <span className="text-xs text-nk-text-muted tabular-nums">
                        {fmt(e.at)}
                      </span>
                    </div>
                    <p className="truncate text-sm font-semibold text-nk-text">
                      {e.target}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-nk-text-muted">
                        {e.actor}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setSelectedLog(e)}
                      >
                        <Eye className="size-3.5" aria-hidden="true" />
                        {t("viewDetail")}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Desktop table (lg+) */}
            <div className="hidden min-w-0 lg:block">
              <Table className="w-full table-fixed text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border bg-[#F5F3EE]/80 text-xs font-medium text-[#57534E] hover:bg-[#F5F3EE]/80">
                    <TableHead className="w-[18%] px-5 py-3 font-medium">
                      {t("colTime")}
                    </TableHead>
                    <TableHead className="w-[22%] px-3 py-3 font-medium">
                      {t("colActor")}
                    </TableHead>
                    <TableHead className="w-[18%] px-3 py-3 font-medium">
                      {t("colAction")}
                    </TableHead>
                    <TableHead className="w-[30%] px-3 py-3 font-medium">
                      {t("colTarget")}
                    </TableHead>
                    <TableHead className="w-[12%] px-4 py-3 text-right font-medium">
                      {t("colDetail")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((e) => {
                    const grp =
                      TYPE_GROUP[e.type] || TYPE_GROUP[e.action] || "account";
                    const color = GROUP_COLOR[grp] || "gray";
                    return (
                      <TableRow
                        key={e.id}
                        className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                      >
                        <TableCell className="px-5 py-3.5 text-xs whitespace-nowrap text-nk-text-muted tabular-nums">
                          {fmt(e.at)}
                        </TableCell>
                        <TableCell className="px-3 py-3.5">
                          <p className="truncate font-medium text-nk-text">
                            {e.actor}
                          </p>
                          {e.actorEmail && (
                            <p className="truncate text-xs text-nk-text-muted">
                              {e.actorEmail}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="px-3 py-3.5">
                          <StatusBadge color={color}>
                            {formatActionName(e.action)}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="truncate px-3 py-3.5 text-nk-text">
                          {e.target}
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedLog(e)}
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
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

        {meta.totalPages > 1 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-nk-border px-5 py-3 text-xs text-nk-text-muted sm:flex-row">
            <span className="tabular-nums">
              {t("pageSummary", {
                page: meta.page,
                pages: meta.totalPages,
                total: meta.total,
              })}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFetchingRows(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
                disabled={meta.page <= 1 || fetchingRows}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                {t("prevPage")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFetchingRows(true);
                  setPage((p) => Math.min(meta.totalPages, p + 1));
                }}
                disabled={meta.page >= meta.totalPages || fetchingRows}
              >
                {t("nextPage")}
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}
      </AdminSurface>

      {/* Audit Detail Dialog */}
      <Dialog
        open={Boolean(selectedLog)}
        onOpenChange={(open) => !open && setSelectedLog(null)}
      >
        <DialogContent className="border-nk-border bg-nk-surface sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("detailTitle")}</DialogTitle>
            <DialogDescription>{t("detailDesc")}</DialogDescription>
          </DialogHeader>

          {selectedLog && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-nk-border bg-nk-bg/60 p-3.5">
                <div className="min-w-0">
                  <p className="text-nk-text-muted">{t("detailId")}</p>
                  <p className="mt-0.5 truncate font-mono text-nk-text">
                    {selectedLog.id}
                  </p>
                </div>
                <div className="tabular-nums">
                  <p className="text-nk-text-muted">{t("detailTime")}</p>
                  <p className="mt-0.5 font-medium text-nk-text">
                    {fmt(selectedLog.at)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-nk-text-muted">{t("detailActor")}</p>
                  <p className="mt-0.5 truncate font-medium text-nk-text">
                    {selectedLog.actor}
                  </p>
                  {selectedLog.actorEmail && (
                    <p className="truncate text-nk-text-muted">
                      {selectedLog.actorEmail}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-nk-text-muted">{t("detailAction")}</p>
                  <p className="mt-0.5 font-mono font-semibold text-nk-accent">
                    {selectedLog.action}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <div>
                  <p className="text-nk-text-muted">{t("detailTarget")}</p>
                  <p className="mt-0.5 text-sm font-medium text-nk-text">
                    {selectedLog.target}
                  </p>
                </div>
                {selectedLog.description && (
                  <div>
                    <p className="text-nk-text-muted">
                      {t("detailDescription")}
                    </p>
                    <p className="mt-0.5 text-nk-text">
                      {selectedLog.description}
                    </p>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-2 pt-1 text-nk-text-muted sm:grid-cols-2">
                  <div>
                    <span className="font-medium">{t("detailIp")}:</span>{" "}
                    <span className="font-mono">
                      {selectedLog.ipAddress || "—"}
                    </span>
                  </div>
                  <div className="truncate">
                    <span className="font-medium">{t("detailUa")}:</span>{" "}
                    <span className="font-mono" title={selectedLog.userAgent || ""}>
                      {selectedLog.userAgent || "—"}
                    </span>
                  </div>
                </div>
              </div>

              {selectedLog.metadata &&
                Object.keys(selectedLog.metadata).length > 0 && (
                  <div>
                    <p className="mb-1.5 font-medium text-nk-text-muted">
                      {t("detailMeta")}
                    </p>
                    <pre className="max-h-48 overflow-auto rounded-lg border border-nk-border bg-nk-warm/40 p-3 font-mono text-xs text-nk-text">
                      {JSON.stringify(selectedLog.metadata, null, 2)}
                    </pre>
                  </div>
                )}
            </div>
          )}

          <DialogFooter>
            <Button size="sm" onClick={() => setSelectedLog(null)}>
              {ts("close")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPageShell>
  );
}
