"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Ban, RefreshCw, ShieldCheck, Users } from "lucide-react";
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
import { StatusBadge } from "@/components/StatusBadge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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

type SeekerStatus = "ACTIVE" | "BLOCKED";
type FilterStatus = "all" | SeekerStatus;

interface ApiUserRow {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  role: string;
  status: string;
  createdAt: string;
  lastSeenAt: string | null;
  _count?: { bookings?: number };
}

interface SeekerRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  bookingCount: number;
  joinedAt: string;
  lastSeenAt: string;
  status: SeekerStatus;
}

async function fetchUsersSnapshot(): Promise<
  { kind: "ok"; items: SeekerRow[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as { data?: ApiUserRow[] };
    const raw = Array.isArray(json.data) ? json.data : [];
    const mapped: SeekerRow[] = raw
      .filter((u) => u.role === "SEEKER" || !u.role)
      .map((u) => ({
        id: u.id,
        name: u.fullName || u.email.split("@")[0],
        email: u.email,
        phone: u.phone || "—",
        bookingCount: u._count?.bookings ?? 0,
        joinedAt: typeof u.createdAt === "string" ? u.createdAt.slice(0, 10) : "",
        lastSeenAt:
          typeof u.lastSeenAt === "string" ? u.lastSeenAt.slice(0, 10) : "",
        status: u.status === "ACTIVE" ? "ACTIVE" : "BLOCKED",
      }));

    return { kind: "ok", items: mapped };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminUsersPage() {
  const t = useTranslations("admin.users");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();
  const { show } = useAdminToast();

  const [usersList, setUsersList] = useState<SeekerRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const applyOutcome = useCallback(
    (
      outcome: { kind: "ok"; items: SeekerRow[] } | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setUsersList(outcome.items);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setUsersList([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadUsers = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchUsersSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchUsersSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const counts = useMemo(() => {
    const activeCount = usersList.filter((u) => u.status === "ACTIVE").length;
    const blockedCount = usersList.filter((u) => u.status === "BLOCKED").length;
    return {
      total: usersList.length,
      active: activeCount,
      blocked: blockedCount,
    };
  }, [usersList]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return usersList
      .filter((u) => (filter === "all" ? true : u.status === filter))
      .filter((u) => {
        if (!q) return true;
        return [u.name, u.email, u.phone]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [usersList, filter, search]);

  const handleToggle = async (target: SeekerRow, next: "ban" | "unban") => {
    const prevStatus = target.status;
    const nextUi: SeekerStatus = next === "ban" ? "BLOCKED" : "ACTIVE";
    const apiStatus = next === "ban" ? "SUSPENDED" : "ACTIVE";

    setBusyId(target.id);
    setUsersList((prev) =>
      prev.map((u) => (u.id === target.id ? { ...u, status: nextUi } : u)),
    );

    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: apiStatus }),
      });
      if (!res.ok) throw new Error("PATCH failed");

      show(
        next === "ban"
          ? t("toastBlocked", { name: target.name })
          : t("toastUnblocked", { name: target.name }),
      );
    } catch {
      setUsersList((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, status: prevStatus } : u)),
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

  const renderMenu = (u: SeekerRow) =>
    u.status === "ACTIVE" ? (
      <DropdownMenuItem
        disabled={busyId === u.id}
        variant="destructive"
        className="flex items-center gap-2"
        onSelect={() => handleToggle(u, "ban")}
      >
        <Ban className="size-4" aria-hidden="true" />
        {t("actBlock")}
      </DropdownMenuItem>
    ) : (
      <DropdownMenuItem
        disabled={busyId === u.id}
        className="flex items-center gap-2"
        onSelect={() => handleToggle(u, "unban")}
      >
        <ShieldCheck className="size-4" aria-hidden="true" />
        {t("actUnblock")}
      </DropdownMenuItem>
    );

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge color="gray" className="tabular-nums">
          {t("badgeCount", { count: counts.total })}
        </StatusBadge>
      }
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={reloadUsers}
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
      <AdminGuardBanners authError={authError} onRetry={reloadUsers} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statTotal"),
            value: counts.total,
            note: t("statTotalNote"),
            icon: Users,
            tone: "terracotta",
          },
          {
            label: t("statActive"),
            value: counts.active,
            note: t("statActiveNote"),
            icon: ShieldCheck,
            tone: "green",
          },
          {
            label: t("statBlocked"),
            value: counts.blocked,
            note: t("statBlockedNote"),
            icon: Ban,
            tone: counts.blocked > 0 ? "red" : "neutral",
          },
        ]}
      />

      <AdminSurface
        title={t("listTitle")}
        subtitle={t("listSubtitle")}
        icon={Users}
        toolbar={
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <AdminSearchInput
              value={search}
              onChange={setSearch}
              placeholder={t("searchPlaceholder")}
            />
            <AdminFilterTabs
              ariaLabel={t("filterLabel")}
              value={filter}
              onChange={setFilter}
              tabs={[
                { id: "all", label: t("filterAll"), count: counts.total },
                { id: "ACTIVE", label: t("filterActive"), count: counts.active },
                {
                  id: "BLOCKED",
                  label: t("filterBlocked"),
                  count: counts.blocked,
                },
              ]}
            />
          </div>
        }
      >
        {rows.length === 0 ? (
          <AdminEmptyState
            icon={Users}
            title={usersList.length === 0 ? t("noUsers") : t("empty")}
            subtitle={usersList.length > 0 ? ts("emptySubtitle") : undefined}
            onReset={
              search || filter !== "all"
                ? () => {
                    setSearch("");
                    setFilter("all");
                  }
                : undefined
            }
          />
        ) : (
          <>
            {/* Mobile cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {rows.map((u) => (
                <article key={u.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-9 shrink-0">
                        <AvatarFallback className="border border-[#EAD9D1] bg-[#FDF8F6] text-xs font-semibold text-[#7A3A1E]">
                          {u.name.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-nk-text">
                          {u.name}
                        </p>
                        <p className="truncate text-xs text-nk-text-muted">
                          {u.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <StatusBadge
                        color={u.status === "ACTIVE" ? "green" : "red"}
                      >
                        {u.status === "ACTIVE" ? t("stActive") : t("stBlocked")}
                      </StatusBadge>
                      <RowActions ariaLabel={`${t("colAction")}: ${u.name}`}>
                        {renderMenu(u)}
                      </RowActions>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-nk-text-muted">{t("colContact")}</p>
                      <p className="truncate font-medium text-nk-text tabular-nums">
                        {u.phone}
                      </p>
                    </div>
                    <div className="min-w-0 text-right tabular-nums">
                      <p className="text-nk-text-muted">{t("colBookings")}</p>
                      <p className="font-medium text-nk-text">
                        {t("bookingsCount", { count: u.bookingCount })}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop table (lg+) */}
            <div className="hidden min-w-0 lg:block">
              <Table className="w-full table-fixed text-sm">
                <TableHeader>
                  <TableRow className="border-b border-nk-border bg-[#F5F3EE]/80 text-xs font-medium text-[#57534E] hover:bg-[#F5F3EE]/80">
                    <TableHead className="w-[28%] px-5 py-3 font-medium">
                      {t("colUser")}
                    </TableHead>
                    <TableHead className="w-[15%] px-3 py-3 font-medium">
                      {t("colContact")}
                    </TableHead>
                    <TableHead className="w-[12%] px-3 py-3 font-medium">
                      {t("colBookings")}
                    </TableHead>
                    <TableHead className="w-[13%] px-3 py-3 font-medium">
                      {t("colLastSeen")}
                    </TableHead>
                    <TableHead className="w-[13%] px-3 py-3 font-medium">
                      {t("colJoined")}
                    </TableHead>
                    <TableHead className="w-[11%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[8%] px-4 py-3 text-right font-medium">
                      <span className="sr-only">{t("colAction")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((u) => (
                    <TableRow
                      key={u.id}
                      className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                    >
                      <TableCell className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar className="size-8 shrink-0">
                            <AvatarFallback className="border border-[#EAD9D1] bg-[#FDF8F6] text-xs font-semibold text-[#7A3A1E]">
                              {u.name.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-nk-text">
                              {u.name}
                            </p>
                            <p className="truncate text-xs text-nk-text-muted">
                              {u.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="truncate px-3 py-3.5 text-xs text-nk-text-muted tabular-nums">
                        {u.phone}
                      </TableCell>
                      <TableCell className="px-3 py-3.5 text-xs font-medium text-nk-text tabular-nums">
                        {t("bookingsCount", { count: u.bookingCount })}
                      </TableCell>
                      <TableCell className="px-3 py-3.5 text-xs text-nk-text-muted tabular-nums">
                        {u.lastSeenAt
                          ? formatReviewDate(u.lastSeenAt, locale)
                          : "—"}
                      </TableCell>
                      <TableCell className="px-3 py-3.5 text-xs text-nk-text-muted tabular-nums">
                        {u.joinedAt
                          ? formatReviewDate(u.joinedAt, locale)
                          : "—"}
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <StatusBadge
                          color={u.status === "ACTIVE" ? "green" : "red"}
                        >
                          {u.status === "ACTIVE" ? t("stActive") : t("stBlocked")}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right">
                        <div className="inline-flex justify-end">
                          <RowActions
                            ariaLabel={`${t("colAction")}: ${u.name}`}
                          >
                            {renderMenu(u)}
                          </RowActions>
                        </div>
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
