"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  ChevronDown,
  DoorOpen,
  Lock,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import AdminPageShell, { useAdminToast } from "@/components/admin/AdminPageShell";
import { useSession } from "@/components/SessionProvider";
import { StatusBadge, type StatusColor } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatIDR } from "@/lib/utils";

type RoomStatusApi = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "MAINTENANCE";
type EditableRoomStatus = "AVAILABLE" | "OCCUPIED" | "MAINTENANCE";
type StatusFilter = "all" | RoomStatusApi;

interface AdminPropertySummary {
  id: string;
  slug: string;
  name: string;
  city: string;
  district: string;
  status: string;
  deletedAt: string | null;
  totalRooms: number;
  availableRooms: number;
  owner: { fullName: string | null; email: string | null } | null;
}

interface RoomUnitDto {
  id: string;
  number: string;
  floor: string | null;
  orientation: string | null;
  status: RoomStatusApi | string;
  roomType: {
    id: string;
    name: string;
    pricePerMonth: string | number;
    sizeM2: string | number | null;
  } | null;
}

interface RoomUnitItem {
  id: string;
  number: string;
  floor: string | null;
  status: RoomStatusApi;
  typeId: string;
  typeName: string;
  pricePerMonth: number;
  sizeM2: number | null;
}

function normalizeStatus(status: string): RoomStatusApi {
  if (
    status === "AVAILABLE" ||
    status === "OCCUPIED" ||
    status === "RESERVED" ||
    status === "MAINTENANCE"
  ) {
    return status;
  }
  return "MAINTENANCE";
}

function mapRoomUnit(dto: RoomUnitDto, fallbackTypeName: string): RoomUnitItem {
  return {
    id: dto.id,
    number: dto.number,
    floor: dto.floor,
    status: normalizeStatus(dto.status),
    typeId: dto.roomType?.id ?? "standard",
    typeName: dto.roomType?.name || fallbackTypeName,
    pricePerMonth: Number(dto.roomType?.pricePerMonth || 0),
    sizeM2: dto.roomType?.sizeM2 != null ? Number(dto.roomType.sizeM2) : null,
  };
}

function statusBadgeMeta(
  status: RoomStatusApi,
  t: ReturnType<typeof useTranslations<"admin.rooms">>,
): { label: string; color: StatusColor } {
  switch (status) {
    case "AVAILABLE":
      return { label: t("stKosong"), color: "green" };
    case "OCCUPIED":
      return { label: t("stTerisi"), color: "blue" };
    case "RESERVED":
      return { label: t("stDipesan"), color: "yellow" };
    case "MAINTENANCE":
      return { label: t("stMaintenance"), color: "red" };
  }
}

async function fetchPropertiesSnapshot(): Promise<
  | { kind: "ok"; items: AdminPropertySummary[] }
  | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/properties", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };
    const json = (await res.json()) as { data?: AdminPropertySummary[] };
    const live = Array.isArray(json.data)
      ? json.data.filter((p) => !p.deletedAt)
      : [];
    return { kind: "ok", items: live };
  } catch {
    return { kind: "server" };
  }
}

async function fetchRoomsSnapshot(
  propertyId: string,
  fallbackTypeName: string,
): Promise<
  { kind: "ok"; units: RoomUnitItem[] } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch(`/api/properties/${propertyId}/rooms`, {
      cache: "no-store",
    });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };
    const json = (await res.json()) as { data?: RoomUnitDto[] };
    const list = Array.isArray(json.data)
      ? json.data
          .map((dto) => mapRoomUnit(dto, fallbackTypeName))
          .sort((a, b) =>
            a.number.localeCompare(b.number, undefined, {
              numeric: true,
              sensitivity: "base",
            }),
          )
      : [];
    return { kind: "ok", units: list };
  } catch {
    return { kind: "server" };
  }
}

function RoomsKpiAndMatrixSkeleton() {
  return (
    <div aria-busy="true" className="space-y-8">
      {/* 4-cell KPI strip skeleton */}
      <Card className="grid grid-cols-1 divide-y divide-nk-border overflow-hidden sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2.5 px-5 py-4">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-7 w-14" />
            <Skeleton className="h-3 w-40" />
          </div>
        ))}
      </Card>

      {/* Room Matrix full-card skeleton */}
      <Card>
        <CardHeader className="space-y-4 border-b border-nk-border px-5 py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-3.5 w-64 max-w-full" />
            </div>
            <Skeleton className="h-9 w-full sm:w-64" />
          </div>
          <div className="flex flex-col gap-2 border-t border-nk-border/70 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <Skeleton className="h-9 w-full sm:w-56" />
            <Skeleton className="h-9 w-80 max-w-full" />
          </div>
        </CardHeader>
        <CardContent className="space-y-6 p-5">
          {[0, 1].map((group) => (
            <div key={group} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3.5 w-20" />
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {[0, 1, 2, 3, 4, 5].map((tile) => (
                  <div
                    key={tile}
                    className="space-y-3 rounded-lg border border-nk-border bg-nk-surface px-3.5 py-3"
                  >
                    <div className="flex items-center justify-between">
                      <Skeleton className="h-4 w-12" />
                      <Skeleton className="size-6 rounded-md" />
                    </div>
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function RoomsPageSkeleton({ title }: { title: string }) {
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
      <RoomsKpiAndMatrixSkeleton />
    </AdminPageShell>
  );
}

function RoomUnitTile({
  unit,
  t,
  isUpdating,
  onUpdateStatus,
}: {
  unit: RoomUnitItem;
  t: ReturnType<typeof useTranslations<"admin.rooms">>;
  isUpdating: boolean;
  onUpdateStatus: (unit: RoomUnitItem, next: EditableRoomStatus) => void;
}) {
  const badge = statusBadgeMeta(unit.status, t);
  const isReserved = unit.status === "RESERVED";
  const isMaintenance = unit.status === "MAINTENANCE";

  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 rounded-lg border px-3.5 py-3 transition-colors",
        isMaintenance
          ? "border-[#EBC4C0] bg-[#FAEAE8]/35"
          : "border-nk-border bg-nk-surface",
        !isReserved && !isUpdating && "hover:border-nk-text/30",
        isUpdating && "opacity-65",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-nk-text tabular-nums">
            {unit.number}
          </p>
          {unit.floor ? (
            <p className="text-xs text-nk-text-muted tabular-nums">
              {t("floorLabel", { floor: unit.floor })}
            </p>
          ) : null}
        </div>

        {isReserved ? (
          <span
            title={t("reservedHoldNote")}
            aria-label={t("reservedHoldNote")}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-[#8A6A1F]"
          >
            <Lock className="size-3.5" aria-hidden="true" />
          </span>
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={isUpdating}
              aria-label={t("changeStatusAria", { number: unit.number })}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-transparent text-nk-text-muted transition-colors hover:border-nk-border hover:bg-nk-warm hover:text-nk-text focus-visible:outline-2 focus-visible:outline-nk-accent disabled:pointer-events-none"
            >
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {(
                [
                  { value: "AVAILABLE", label: t("stKosong") },
                  { value: "OCCUPIED", label: t("stTerisi") },
                  { value: "MAINTENANCE", label: t("stMaintenance") },
                ] as const
              ).map((option) => {
                const selected = unit.status === option.value;
                return (
                  <DropdownMenuItem
                    key={option.value}
                    onSelect={() => {
                      if (!selected) onUpdateStatus(unit, option.value);
                    }}
                    className="flex items-center justify-between gap-2"
                  >
                    <span>{option.label}</span>
                    {selected && (
                      <Check
                        className="size-3.5 text-nk-accent"
                        aria-hidden="true"
                      />
                    )}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <StatusBadge color={badge.color}>{badge.label}</StatusBadge>
      </div>
    </div>
  );
}

function AdminRoomsContent() {
  const t = useTranslations("admin.rooms");
  const searchParams = useSearchParams();
  const requestedProperty = searchParams.get("property");
  const { show } = useAdminToast();
  const { user, login } = useSession();

  const [propList, setPropList] = useState<AdminPropertySummary[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [units, setUnits] = useState<RoomUnitItem[]>([]);
  const [loadingProps, setLoadingProps] = useState(true);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);
  const [isSwitching, setIsSwitching] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fallbackTypeLabel = t("groupOther");

  const runInitialLoad = useCallback(
    async (preferredParam: string | null) => {
      const propOutcome = await fetchPropertiesSnapshot();
      if (propOutcome.kind !== "ok") {
        setAuthError(propOutcome.kind);
        setPropList([]);
        setUnits([]);
        setLoadingProps(false);
        setLoadingRooms(false);
        return;
      }

      const list = propOutcome.items;
      setPropList(list);
      setAuthError(null);

      if (list.length === 0) {
        setSelectedSlug("");
        setUnits([]);
        setLoadingProps(false);
        setLoadingRooms(false);
        return;
      }

      const matched = preferredParam
        ? list.find(
            (p) => p.slug === preferredParam || p.id === preferredParam,
          )
        : undefined;
      const targetProp = matched ?? list[0];
      setSelectedSlug(targetProp.slug);

      const roomOutcome = await fetchRoomsSnapshot(
        targetProp.id,
        fallbackTypeLabel,
      );
      if (roomOutcome.kind === "ok") {
        setUnits(roomOutcome.units);
      } else {
        setAuthError(roomOutcome.kind);
        setUnits([]);
      }
      setLoadingProps(false);
      setLoadingRooms(false);
    },
    [fallbackTypeLabel],
  );

  useEffect(() => {
    let active = true;
    (async () => {
      const propOutcome = await fetchPropertiesSnapshot();
      if (!active) return;

      if (propOutcome.kind !== "ok") {
        setAuthError(propOutcome.kind);
        setPropList([]);
        setUnits([]);
        setLoadingProps(false);
        return;
      }

      const list = propOutcome.items;
      setPropList(list);
      setAuthError(null);

      if (list.length === 0) {
        setSelectedSlug("");
        setUnits([]);
        setLoadingProps(false);
        return;
      }

      const matched = requestedProperty
        ? list.find(
            (p) => p.slug === requestedProperty || p.id === requestedProperty,
          )
        : undefined;
      const targetProp = matched ?? list[0];
      setSelectedSlug(targetProp.slug);

      const roomOutcome = await fetchRoomsSnapshot(
        targetProp.id,
        fallbackTypeLabel,
      );
      if (!active) return;

      if (roomOutcome.kind === "ok") {
        setUnits(roomOutcome.units);
      } else {
        setAuthError(roomOutcome.kind);
        setUnits([]);
      }
      setLoadingProps(false);
    })();

    return () => {
      active = false;
    };
  }, [requestedProperty, fallbackTypeLabel]);

  const currentProp = useMemo(
    () => propList.find((p) => p.slug === selectedSlug) ?? null,
    [propList, selectedSlug],
  );

  const handleSelectProperty = async (nextSlug: string) => {
    const nextProp = propList.find((p) => p.slug === nextSlug);
    if (!nextProp || nextSlug === selectedSlug) return;

    setSelectedSlug(nextSlug);
    setStatusFilter("all");
    setSearch("");
    setLoadingRooms(true);
    setAuthError(null);

    const outcome = await fetchRoomsSnapshot(nextProp.id, fallbackTypeLabel);
    if (outcome.kind === "ok") {
      setUnits(outcome.units);
    } else {
      setAuthError(outcome.kind);
      setUnits([]);
    }
    setLoadingRooms(false);
  };

  const handleRefresh = async () => {
    if (!currentProp) {
      setLoadingProps(true);
      await runInitialLoad(requestedProperty);
      return;
    }

    setLoadingRooms(true);
    setAuthError(null);
    const outcome = await fetchRoomsSnapshot(currentProp.id, fallbackTypeLabel);
    if (outcome.kind === "ok") {
      setUnits(outcome.units);
    } else {
      setAuthError(outcome.kind);
    }
    setLoadingRooms(false);
  };

  const counts = useMemo(() => {
    const available = units.filter((u) => u.status === "AVAILABLE").length;
    const occupied = units.filter((u) => u.status === "OCCUPIED").length;
    const reserved = units.filter((u) => u.status === "RESERVED").length;
    const maintenance = units.filter((u) => u.status === "MAINTENANCE").length;
    const total = units.length;
    const vacantPct = total > 0 ? Math.round((available / total) * 100) : 0;
    const maintPct = total > 0 ? Math.round((maintenance / total) * 100) : 0;
    return {
      total,
      available,
      occupied,
      reserved,
      maintenance,
      vacantPct,
      maintPct,
    };
  }, [units]);

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units
      .filter((u) =>
        statusFilter === "all" ? true : u.status === statusFilter,
      )
      .filter((u) => {
        if (!q) return true;
        return [u.number, u.typeName, u.floor]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q);
      });
  }, [units, statusFilter, search]);

  const groupedRooms = useMemo(() => {
    const map = new Map<
      string,
      {
        typeId: string;
        typeName: string;
        pricePerMonth: number;
        sizeM2: number | null;
        units: RoomUnitItem[];
        allCount: number;
        vacantCount: number;
      }
    >();

    for (const unit of units) {
      const existing = map.get(unit.typeId);
      if (existing) {
        existing.allCount += 1;
        if (unit.status === "AVAILABLE") existing.vacantCount += 1;
      } else {
        map.set(unit.typeId, {
          typeId: unit.typeId,
          typeName: unit.typeName,
          pricePerMonth: unit.pricePerMonth,
          sizeM2: unit.sizeM2,
          units: [],
          allCount: 1,
          vacantCount: unit.status === "AVAILABLE" ? 1 : 0,
        });
      }
    }

    for (const unit of filteredUnits) {
      const bucket = map.get(unit.typeId);
      if (bucket) bucket.units.push(unit);
    }

    return [...map.values()]
      .filter((g) => g.units.length > 0)
      .sort((a, b) => a.pricePerMonth - b.pricePerMonth);
  }, [units, filteredUnits]);

  const statusTabs: { id: StatusFilter; label: string; count: number }[] = [
    { id: "all", label: t("filterAll"), count: counts.total },
    { id: "AVAILABLE", label: t("filterVacant"), count: counts.available },
    { id: "OCCUPIED", label: t("filterOccupied"), count: counts.occupied },
    { id: "RESERVED", label: t("filterReserved"), count: counts.reserved },
    {
      id: "MAINTENANCE",
      label: t("filterMaintenance"),
      count: counts.maintenance,
    },
  ];

  const handleUpdateStatus = async (
    unit: RoomUnitItem,
    nextStatus: EditableRoomStatus,
  ) => {
    if (!currentProp || unit.status === "RESERVED") return;

    const previousUnits = units;
    setUnits((prev) =>
      prev.map((u) => (u.id === unit.id ? { ...u, status: nextStatus } : u)),
    );
    setUpdatingId(unit.id);

    try {
      const res = await fetch(
        `/api/properties/${currentProp.id}/rooms/${unit.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      if (!res.ok) {
        throw new Error("PATCH failed");
      }

      const nextMeta = statusBadgeMeta(nextStatus, t);
      show(t("toastUpdated", { number: unit.number, status: nextMeta.label }));

      setPropList((prev) =>
        prev.map((p) => {
          if (p.id !== currentProp.id) return p;
          const delta =
            (nextStatus === "AVAILABLE" ? 1 : 0) -
            (unit.status === "AVAILABLE" ? 1 : 0);
          return { ...p, availableRooms: Math.max(0, p.availableRooms + delta) };
        }),
      );
    } catch {
      setUnits(previousUnits);
      show(t("toastUpdateError", { number: unit.number }), "error");
    } finally {
      setUpdatingId(null);
    }
  };

  const roleDisplay = user
    ? user.role === "owner"
      ? t("roleOwner")
      : t("roleUser")
    : "";

  if (loadingProps) {
    return <RoomsPageSkeleton title={t("title")} />;
  }

  const propertyLocation = currentProp
    ? [currentProp.district, currentProp.city].filter(Boolean).join(", ")
    : "";

  return (
    <AdminPageShell
      title={t("title")}
      badge={
        currentProp ? (
          <StatusBadge
            color={counts.available > 0 ? "green" : "gray"}
            className="tabular-nums"
          >
            {t("badgeVacant", { count: counts.available })}
          </StatusBadge>
        ) : null
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" href="/admin/properties">
            {t("propertiesLink")}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={loadingRooms || loadingProps}
          >
            <RefreshCw
              className={cn(
                "size-3.5",
                (loadingRooms || loadingProps) && "animate-spin",
              )}
              aria-hidden="true"
            />
            {t("refreshBtn")}
          </Button>
        </div>
      }
    >
      {/* Non-admin access guard banner */}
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
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            {t("retryBtn")}
          </Button>
        </div>
      )}

      {loadingRooms ? (
        <RoomsKpiAndMatrixSkeleton />
      ) : (
        <>
          {/* Unified hairline-divided room availability strip */}
          <section
            aria-label={t("title")}
            className="mb-8 grid grid-cols-1 divide-y divide-nk-border overflow-hidden rounded-lg border border-nk-border bg-nk-surface sm:grid-cols-2 sm:divide-x sm:divide-y lg:grid-cols-4 lg:divide-y-0"
          >
            <div className="px-5 py-4">
              <p className="text-xs font-medium text-nk-text-muted">
                {t("statTotal")}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                {counts.total}
              </p>
              <p className="mt-1 truncate text-xs text-nk-text-muted tabular-nums">
                {currentProp
                  ? t("statTotalNote", {
                      prop: currentProp.name,
                      types: groupedRooms.length || 1,
                    })
                  : t("statTotalEmpty")}
              </p>
            </div>

            <div className="px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-nk-text-muted">
                  {t("statVacant")}
                </p>
                {counts.available > 0 && (
                  <span
                    className="size-2 rounded-full bg-[#2F6B3C]"
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                {counts.available}
              </p>
              <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
                {t("statVacantNote", { pct: counts.vacantPct })}
              </p>
            </div>

            <div className="px-5 py-4">
              <p className="text-xs font-medium text-nk-text-muted">
                {t("statOccupiedReserved")}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                {counts.occupied + counts.reserved}
              </p>
              <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
                {t("statOccupiedNote", {
                  occupied: counts.occupied,
                  reserved: counts.reserved,
                })}
              </p>
            </div>

            <div className="px-5 py-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-nk-text-muted">
                  {t("statMaintenance")}
                </p>
                {counts.maintenance > 0 && (
                  <span
                    className="size-2 rounded-full bg-[#9C3B32]"
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                {counts.maintenance}
              </p>
              <p className="mt-1 text-xs text-nk-text-muted tabular-nums">
                {counts.maintenance > 0
                  ? t("statMaintenanceNote", { pct: counts.maintPct })
                  : t("statMaintenanceClear")}
              </p>
            </div>
          </section>

          {/* Primary room inventory matrix */}
          <section className="min-w-0 overflow-hidden rounded-lg border border-nk-border bg-nk-surface">
            <div className="space-y-4 border-b border-nk-border px-5 py-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-lg font-semibold tracking-tight text-nk-text">
                      {currentProp?.name || t("gridTitle")}
                    </h2>
                    {currentProp && currentProp.status === "INACTIVE" && (
                      <StatusBadge color="yellow">
                        {t("propStatusInactive")}
                      </StatusBadge>
                    )}
                    {currentProp && currentProp.status === "PENDING" && (
                      <StatusBadge color="blue">
                        {t("propStatusPending")}
                      </StatusBadge>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-nk-text-muted">
                    {[
                      propertyLocation,
                      currentProp?.owner?.fullName,
                    ]
                      .filter(Boolean)
                      .join(" · ") || t("gridTitle")}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs font-medium text-nk-text-muted">
                    {t("selectProp")}
                  </span>
                  <DropdownMenu>
                    <DropdownMenuTrigger className="flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-nk-border bg-nk-surface px-3 text-sm font-medium text-nk-text transition-colors hover:bg-nk-warm focus-visible:outline-2 focus-visible:outline-nk-accent sm:w-64">
                      <span className="truncate">
                        {currentProp?.name || t("chooseProperty")}
                      </span>
                      <ChevronDown
                        className="size-4 shrink-0 text-nk-text-muted"
                        aria-hidden="true"
                      />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      className="max-h-72 w-72 overflow-y-auto"
                    >
                      <DropdownMenuRadioGroup
                        value={selectedSlug}
                        onValueChange={handleSelectProperty}
                      >
                        {propList.map((p) => (
                          <DropdownMenuRadioItem
                            key={p.id}
                            value={p.slug}
                            className="flex items-center justify-between gap-2"
                          >
                            <span className="truncate">{p.name}</span>
                            <span className="shrink-0 text-xs text-nk-text-muted tabular-nums">
                              {t("propOptionVacant", {
                                vacant: p.availableRooms,
                                total: p.totalRooms,
                              })}
                            </span>
                          </DropdownMenuRadioItem>
                        ))}
                        {propList.length === 0 && (
                          <p className="px-2 py-2 text-xs text-nk-text-muted">
                            {t("propEmpty")}
                          </p>
                        )}
                      </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {units.length > 0 && (
                <div className="flex flex-col gap-2 border-t border-nk-border/70 pt-3 xl:flex-row xl:items-center xl:justify-between">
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
                    {statusTabs.map((tab) => {
                      const active = statusFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          role="tab"
                          type="button"
                          aria-selected={active}
                          onClick={() => setStatusFilter(tab.id)}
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
              )}
            </div>

            {units.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <DoorOpen
                  className="mx-auto mb-2.5 size-6 text-nk-text-muted"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-nk-text">{t("empty")}</p>
              </div>
            ) : groupedRooms.length === 0 ? (
              <div className="px-6 py-16 text-center">
                <DoorOpen
                  className="mx-auto mb-2.5 size-6 text-nk-text-muted"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-nk-text">
                  {t("emptyFiltered")}
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs text-nk-text-muted">
                  {t("emptyFilteredSub")}
                </p>
                <div className="mt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                    }}
                  >
                    {t("emptyReset")}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-nk-border">
                {groupedRooms.map((group) => (
                  <div key={group.typeId} className="p-5">
                    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <h3 className="text-sm font-semibold text-nk-text">
                          {group.typeName}
                        </h3>
                        <span className="text-xs text-nk-text-muted tabular-nums">
                          {group.pricePerMonth > 0
                            ? `${formatIDR(group.pricePerMonth)}${t("perMonth")}`
                            : ""}
                          {group.pricePerMonth > 0 && group.sizeM2 ? " · " : ""}
                          {group.sizeM2 ? `${group.sizeM2} m²` : ""}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-nk-text-muted tabular-nums">
                        {t("groupVacantRatio", {
                          vacant: group.vacantCount,
                          total: group.allCount,
                        })}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                      {group.units.map((unit) => (
                        <RoomUnitTile
                          key={unit.id}
                          unit={unit}
                          t={t}
                          isUpdating={updatingId === unit.id}
                          onUpdateStatus={handleUpdateStatus}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </AdminPageShell>
  );
}

export default function AdminRoomsPage() {
  const t = useTranslations("admin.rooms");

  return (
    <Suspense fallback={<RoomsPageSkeleton title={t("title")} />}>
      <AdminRoomsContent />
    </Suspense>
  );
}
