"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  RefreshCw,
  UserCog,
  Users,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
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

type OwnerStatus = "ACTIVE" | "SUSPENDED" | "PENDING";
type FilterStatus = "all" | OwnerStatus;

interface ApiUserRow {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  role: string;
  status: string;
  createdAt: string;
  properties?: Array<{ city: string | null }>;
  subscriptions?: Array<{
    status: string;
    plan?: { code?: string | null; name?: string | null } | null;
  }>;
  _count?: { properties?: number };
}

interface OwnerRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  cities: string;
  propertyCount: number;
  planTier: "free" | "basic" | "premium";
  joinedAt: string;
  status: OwnerStatus;
}

function mapOwnerStatus(raw: string): OwnerStatus {
  if (raw === "ACTIVE") return "ACTIVE";
  if (raw === "SUSPENDED" || raw === "BLOCKED") return "SUSPENDED";
  return "PENDING";
}

function resolvePlanTier(
  subs?: ApiUserRow["subscriptions"],
): OwnerRow["planTier"] {
  const code = subs?.[0]?.plan?.code?.toUpperCase() || "";
  if (code.includes("PREMIUM") || code.includes("PRO")) return "premium";
  if (code.includes("BASIC")) return "basic";
  return "free";
}

async function fetchOwnersSnapshot(): Promise<
  { kind: "ok"; items: OwnerRow[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as { data?: ApiUserRow[] };
    const raw = Array.isArray(json.data) ? json.data : [];
    const mapped: OwnerRow[] = raw
      .filter((u) => u.role === "OWNER")
      .map((u) => {
        const uniqueCities = [
          ...new Set(
            (u.properties || [])
              .map((p) => p.city?.trim())
              .filter((c): c is string => Boolean(c)),
          ),
        ];
        return {
          id: u.id,
          name: u.fullName || u.email.split("@")[0],
          email: u.email,
          phone: u.phone || "—",
          cities: uniqueCities.join(", ") || "—",
          propertyCount: u._count?.properties ?? 0,
          planTier: resolvePlanTier(u.subscriptions),
          joinedAt: typeof u.createdAt === "string" ? u.createdAt.slice(0, 10) : "",
          status: mapOwnerStatus(u.status),
        };
      });

    return { kind: "ok", items: mapped };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminOwnersPage() {
  const t = useTranslations("admin.owners");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();
  const { show } = useAdminToast();

  const [ownersList, setOwnersList] = useState<OwnerRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterStatus>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const applyOutcome = useCallback(
    (outcome: { kind: "ok"; items: OwnerRow[] } | { kind: "auth" | "server" }) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setOwnersList(outcome.items);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setOwnersList([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadOwners = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchOwnersSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchOwnersSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const counts = useMemo(() => {
    const active = ownersList.filter((o) => o.status === "ACTIVE").length;
    const suspended = ownersList.filter((o) => o.status === "SUSPENDED").length;
    const pending = ownersList.filter((o) => o.status === "PENDING").length;
    return { total: ownersList.length, active, suspended, pending };
  }, [ownersList]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ownersList
      .filter((o) => (filter === "all" ? true : o.status === filter))
      .filter((o) => {
        if (!q) return true;
        return [o.name, o.email, o.phone, o.cities]
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [ownersList, filter, search]);

  const handleToggle = async (
    owner: OwnerRow,
    next: "suspend" | "reactivate",
  ) => {
    const prevStatus = owner.status;
    const nextStatus: OwnerStatus =
      next === "suspend" ? "SUSPENDED" : "ACTIVE";

    setBusyId(owner.id);
    setOwnersList((prev) =>
      prev.map((o) => (o.id === owner.id ? { ...o, status: nextStatus } : o)),
    );

    try {
      const res = await fetch(`/api/admin/users/${owner.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error("PATCH failed");

      show(
        next === "suspend"
          ? t("toastSuspended", { name: owner.name })
          : t("toastReactivated", { name: owner.name }),
      );
    } catch {
      setOwnersList((prev) =>
        prev.map((o) => (o.id === owner.id ? { ...o, status: prevStatus } : o)),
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

  const statusColor = (st: OwnerStatus): StatusColor =>
    st === "ACTIVE" ? "green" : st === "SUSPENDED" ? "red" : "yellow";

  const statusLabel = (st: OwnerStatus) =>
    st === "ACTIVE"
      ? t("stActive")
      : st === "SUSPENDED"
        ? t("stSuspended")
        : t("stPending");

  const planLabel = (tier: OwnerRow["planTier"]) =>
    tier === "premium"
      ? t("tierPremium")
      : tier === "basic"
        ? t("tierBasic")
        : t("tierFree");

  const renderMenu = (o: OwnerRow) => (
    <>
      <DropdownMenuItem asChild>
        <Link href="/admin/properties" className="flex items-center gap-2">
          <Building2 className="size-4" aria-hidden="true" />
          {t("actViewProps")}
        </Link>
      </DropdownMenuItem>
      {o.status !== "SUSPENDED" ? (
        <DropdownMenuItem
          disabled={busyId === o.id}
          variant="destructive"
          className="flex items-center gap-2"
          onSelect={() => handleToggle(o, "suspend")}
        >
          <Ban className="size-4" aria-hidden="true" />
          {t("actSuspend")}
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem
          disabled={busyId === o.id}
          className="flex items-center gap-2"
          onSelect={() => handleToggle(o, "reactivate")}
        >
          <CheckCircle2 className="size-4" aria-hidden="true" />
          {t("actReactivate")}
        </DropdownMenuItem>
      )}
    </>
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
          onClick={reloadOwners}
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
      <AdminGuardBanners authError={authError} onRetry={reloadOwners} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statActive"),
            value: counts.active,
            note: t("statActiveNote"),
            icon: CheckCircle2,
            tone: "green",
          },
          {
            label: t("statSuspended"),
            value: counts.suspended,
            note: t("statSuspendedNote"),
            icon: Ban,
            tone: counts.suspended > 0 ? "red" : "neutral",
          },
          {
            label: t("statPending"),
            value: counts.pending,
            note: t("statPendingNote"),
            icon: Clock,
            tone: counts.pending > 0 ? "amber" : "neutral",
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
                  id: "SUSPENDED",
                  label: t("filterSuspended"),
                  count: counts.suspended,
                },
                {
                  id: "PENDING",
                  label: t("filterPending"),
                  count: counts.pending,
                },
              ]}
            />
          </div>
        }
      >
        {rows.length === 0 ? (
          <AdminEmptyState
            icon={UserCog}
            title={ownersList.length === 0 ? t("noOwners") : t("empty")}
            subtitle={ownersList.length > 0 ? ts("emptySubtitle") : undefined}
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
            {/* Mobile stacked cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {rows.map((o) => (
                <article key={o.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-9 shrink-0">
                        <AvatarFallback className="border border-[#EAD9D1] bg-[#FDF8F6] text-xs font-semibold text-[#7A3A1E]">
                          {o.name.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-nk-text">
                          {o.name}
                        </p>
                        <p className="truncate text-xs text-nk-text-muted">
                          {o.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <StatusBadge color={statusColor(o.status)}>
                        {statusLabel(o.status)}
                      </StatusBadge>
                      <RowActions ariaLabel={`${t("colAction")}: ${o.name}`}>
                        {renderMenu(o)}
                      </RowActions>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-nk-text-muted">{t("colCity")}</p>
                      <p className="truncate font-medium text-nk-text">
                        {o.cities}
                      </p>
                    </div>
                    <div className="min-w-0 text-right tabular-nums">
                      <p className="text-nk-text-muted">{t("colProperties")}</p>
                      <p className="font-medium text-nk-text">
                        {t("propertiesUnit", { count: o.propertyCount })} ·{" "}
                        {planLabel(o.planTier)}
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
                    <TableHead className="w-[30%] px-5 py-3 font-medium">
                      {t("colOwner")}
                    </TableHead>
                    <TableHead className="w-[18%] px-3 py-3 font-medium">
                      {t("colCity")}
                    </TableHead>
                    <TableHead className="w-[12%] px-3 py-3 font-medium">
                      {t("colProperties")}
                    </TableHead>
                    <TableHead className="w-[12%] px-3 py-3 font-medium">
                      {t("colTier")}
                    </TableHead>
                    <TableHead className="w-[12%] px-3 py-3 font-medium">
                      {t("colJoined")}
                    </TableHead>
                    <TableHead className="w-[10%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[6%] px-4 py-3 text-right font-medium">
                      <span className="sr-only">{t("colAction")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((o) => (
                    <TableRow
                      key={o.id}
                      className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                    >
                      <TableCell className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <Avatar className="size-8 shrink-0">
                            <AvatarFallback className="border border-[#EAD9D1] bg-[#FDF8F6] text-xs font-semibold text-[#7A3A1E]">
                              {o.name.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-nk-text">
                              {o.name}
                            </p>
                            <p className="truncate text-xs text-nk-text-muted">
                              {o.email}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="truncate px-3 py-3.5 text-nk-text-muted">
                        {o.cities}
                      </TableCell>
                      <TableCell className="px-3 py-3.5 tabular-nums text-nk-text">
                        {t("propertiesUnit", { count: o.propertyCount })}
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <StatusBadge
                          color={o.planTier === "premium" ? "blue" : "gray"}
                        >
                          {planLabel(o.planTier)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="px-3 py-3.5 text-xs text-nk-text-muted tabular-nums">
                        {o.joinedAt
                          ? formatReviewDate(o.joinedAt, locale)
                          : "—"}
                      </TableCell>
                      <TableCell className="px-3 py-3.5">
                        <StatusBadge color={statusColor(o.status)}>
                          {statusLabel(o.status)}
                        </StatusBadge>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right">
                        <div className="inline-flex justify-end">
                          <RowActions
                            ariaLabel={`${t("colAction")}: ${o.name}`}
                          >
                            {renderMenu(o)}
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

      <p className="mt-4 flex items-center gap-2 text-xs text-nk-text-muted">
        <Users className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{t("suspendHint")}</span>
      </p>
    </AdminPageShell>
  );
}
