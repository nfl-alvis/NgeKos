"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Check,
  Loader2,
  RefreshCw,
  Shield,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";
import AdminPageShell, { useAdminToast } from "@/components/admin/AdminPageShell";
import {
  AdminDirectorySkeleton,
  AdminEmptyState,
  AdminGuardBanners,
  AdminKpiStrip,
  AdminSurface,
} from "@/components/admin/AdminPrimitives";
import { useSession } from "@/components/SessionProvider";
import { StatusBadge } from "@/components/StatusBadge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

type AdminRoleUi = "super" | "verifikator" | "keuangan" | "dukungan";
type AdminRoleDb = "SUPER" | "VERIFIER" | "FINANCE" | "SUPPORT";

interface ApiAdminRow {
  id: string;
  email: string;
  fullName: string | null;
  role: string;
  adminRole?: AdminRoleDb | null;
  status: string;
  createdAt: string;
  lastSeenAt: string | null;
}

interface AdminAccountRow {
  id: string;
  name: string;
  email: string;
  role: AdminRoleUi;
  lastActive: string;
  active: boolean;
}

const DB_TO_UI_ROLE: Record<AdminRoleDb, AdminRoleUi> = {
  SUPER: "super",
  VERIFIER: "verifikator",
  FINANCE: "keuangan",
  SUPPORT: "dukungan",
};

const UI_TO_DB_ROLE: Record<AdminRoleUi, AdminRoleDb> = {
  super: "SUPER",
  verifikator: "VERIFIER",
  keuangan: "FINANCE",
  dukungan: "SUPPORT",
};

const ALL_ROLES: AdminRoleUi[] = ["super", "verifikator", "keuangan", "dukungan"];

async function fetchAdminsSnapshot(): Promise<
  { kind: "ok"; items: AdminAccountRow[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/users", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as { data?: ApiAdminRow[] };
    const raw = Array.isArray(json.data) ? json.data : [];
    const mapped: AdminAccountRow[] = raw
      .filter((u) => u.role === "ADMIN")
      .map((u, idx) => {
        const uiRole: AdminRoleUi =
          u.adminRole && DB_TO_UI_ROLE[u.adminRole]
            ? DB_TO_UI_ROLE[u.adminRole]
            : idx === 0
              ? "super"
              : "verifikator";
        return {
          id: u.id,
          name: u.fullName || u.email.split("@")[0],
          email: u.email,
          role: uiRole,
          lastActive: u.lastSeenAt || u.createdAt || "",
          active: u.status === "ACTIVE",
        };
      });

    return { kind: "ok", items: mapped };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminAdminsPage() {
  const t = useTranslations("admin.admins");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();
  const { show } = useAdminToast();
  const { user } = useSession();

  const [adminList, setAdminList] = useState<AdminAccountRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [editing, setEditing] = useState<AdminAccountRow | null>(null);
  const [pendingRole, setPendingRole] = useState<AdminRoleUi | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const applyOutcome = useCallback(
    (
      outcome:
        | { kind: "ok"; items: AdminAccountRow[] }
        | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setAdminList(outcome.items);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setAdminList([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadAdmins = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchAdminsSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchAdminsSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const metrics = useMemo(() => {
    const activeCount = adminList.filter((a) => a.active).length;
    const superCount = adminList.filter((a) => a.role === "super").length;
    return { total: adminList.length, activeCount, superCount };
  }, [adminList]);

  const roleLabel = (role: AdminRoleUi) =>
    t(`role${role.charAt(0).toUpperCase()}${role.slice(1)}`);

  const formatLastActive = (iso: string) => {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return d.toLocaleString(locale === "id" ? "id-ID" : "en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const openRoleDialog = (account: AdminAccountRow) => {
    setEditing(account);
    setPendingRole(account.role);
  };

  const saveRole = async () => {
    if (!editing || !pendingRole || isSaving) return;
    const nextDbRole = UI_TO_DB_ROLE[pendingRole];
    const prevRole = editing.role;

    setIsSaving(true);
    setAdminList((prev) =>
      prev.map((a) => (a.id === editing.id ? { ...a, role: pendingRole } : a)),
    );

    try {
      const res = await fetch(`/api/admin/users/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "ADMIN", adminRole: nextDbRole }),
      });
      if (!res.ok) throw new Error("PATCH failed");

      show(
        t("toastRole", { name: editing.name, role: roleLabel(pendingRole) }),
      );
      setEditing(null);
      setPendingRole(null);
    } catch {
      setAdminList((prev) =>
        prev.map((a) => (a.id === editing.id ? { ...a, role: prevRole } : a)),
      );
      show(ts("updateError"), "error");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <AdminDirectorySkeleton
        title={t("title")}
        kpis={3}
        rows={4}
        actionButtons={1}
        showSearch={false}
        showTabs={false}
      />
    );
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge color="gray" className="tabular-nums">
          {t("badgeCount", { count: metrics.total })}
        </StatusBadge>
      }
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={reloadAdmins}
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
      <AdminGuardBanners authError={authError} onRetry={reloadAdmins} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statTotal"),
            value: metrics.total,
            note: t("statTotalNote"),
            icon: Users,
            tone: "neutral",
          },
          {
            label: t("statActive"),
            value: metrics.activeCount,
            note: t("statActiveNote"),
            icon: ShieldCheck,
            tone: "green",
          },
          {
            label: t("statSuper"),
            value: metrics.superCount,
            note: t("statSuperNote"),
            icon: Shield,
            tone: "terracotta",
          },
        ]}
      />

      <AdminSurface
        title={t("listTitle")}
        subtitle={t("listSubtitle")}
        icon={Shield}
      >
        {adminList.length === 0 ? (
          <AdminEmptyState icon={Shield} title={t("empty")} />
        ) : (
          <>
            {/* Mobile cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {adminList.map((a) => {
                const isSelf = Boolean(user?.email) && user?.email === a.email;
                return (
                  <article key={a.id} className="space-y-3 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-9 shrink-0">
                          <AvatarFallback className="border border-[#EAD9D1] bg-[#FDF8F6] text-xs font-semibold text-[#7A3A1E]">
                            {a.name.charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-nk-text">
                            {a.name}{" "}
                            {isSelf && (
                              <span className="text-xs font-normal text-nk-text-muted">
                                ({t("you")})
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {a.email}
                          </p>
                        </div>
                      </div>
                      <StatusBadge color={a.active ? "green" : "gray"}>
                        {a.active ? t("stActive") : t("stInactive")}
                      </StatusBadge>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <StatusBadge
                          color={a.role === "super" ? "blue" : "gray"}
                        >
                          {roleLabel(a.role)}
                        </StatusBadge>
                        <span className="text-nk-text-muted tabular-nums">
                          {formatLastActive(a.lastActive)}
                        </span>
                      </div>

                      {isSelf ? (
                        <span className="text-xs text-nk-text-muted">
                          {t("selfLockNote")}
                        </span>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openRoleDialog(a)}
                        >
                          <UserCog className="size-3.5" aria-hidden="true" />
                          {t("actChangeRole")}
                        </Button>
                      )}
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
                    <TableHead className="w-[34%] px-5 py-3 font-medium">
                      {t("colAdmin")}
                    </TableHead>
                    <TableHead className="w-[18%] px-3 py-3 font-medium">
                      {t("colRole")}
                    </TableHead>
                    <TableHead className="w-[18%] px-3 py-3 font-medium">
                      {t("colLastActive")}
                    </TableHead>
                    <TableHead className="w-[12%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[18%] px-4 py-3 text-right font-medium">
                      {t("colAction")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {adminList.map((a) => {
                    const isSelf =
                      Boolean(user?.email) && user?.email === a.email;
                    return (
                      <TableRow
                        key={a.id}
                        className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                      >
                        <TableCell className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <Avatar className="size-8 shrink-0">
                              <AvatarFallback className="border border-[#EAD9D1] bg-[#FDF8F6] text-xs font-semibold text-[#7A3A1E]">
                                {a.name.charAt(0).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-nk-text">
                                {a.name}
                                {isSelf && (
                                  <span className="ml-1.5 text-xs font-normal text-nk-text-muted">
                                    ({t("you")})
                                  </span>
                                )}
                              </p>
                              <p className="truncate text-xs text-nk-text-muted">
                                {a.email}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-3.5">
                          <StatusBadge
                            color={a.role === "super" ? "blue" : "gray"}
                          >
                            {a.role === "super" ? (
                              <Shield
                                className="mr-1 size-3"
                                aria-hidden="true"
                              />
                            ) : (
                              <ShieldCheck
                                className="mr-1 size-3"
                                aria-hidden="true"
                              />
                            )}
                            {roleLabel(a.role)}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="px-3 py-3.5 text-xs whitespace-nowrap text-nk-text-muted tabular-nums">
                          {formatLastActive(a.lastActive)}
                        </TableCell>
                        <TableCell className="px-3 py-3.5">
                          <StatusBadge color={a.active ? "green" : "gray"}>
                            {a.active ? t("stActive") : t("stInactive")}
                          </StatusBadge>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-right">
                          {isSelf ? (
                            <span className="text-xs text-nk-text-muted">
                              {t("selfLockNote")}
                            </span>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openRoleDialog(a)}
                            >
                              <UserCog
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              {t("actChangeRole")}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </AdminSurface>

      <p className="mt-4 text-xs text-nk-text-muted">{t("roleHint")}</p>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open && !isSaving) {
            setEditing(null);
            setPendingRole(null);
          }
        }}
      >
        <DialogContent className="border-nk-border bg-nk-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t("dialogTitle", { name: editing?.name ?? "" })}
            </DialogTitle>
            <DialogDescription>{t("dialogBody")}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            {ALL_ROLES.map((r) => {
              const selected = pendingRole === r;
              const upper = r.charAt(0).toUpperCase() + r.slice(1);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPendingRole(r)}
                  aria-pressed={selected}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-nk-accent",
                    selected
                      ? "border-nk-accent bg-nk-warm text-nk-text"
                      : "border-nk-border bg-nk-surface text-nk-text hover:bg-nk-warm/50",
                  )}
                >
                  <div className="min-w-0">
                    <p className="font-medium">{t(`role${upper}`)}</p>
                    <p className="text-xs text-nk-text-muted">
                      {t(`roleDesc${upper}`)}
                    </p>
                  </div>
                  {selected && (
                    <Check
                      className="size-4 shrink-0 text-nk-accent"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={() => {
                setEditing(null);
                setPendingRole(null);
              }}
            >
              {t("cancel")}
            </Button>
            <Button
              size="sm"
              disabled={!pendingRole || isSaving}
              onClick={saveRole}
            >
              {isSaving && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              {isSaving ? t("saving") : t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPageShell>
  );
}
