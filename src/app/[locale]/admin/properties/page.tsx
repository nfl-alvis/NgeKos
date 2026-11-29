"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertCircle,
  ArrowUpRight,
  Ban,
  Building2,
  DoorOpen,
  Eye,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import AdminPageShell, {
  RowActions,
  useAdminToast,
} from "@/components/admin/AdminPageShell";
import { useSession } from "@/components/SessionProvider";
import { StatusBadge, type StatusColor } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { getKosImage } from "@/lib/kosImages";
import { cn, formatDistance, formatIDR } from "@/lib/utils";

type ApiPropertyStatus = "DRAFT" | "PENDING" | "VERIFIED" | "REJECTED" | "INACTIVE";
type FilterTab = "all" | "active" | "disabled" | "review" | "deleted";

interface AdminPropertyRoomType {
  id: string;
  name: string;
  pricePerMonth: number;
  sizeM2: number | null;
  capacity: number;
  total: number;
  available: number;
  occupied: number;
  reserved: number;
  maintenance: number;
}

interface AdminPropertyFacility {
  key: string;
  nameId: string;
  nameEn: string;
}

interface AdminPropertyItem {
  id: string;
  slug: string;
  name: string;
  city: string;
  district: string;
  address: string;
  gender: "MIXED" | "MALE" | "FEMALE" | string;
  status: ApiPropertyStatus | string;
  rejectionNote: string | null;
  depositAmount: number | null;
  minPrice: number;
  distanceToCampusM: number | null;
  rating: number;
  reviewCount: number;
  updatedAt: string;
  deletedAt: string | null;
  deleteReason: string | null;
  activeAgreements: number;
  totalRooms: number;
  availableRooms: number;
  occupiedRooms: number;
  owner: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
  } | null;
  images: Array<{ id: string; url: string; isCover: boolean }>;
  facilities: AdminPropertyFacility[];
  roomTypes: AdminPropertyRoomType[];
}

function resolveCoverImage(item: AdminPropertyItem): string {
  const uploaded = item.images.find(
    (img) =>
      Boolean(img.url) &&
      !img.url.includes("/storage/v1/object/public/property-images/defaults/"),
  );
  return uploaded?.url || getKosImage(item.slug || item.name, "main");
}

function getStatusBadgeMeta(
  item: AdminPropertyItem,
  t: ReturnType<typeof useTranslations<"admin.properties">>,
): { label: string; color: StatusColor } {
  if (item.deletedAt) return { label: t("stDeleted"), color: "red" };
  switch (item.status) {
    case "VERIFIED":
      return { label: t("stActive"), color: "green" };
    case "INACTIVE":
      return { label: t("stDisabled"), color: "yellow" };
    case "PENDING":
      return { label: t("stPending"), color: "blue" };
    case "REJECTED":
      return { label: t("stRejected"), color: "red" };
    default:
      return { label: t("stDraft"), color: "gray" };
  }
}

function getGenderLabel(
  gender: string,
  t: ReturnType<typeof useTranslations<"admin.properties">>,
): string {
  switch (gender.toUpperCase()) {
    case "MALE":
      return t("genderMale");
    case "FEMALE":
      return t("genderFemale");
    default:
      return t("genderMixed");
  }
}

function PropertyThumb({
  item,
  size = "sm",
}: {
  item: AdminPropertyItem;
  size?: "sm" | "lg";
}) {
  const fallback = getKosImage(item.slug || item.name, "main");
  const dimensions =
    size === "lg" ? "h-16 w-24" : "h-10 w-13";
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolveCoverImage(item)}
      alt={item.name}
      width={size === "lg" ? 96 : 52}
      height={size === "lg" ? 64 : 40}
      onError={(e) => {
        if (e.currentTarget.src !== window.location.origin + fallback) {
          e.currentTarget.src = fallback;
        }
      }}
      className={cn(
        dimensions,
        "shrink-0 rounded-md object-cover ring-1 ring-nk-border",
      )}
    />
  );
}

function OccupancyMeter({
  occupied,
  total,
}: {
  occupied: number;
  total: number;
}) {
  const pct = total > 0 ? Math.min(100, Math.round((occupied / total) * 100)) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-nk-border">
        <div
          className="h-full rounded-full bg-nk-accent transition-[width]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs text-nk-text-muted tabular-nums">{pct}%</span>
    </div>
  );
}

function PropertyMenuItems({
  item,
  t,
  busyId,
  onInspect,
  onToggle,
  onRequestDelete,
}: {
  item: AdminPropertyItem;
  t: ReturnType<typeof useTranslations<"admin.properties">>;
  busyId: string | null;
  onInspect: (item: AdminPropertyItem) => void;
  onToggle: (item: AdminPropertyItem, next: "enable" | "disable") => void;
  onRequestDelete: (item: AdminPropertyItem) => void;
}) {
  const isDeleted = Boolean(item.deletedAt);
  const isBusy = busyId === item.id;

  return (
    <>
      <DropdownMenuItem
        className="flex items-center gap-2"
        onSelect={() => onInspect(item)}
      >
        <Eye className="size-4" aria-hidden="true" />
        {t("actInspect")}
      </DropdownMenuItem>

      {!isDeleted && item.status === "VERIFIED" && (
        <DropdownMenuItem asChild>
          <Link href={`/kost/${item.slug}`} className="flex items-center gap-2">
            <Building2 className="size-4" aria-hidden="true" />
            {t("actView")}
          </Link>
        </DropdownMenuItem>
      )}

      {!isDeleted && item.status === "PENDING" && (
        <DropdownMenuItem asChild>
          <Link href="/admin/verification" className="flex items-center gap-2">
            <ShieldCheck className="size-4" aria-hidden="true" />
            {t("actReviewQueue")}
          </Link>
        </DropdownMenuItem>
      )}

      {!isDeleted && (
        <DropdownMenuItem asChild>
          <Link
            href={`/admin/rooms?property=${encodeURIComponent(item.slug)}`}
            className="flex items-center gap-2"
          >
            <DoorOpen className="size-4" aria-hidden="true" />
            {t("actRooms")}
          </Link>
        </DropdownMenuItem>
      )}

      {!isDeleted &&
        (item.status === "VERIFIED" || item.status === "INACTIVE") && (
          <>
            <DropdownMenuSeparator />
            {item.status === "VERIFIED" ? (
              <DropdownMenuItem
                disabled={isBusy}
                className="flex items-center gap-2"
                onSelect={() => onToggle(item, "disable")}
              >
                <Ban className="size-4" aria-hidden="true" />
                {t("actDisable")}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                disabled={isBusy}
                className="flex items-center gap-2"
                onSelect={() => onToggle(item, "enable")}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                {t("actEnable")}
              </DropdownMenuItem>
            )}
          </>
        )}

      {!isDeleted && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={isBusy}
            variant="destructive"
            className="flex items-center gap-2"
            onSelect={() => onRequestDelete(item)}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {t("actDelete")}
          </DropdownMenuItem>
        </>
      )}
    </>
  );
}

function PropertiesLoadingSkeleton({
  title,
}: {
  title: string;
}) {
  return (
    <AdminPageShell
      title={title}
      badge={<Skeleton className="h-5 w-20 rounded-full" />}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-36 rounded-lg" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
      }
    >
      <div aria-busy="true" className="space-y-8">
        {/* 4-cell KPI summary skeleton */}
        <Card className="grid grid-cols-1 divide-y divide-nk-border overflow-hidden sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2.5 px-5 py-4">
              <Skeleton className="h-3.5 w-28" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-3 w-40" />
            </div>
          ))}
        </Card>

        {/* Property Directory full-card skeleton */}
        <Card>
          <CardHeader className="flex flex-col gap-4 border-b border-nk-border px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0 space-y-1.5">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-3.5 w-72 max-w-full" />
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
              <Skeleton className="h-9 w-full sm:w-56" />
              <Skeleton className="h-9 w-80 max-w-full" />
            </div>
          </CardHeader>
          <CardContent className="divide-y divide-nk-border p-0">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-4 px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <Skeleton className="h-10 w-13 shrink-0" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                </div>
                <div className="hidden space-y-1.5 md:block">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <div className="hidden space-y-1.5 lg:block">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-2 w-24" />
                </div>
                <div className="hidden space-y-1.5 sm:block">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <Skeleton className="h-6 w-16 rounded-full" />
                <Skeleton className="size-8 rounded-md" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AdminPageShell>
  );
}

async function fetchPropertiesSnapshot(): Promise<
  { kind: "ok"; items: AdminPropertyItem[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/properties", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) {
      return { kind: "auth" };
    }
    if (!res.ok) {
      return { kind: "server" };
    }
    const json = (await res.json()) as { data?: AdminPropertyItem[] };
    return {
      kind: "ok",
      items: Array.isArray(json.data) ? json.data : [],
    };
  } catch {
    return { kind: "server" };
  }
}

export default function AdminPropertiesPage() {
  const t = useTranslations("admin.properties");
  const locale = useLocale();
  const { show } = useAdminToast();
  const { user, login } = useSession();

  const [propertiesList, setPropertiesList] = useState<AdminPropertyItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);

  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState<FilterTab>("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [detail, setDetail] = useState<AdminPropertyItem | null>(null);
  const [deleting, setDeleting] = useState<AdminPropertyItem | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState(false);
  const [deleteApiError, setDeleteApiError] = useState<string | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const applyFetchResult = useCallback(
    (
      outcome:
        | { kind: "ok"; items: AdminPropertyItem[] }
        | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setPropertiesList(outcome.items);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setPropertiesList([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const loadProperties = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchPropertiesSnapshot();
    applyFetchResult(outcome);
  }, [applyFetchResult]);

  useEffect(() => {
    let active = true;
    fetchPropertiesSnapshot().then((outcome) => {
      if (active) applyFetchResult(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyFetchResult]);

  const counts = useMemo(() => {
    const active = propertiesList.filter(
      (p) => !p.deletedAt && p.status === "VERIFIED",
    ).length;
    const disabled = propertiesList.filter(
      (p) => !p.deletedAt && p.status === "INACTIVE",
    ).length;
    const review = propertiesList.filter(
      (p) =>
        !p.deletedAt &&
        (p.status === "PENDING" ||
          p.status === "REJECTED" ||
          p.status === "DRAFT"),
    ).length;
    const deleted = propertiesList.filter((p) => Boolean(p.deletedAt)).length;
    const allLive = propertiesList.filter((p) => !p.deletedAt).length;

    const liveItems = propertiesList.filter((p) => !p.deletedAt);
    const totalRooms = liveItems.reduce((sum, p) => sum + p.totalRooms, 0);
    const availableRooms = liveItems.reduce(
      (sum, p) => sum + p.availableRooms,
      0,
    );
    const occupiedRooms = liveItems.reduce(
      (sum, p) => sum + p.occupiedRooms,
      0,
    );
    const occupancyPct =
      totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;

    return {
      allLive,
      active,
      disabled,
      review,
      deleted,
      totalRooms,
      availableRooms,
      occupiedRooms,
      occupancyPct,
      offSearch: disabled + review + deleted,
    };
  }, [propertiesList]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return propertiesList
      .filter((p) => {
        if (statusTab === "deleted") return Boolean(p.deletedAt);
        if (p.deletedAt) return false;
        if (statusTab === "active") return p.status === "VERIFIED";
        if (statusTab === "disabled") return p.status === "INACTIVE";
        if (statusTab === "review") {
          return (
            p.status === "PENDING" ||
            p.status === "REJECTED" ||
            p.status === "DRAFT"
          );
        }
        return true;
      })
      .filter((p) => {
        if (!q) return true;
        return [
          p.name,
          p.city,
          p.district,
          p.slug,
          p.owner?.fullName,
          p.owner?.email,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [propertiesList, statusTab, search]);

  const filterTabs: { id: FilterTab; label: string; count: number }[] = [
    { id: "all", label: t("filterAll"), count: counts.allLive },
    { id: "active", label: t("filterActive"), count: counts.active },
    { id: "disabled", label: t("filterDisabled"), count: counts.disabled },
    { id: "review", label: t("filterReview"), count: counts.review },
    { id: "deleted", label: t("filterDeleted"), count: counts.deleted },
  ];

  const handleToggle = async (
    item: AdminPropertyItem,
    next: "enable" | "disable",
  ) => {
    const nextStatus = next === "disable" ? "INACTIVE" : "VERIFIED";
    const previousStatus = item.status;

    setBusyId(item.id);
    setPropertiesList((prev) =>
      prev.map((row) =>
        row.id === item.id ? { ...row, status: nextStatus } : row,
      ),
    );
    if (detail?.id === item.id) {
      setDetail({ ...item, status: nextStatus });
    }

    try {
      const res = await fetch(`/api/properties/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (!res.ok) {
        throw new Error("PATCH failed");
      }

      show(
        next === "disable"
          ? t("toastDisabled", { name: item.name })
          : t("toastEnabled", { name: item.name }),
      );
    } catch {
      setPropertiesList((prev) =>
        prev.map((row) =>
          row.id === item.id ? { ...row, status: previousStatus } : row,
        ),
      );
      if (detail?.id === item.id) {
        setDetail({ ...item, status: previousStatus });
      }
      show(t("toastUpdateError", { name: item.name }), "error");
    } finally {
      setBusyId(null);
    }
  };

  const openDeleteDialog = (item: AdminPropertyItem) => {
    setDeleting(item);
    setReason("");
    setReasonError(false);
    setDeleteApiError(null);
  };

  const confirmDelete = async () => {
    if (!deleting || deletingBusy) return;
    if (reason.trim().length < 10) {
      setReasonError(true);
      return;
    }

    const target = deleting;
    const trimmedReason = reason.trim();
    setDeletingBusy(true);
    setDeleteApiError(null);

    try {
      const res = await fetch(`/api/properties/${target.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: trimmedReason }),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as {
          error?: { code?: string; message?: string };
        } | null;
        if (
          res.status === 409 ||
          errJson?.error?.code === "ACTIVE_TENANCY"
        ) {
          setDeleteApiError(
            t("deleteTenancyBlocked", {
              count: Math.max(1, target.activeAgreements),
            }),
          );
        } else {
          setDeleteApiError(t("toastDeleteError", { name: target.name }));
        }
        return;
      }

      const nowIso = new Date().toISOString();
      setPropertiesList((prev) =>
        prev.map((row) =>
          row.id === target.id
            ? {
                ...row,
                status: "INACTIVE",
                deletedAt: nowIso,
                deleteReason: trimmedReason,
              }
            : row,
        ),
      );
      if (detail?.id === target.id) {
        setDetail(null);
      }
      show(t("toastDeleted", { name: target.name }));
      setDeleting(null);
      setReason("");
      setReasonError(false);
    } catch {
      setDeleteApiError(t("toastDeleteError", { name: target.name }));
    } finally {
      setDeletingBusy(false);
    }
  };

  const roleDisplay = user
    ? user.role === "owner"
      ? t("roleOwner")
      : t("roleUser")
    : "";

  if (isLoading) {
    return <PropertiesLoadingSkeleton title={t("title")} />;
  }

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        <StatusBadge
          color={counts.active > 0 ? "green" : "gray"}
          className="tabular-nums"
        >
          {t("badgeActive", { count: counts.active })}
        </StatusBadge>
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" href="/admin/verification">
            {t("verificationLink")}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={loadProperties}
            disabled={isLoading}
          >
            <RefreshCw
              className={cn("size-3.5", isLoading && "animate-spin")}
              aria-hidden="true"
            />
            {t("refreshBtn")}
          </Button>
        </div>
      }
    >
      {/* Non-admin guard banner */}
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

      {/* Server fetch error banner */}
      {authError === "server" && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
        >
          <span className="flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {t("loadError")}
          </span>
          <Button variant="outline" size="sm" onClick={loadProperties}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {t("retryBtn")}
          </Button>
        </div>
      )}

      {/* Unified hairline-divided portfolio KPI summary */}
      <section
        aria-label={t("title")}
        className="mb-8 grid grid-cols-1 divide-y divide-nk-border overflow-hidden rounded-lg border border-nk-border bg-nk-surface sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0"
      >
        <div className="px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-nk-text-muted">
              {t("statActive")}
            </p>
            {counts.active > 0 && (
              <span
                className="size-2 rounded-full bg-[#2F6B3C]"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {counts.active}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted">
            {t("statActiveNote")}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statRooms")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {counts.totalRooms}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {t("statRoomsNote", {
              vacant: counts.availableRooms,
              occupied: counts.occupiedRooms,
            })}
          </p>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs font-medium text-nk-text-muted">
            {t("statOccupancy")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {counts.occupancyPct}%
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {t("statOccupancyNote", {
              occupied: counts.occupiedRooms,
              total: counts.totalRooms,
            })}
          </p>
        </div>

        <div className="px-5 py-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-nk-text-muted">
              {t("statOffSearch")}
            </p>
            {counts.review > 0 && (
              <span
                className="size-2 rounded-full bg-[#8A6A1F]"
                aria-hidden="true"
              />
            )}
          </div>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
            {counts.offSearch}
          </p>
          <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
            {t("statOffSearchNote", {
              disabled: counts.disabled,
              review: counts.review,
              deleted: counts.deleted,
            })}
          </p>
        </div>
      </section>

      {/* Primary property directory surface */}
      <section className="min-w-0 overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
        <div className="flex flex-col gap-4 border-b border-nk-border px-5 py-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="min-w-0 max-w-sm">
            <h2 className="text-lg font-semibold tracking-tight text-nk-text">
              {t("listTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-nk-text-muted">
              {t("listSubtitle")}
            </p>
          </div>

          <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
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
                className="h-9 w-full pl-9 pr-8 sm:w-56"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label={t("clearSearch")}
                  className="absolute right-2 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm text-nk-text-muted hover:text-nk-text focus-visible:outline-2 focus-visible:outline-nk-accent"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              role="tablist"
              aria-label={t("filterLabel")}
              className="inline-flex flex-wrap gap-1 rounded-lg border border-nk-border bg-nk-warm p-1 sm:flex-nowrap sm:gap-0"
            >
              {filterTabs.map((tab) => {
                const active = statusTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setStatusTab(tab.id)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors tabular-nums focus-visible:outline-2 focus-visible:outline-nk-accent",
                      active
                        ? "bg-nk-surface text-nk-text shadow-xs ring-1 ring-nk-border"
                        : "text-[#57534E] hover:text-nk-text",
                    )}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Building2
              className="mx-auto mb-2.5 size-6 text-nk-text-muted"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-nk-text">{t("emptyTitle")}</p>
            <p className="mx-auto mt-1 max-w-md text-xs text-nk-text-muted">
              {t("emptySubtitle")}
            </p>
            {(search || statusTab !== "all") && (
              <div className="mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setStatusTab("all");
                  }}
                >
                  {t("emptyReset")}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Mobile & tablet cards (<lg) */}
            <div className="divide-y divide-nk-border lg:hidden">
              {rows.map((item) => {
                const badgeMeta = getStatusBadgeMeta(item, t);
                const loc = [item.district, item.city].filter(Boolean).join(", ");
                return (
                  <article key={item.id} className="space-y-3 px-4 py-4">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setDetail(item)}
                        className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-2 focus-visible:outline-nk-accent"
                      >
                        <PropertyThumb item={item} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-nk-text">
                            {item.name}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {loc || "—"} · {getGenderLabel(item.gender, t)}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <StatusBadge color={badgeMeta.color}>
                          {badgeMeta.label}
                        </StatusBadge>
                        <RowActions ariaLabel={`${t("colAction")}: ${item.name}`}>
                          <PropertyMenuItems
                            item={item}
                            t={t}
                            busyId={busyId}
                            onInspect={setDetail}
                            onToggle={handleToggle}
                            onRequestDelete={openDeleteDialog}
                          />
                        </RowActions>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="text-nk-text-muted">{t("colOwner")}</p>
                        <p className="truncate font-medium text-nk-text">
                          {item.owner?.fullName || "—"}
                        </p>
                        <p className="truncate text-nk-text-muted">
                          {item.owner?.email || item.owner?.phone || "—"}
                        </p>
                      </div>
                      <div className="min-w-0 text-right tabular-nums">
                        <p className="text-nk-text-muted">{t("colPrice")}</p>
                        <p className="font-semibold text-nk-text">
                          {formatIDR(item.minPrice)}
                          <span className="font-normal text-nk-text-muted">
                            {t("perMonth")}
                          </span>
                        </p>
                        <p className="inline-flex items-center justify-end gap-1 text-nk-text-muted">
                          {item.reviewCount > 0 ? (
                            <>
                              <Star
                                className="size-3 fill-[#B47D18] text-[#B47D18]"
                                aria-hidden="true"
                              />
                              {item.rating.toFixed(1)} ({item.reviewCount})
                            </>
                          ) : (
                            t("noReviews")
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="font-medium text-nk-text tabular-nums">
                          {t("roomsVacant", {
                            vacant: item.availableRooms,
                            total: item.totalRooms,
                          })}
                        </span>
                        <OccupancyMeter
                          occupied={item.occupiedRooms}
                          total={item.totalRooms}
                        />
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDetail(item)}
                      >
                        {t("actInspect")}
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
                  <TableRow className="border-b border-nk-border bg-nk-bg/60 text-xs text-nk-text-muted hover:bg-transparent">
                    <TableHead className="w-[33%] px-5 py-3 font-medium">
                      {t("colProperty")}
                    </TableHead>
                    <TableHead className="w-[17%] px-3 py-3 font-medium">
                      {t("colOwner")}
                    </TableHead>
                    <TableHead className="w-[17%] px-3 py-3 font-medium">
                      {t("colRooms")}
                    </TableHead>
                    <TableHead className="w-[15%] px-3 py-3 font-medium">
                      {t("colPrice")}
                    </TableHead>
                    <TableHead className="w-[11%] px-3 py-3 font-medium">
                      {t("colStatus")}
                    </TableHead>
                    <TableHead className="w-[7%] px-4 py-3 text-right font-medium">
                      <span className="sr-only">{t("colAction")}</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((item) => {
                    const badgeMeta = getStatusBadgeMeta(item, t);
                    const loc = [item.district, item.city]
                      .filter(Boolean)
                      .join(", ");
                    return (
                      <TableRow
                        key={item.id}
                        className="border-b border-nk-border last:border-b-0 hover:bg-nk-warm/40"
                      >
                        <TableCell className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <PropertyThumb item={item} />
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => setDetail(item)}
                                className="block max-w-full truncate text-left font-medium text-nk-text hover:underline focus-visible:outline-2 focus-visible:outline-nk-accent"
                              >
                                {item.name}
                              </button>
                              <p className="truncate text-xs text-nk-text-muted">
                                {loc || "—"} · {getGenderLabel(item.gender, t)}
                              </p>
                            </div>
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3.5">
                          <p className="truncate font-medium text-nk-text">
                            {item.owner?.fullName || "—"}
                          </p>
                          <p className="truncate text-xs text-nk-text-muted">
                            {item.owner?.email || item.owner?.phone || "—"}
                          </p>
                        </TableCell>

                        <TableCell className="px-3 py-3.5">
                          <div className="space-y-1">
                            <p className="text-xs font-medium text-nk-text tabular-nums">
                              {t("roomsVacant", {
                                vacant: item.availableRooms,
                                total: item.totalRooms,
                              })}
                            </p>
                            <OccupancyMeter
                              occupied={item.occupiedRooms}
                              total={item.totalRooms}
                            />
                          </div>
                        </TableCell>

                        <TableCell className="px-3 py-3.5 tabular-nums">
                          <p className="font-medium whitespace-nowrap text-nk-text">
                            {formatIDR(item.minPrice)}
                            <span className="text-xs font-normal text-nk-text-muted">
                              {t("perMonth")}
                            </span>
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-nk-text-muted">
                            {item.reviewCount > 0 ? (
                              <>
                                <Star
                                  className="size-3 shrink-0 fill-[#B47D18] text-[#B47D18]"
                                  aria-hidden="true"
                                />
                                <span>
                                  {item.rating.toFixed(1)} ({item.reviewCount})
                                </span>
                              </>
                            ) : (
                              <span>{t("noReviews")}</span>
                            )}
                          </p>
                        </TableCell>

                        <TableCell className="px-3 py-3.5">
                          <div className="space-y-1">
                            <StatusBadge color={badgeMeta.color}>
                              {badgeMeta.label}
                            </StatusBadge>
                            {item.deletedAt && item.deleteReason && (
                              <p
                                title={item.deleteReason}
                                className="truncate text-xs text-[#9C3B32]"
                              >
                                {item.deleteReason}
                              </p>
                            )}
                          </div>
                        </TableCell>

                        <TableCell className="px-4 py-3.5 text-right">
                          <div className="inline-flex justify-end">
                            <RowActions ariaLabel={`${t("colAction")}: ${item.name}`}>
                              <PropertyMenuItems
                                item={item}
                                t={t}
                                busyId={busyId}
                                onInspect={setDetail}
                                onToggle={handleToggle}
                                onRequestDelete={openDeleteDialog}
                              />
                            </RowActions>
                          </div>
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

      {/* Property Snapshot / Inspection Dialog */}
      <Dialog open={detail !== null} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[88vh] overflow-y-auto border-nk-border bg-nk-surface sm:max-w-lg">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="pr-6">{t("detailTitle")}</DialogTitle>
                <DialogDescription>
                  {[detail.district, detail.city].filter(Boolean).join(", ")} ·{" "}
                  {getGenderLabel(detail.gender, t)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <PropertyThumb item={detail} size="lg" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-base font-semibold text-nk-text">
                      {detail.name}
                    </p>
                    <p className="text-xs text-nk-text-muted">
                      {detail.address}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {(() => {
                        const badge = getStatusBadgeMeta(detail, t);
                        return (
                          <StatusBadge color={badge.color}>
                            {badge.label}
                          </StatusBadge>
                        );
                      })()}
                      {detail.distanceToCampusM != null &&
                        detail.distanceToCampusM > 0 && (
                          <span className="text-xs text-nk-text-muted tabular-nums">
                            {t("detailDistance", {
                              distance: formatDistance(detail.distanceToCampusM),
                            })}
                          </span>
                        )}
                    </div>
                  </div>
                </div>

                {detail.activeAgreements > 0 && !detail.deletedAt && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-[#EAD9A8] bg-[#FBF3DC] px-3.5 py-2.5 text-xs text-[#6B5014]">
                    <AlertCircle
                      className="mt-0.5 size-4 shrink-0 text-[#8A6A1F]"
                      aria-hidden="true"
                    />
                    <span>
                      {t("detailActiveTenants", {
                        count: detail.activeAgreements,
                      })}
                    </span>
                  </div>
                )}

                {detail.deletedAt && detail.deleteReason && (
                  <div className="rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] px-3.5 py-2.5 text-xs text-[#9C3B32]">
                    {t("detailDeleteReason", { reason: detail.deleteReason })}
                  </div>
                )}

                {!detail.deletedAt &&
                  detail.status === "REJECTED" &&
                  detail.rejectionNote && (
                    <div className="rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] px-3.5 py-2.5 text-xs text-[#9C3B32]">
                      {t("detailRejectionNote", { note: detail.rejectionNote })}
                    </div>
                  )}

                {/* Owner & financial snapshot */}
                <div className="grid grid-cols-1 gap-3 rounded-lg border border-nk-border bg-nk-bg/60 p-3.5 text-xs sm:grid-cols-2">
                  <div className="min-w-0">
                    <p className="text-nk-text-muted">{t("detailOwner")}</p>
                    <p className="mt-0.5 truncate font-medium text-nk-text">
                      {detail.owner?.fullName || "—"}
                    </p>
                    <p className="truncate text-nk-text-muted">
                      {detail.owner?.email || detail.owner?.phone || "—"}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-nk-text-muted">{t("detailDeposit")}</p>
                    <p className="mt-0.5 font-medium text-nk-text tabular-nums">
                      {detail.depositAmount != null && detail.depositAmount > 0
                        ? formatIDR(detail.depositAmount)
                        : t("detailNoDeposit")}
                    </p>
                    <p className="text-nk-text-muted tabular-nums">
                      {formatIDR(detail.minPrice)}
                      {t("perMonth")}
                    </p>
                  </div>
                </div>

                {/* Room types */}
                {detail.roomTypes.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-medium text-nk-text-muted">
                      {t("detailRoomTypes")}
                    </p>
                    <div className="divide-y divide-nk-border overflow-hidden rounded-lg border border-nk-border">
                      {detail.roomTypes.map((rt) => (
                        <div
                          key={rt.id}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-nk-text">
                              {rt.name}
                            </p>
                            <p className="text-nk-text-muted tabular-nums">
                              {t("roomsVacant", {
                                vacant: rt.available,
                                total: rt.total,
                              })}
                              {rt.sizeM2 ? ` · ${rt.sizeM2} m²` : ""}
                            </p>
                          </div>
                          <p className="shrink-0 font-semibold text-nk-text tabular-nums">
                            {formatIDR(rt.pricePerMonth)}
                            <span className="font-normal text-nk-text-muted">
                              {t("perMonth")}
                            </span>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Facilities */}
                {detail.facilities.length > 0 && (
                  <div>
                    <p className="mb-2 text-xs font-medium text-nk-text-muted">
                      {t("detailFacilities")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {detail.facilities.slice(0, 8).map((f) => (
                        <span
                          key={f.key}
                          className="rounded-md border border-nk-border bg-nk-warm px-2 py-0.5 text-xs text-nk-text"
                        >
                          {locale === "id" ? f.nameId : f.nameEn}
                        </span>
                      ))}
                      {detail.facilities.length > 8 && (
                        <span className="rounded-md border border-nk-border bg-nk-surface px-2 py-0.5 text-xs text-nk-text-muted tabular-nums">
                          {t("moreCount", {
                            count: detail.facilities.length - 8,
                          })}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 pt-2">
                {!detail.deletedAt && detail.status === "VERIFIED" && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === detail.id}
                    onClick={() => handleToggle(detail, "disable")}
                  >
                    <Ban className="size-3.5" aria-hidden="true" />
                    {t("actDisable")}
                  </Button>
                )}
                {!detail.deletedAt && detail.status === "INACTIVE" && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busyId === detail.id}
                    onClick={() => handleToggle(detail, "enable")}
                  >
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    {t("actEnable")}
                  </Button>
                )}
                {!detail.deletedAt && detail.status === "VERIFIED" && (
                  <Button
                    variant="outline"
                    size="sm"
                    href={`/kost/${detail.slug}`}
                  >
                    {t("actView")}
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
                <Button size="sm" onClick={() => setDetail(null)}>
                  {t("detailClose")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete confirmation dialog - mandatory reason & tenancy guard */}
      <Dialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o && !deletingBusy) {
            setDeleting(null);
            setDeleteApiError(null);
          }
        }}
      >
        <DialogContent
          className="border-nk-border bg-nk-surface sm:max-w-md"
          key={deleting?.id ?? "none"}
        >
          <DialogHeader>
            <DialogTitle>{t("deleteTitle")}</DialogTitle>
            <DialogDescription>
              {t("deleteBody", { name: deleting?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>

          {deleting && deleting.activeAgreements > 0 && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] px-3.5 py-2.5 text-xs text-[#9C3B32]"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>
                {t("deleteTenancyBlocked", { count: deleting.activeAgreements })}
              </span>
            </div>
          )}

          {deleteApiError && (!deleting || deleting.activeAgreements === 0) && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] px-3.5 py-2.5 text-xs text-[#9C3B32]"
            >
              <AlertCircle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{deleteApiError}</span>
            </div>
          )}

          <div className="grid gap-2">
            <Label htmlFor="del-reason">{t("deleteReason")}</Label>
            <Textarea
              id="del-reason"
              value={reason}
              disabled={
                deletingBusy || (deleting !== null && deleting.activeAgreements > 0)
              }
              onChange={(e) => {
                setReason(e.target.value);
                if (reasonError) setReasonError(false);
              }}
              placeholder={t("deleteReasonPlaceholder")}
              rows={3}
              aria-invalid={reasonError}
            />
            {reasonError && (
              <p className="text-xs text-[#9C3B32]">
                {t("deleteReasonRequired")}
              </p>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              disabled={deletingBusy}
              onClick={() => setDeleting(null)}
            >
              {t("cancel")}
            </Button>
            <Button
              disabled={
                deletingBusy || (deleting !== null && deleting.activeAgreements > 0)
              }
              className="bg-[#9C3B32] text-white hover:bg-[#7f2f28]"
              onClick={confirmDelete}
            >
              {deletingBusy && (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              )}
              {deletingBusy ? t("deletingBtn") : t("deleteConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPageShell>
  );
}
