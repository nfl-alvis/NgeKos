"use client";

import { useEffect, useState, useMemo } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import CreatePropertyDialog from "@/components/owner/CreatePropertyDialog";
import type { Property } from "@/lib/data/types";
import { getKosImage } from "@/lib/kosImages";
import { useSession } from "@/components/SessionProvider";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import {
  AlertCircle,
  Search,
  X,
  Building2,
  Lock,
  RefreshCw,
  SearchX,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  type PropertyFormDraft,
  getSavedPropertyDraft,
  deleteSavedPropertyDraft,
  getDraftThumbnail,
} from "@/lib/propertyDraft";

interface PropertyRoomTypeDto {
  id: string;
  name: string;
  pricePerMonth: number;
  available?: number;
  total?: number;
  sizeM2?: number;
}

interface PropertyFacilityDto {
  key?: string;
}

interface OwnerPropertyApiDto {
  id: string;
  slug: string;
  name: string;
  tagline?: string | null;
  description: string;
  city: string;
  district: string;
  address: string;
  gender?: string | null;
  status?: string;
  rating?: number | null;
  reviewCount?: number | null;
  facilities?: Array<PropertyFacilityDto | string>;
  minPrice?: number | null;
  distanceToCampusM?: number | null;
  depositAmount?: number | null;
  rejectionNote?: string | null;
  roomTypes?: PropertyRoomTypeDto[];
}

function mapOwnerPropertyDto(dto: OwnerPropertyApiDto, isEn: boolean): Property {
  return {
    id: dto.id,
    slug: dto.slug,
    name: dto.name,
    tagline: dto.tagline ?? "",
    description: dto.description,
    city: dto.city,
    district: dto.district,
    address: dto.address,
    gender: (dto.gender ? dto.gender.toLowerCase() : "mixed") as Property["gender"],
    verified: dto.status === "VERIFIED",
    active: dto.status === "VERIFIED",
    rating: dto.rating ?? 0,
    reviewCount: dto.reviewCount ?? 0,
    imageSeed: dto.slug,
    facilities: (dto.facilities || []).map((f) => (typeof f === "string" ? f : f.key || "")) as Property["facilities"],
    minPrice: dto.minPrice ?? 0,
    distanceToCampusM: dto.distanceToCampusM ?? 0,
    depositInfo: dto.depositAmount
      ? `DP Rp ${dto.depositAmount.toLocaleString(isEn ? "en-US" : "id-ID")}`
      : isEn
        ? "No deposit"
        : "Tanpa deposit",
    depositAmount: dto.depositAmount ?? undefined,
    verificationStatus:
      dto.status === "VERIFIED" ? "verified" : dto.status === "REJECTED" ? "rejected" : "pending",
    verificationNote: dto.rejectionNote ?? undefined,
    roomTypes: (dto.roomTypes || []).map((rt) => ({
      id: rt.id,
      name: rt.name,
      pricePerMonth: rt.pricePerMonth,
      available: rt.available ?? 0,
      total: rt.total ?? 0,
      sizeM2: rt.sizeM2 ?? 12,
    })),
  };
}

async function fetchOwnerProperties(isEn: boolean, signal?: AbortSignal): Promise<Property[]> {
  const res = await fetch("/api/properties?mine=true", { signal });
  if (!res.ok) {
    throw new Error(isEn ? "Failed to fetch properties" : "Gagal memuat daftar properti");
  }
  const json = await res.json();
  if (!Array.isArray(json.data)) return [];
  return (json.data as OwnerPropertyApiDto[]).map((dto) => mapOwnerPropertyDto(dto, isEn));
}

export default function OwnerPropertiesPage() {
  const t = useTranslations("owner.properties");
  const locale = useLocale();
  const isEn = locale === "en";
  const router = useRouter();
  const { user } = useSession();
  const [props, setProps] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  // Search & Draft state
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState<PropertyFormDraft | null>(null);
  const [renderNow, setRenderNow] = useState<number>(0);
  const [deleteTarget, setDeleteTarget] = useState<"draft" | Property | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const handleResubmitVerification = async (idOrSlug: string) => {
    setSubmittingId(idOrSlug);
    try {
      const res = await fetch(`/api/properties/${idOrSlug}/submit-verification`, {
        method: "POST",
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        setProps((prev) =>
          prev.map((item) =>
            item.slug === idOrSlug || ("id" in item && item.id === idOrSlug)
              ? { ...item, verificationStatus: "pending" }
              : item
          )
        );
        toast.success(
          isEn
            ? "Verification request sent to Admin! Status is now Pending Verification."
            : "Pengajuan verifikasi berhasil dikirim ke Admin! Status kini Menunggu Verifikasi."
        );
      } else {
        toast.error(
          json?.error?.message ||
            (isEn ? "Failed to submit verification request." : "Gagal mengajukan verifikasi ke Admin.")
        );
      }
    } catch {
      toast.error(
        isEn
          ? "Network error while submitting verification."
          : "Terjadi kesalahan jaringan saat mengajukan verifikasi."
      );
    } finally {
      setSubmittingId(null);
    }
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchOwnerProperties(isEn, controller.signal)
      .then((mapped) => {
        setLoadError(false);
        setProps(mapped);
        setRenderNow(Date.now());
        const savedDraft = getSavedPropertyDraft();
        if (savedDraft) setDraft(savedDraft);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(true);
        setRenderNow(Date.now());
        const savedDraft = getSavedPropertyDraft();
        if (savedDraft) setDraft(savedDraft);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [isEn]);

  const handleRetry = () => {
    setIsRefreshing(true);
    fetchOwnerProperties(isEn)
      .then((mapped) => {
        setLoadError(false);
        setProps(mapped);
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  const isOwnerUnlimited = user?.email?.toLowerCase() === "owner@ngekost.id";
  const LIMIT = 10;
  const atLimit = !isOwnerUnlimited && props.filter((p) => p.verificationStatus === "verified").length >= LIMIT;

  // Filtered properties based on search query
  const filteredProps = useMemo(() => {
    if (!searchQuery.trim()) return props;
    const q = searchQuery.toLowerCase().trim();
    return props.filter((p) => {
      const matchName = p.name?.toLowerCase().includes(q);
      const matchCity = p.city?.toLowerCase().includes(q);
      const matchDistrict = p.district?.toLowerCase().includes(q);
      const matchAddress = p.address?.toLowerCase().includes(q);
      const matchStatus = p.verificationStatus?.toLowerCase().includes(q);
      const matchGender = p.gender?.toLowerCase().includes(q);
      const matchRooms = p.roomTypes?.some((rt) => rt.name.toLowerCase().includes(q));
      return matchName || matchCity || matchDistrict || matchAddress || matchStatus || matchGender || matchRooms;
    });
  }, [props, searchQuery]);

  // Draft search match
  const draftMatchesSearch = useMemo(() => {
    if (!draft) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const matchName = draft.namaKos?.toLowerCase().includes(q);
    const matchCity = draft.kabupatenKota?.toLowerCase().includes(q);
    const matchDistrict = draft.kecamatan?.toLowerCase().includes(q);
    const matchAddress = (draft.alamatSearch || draft.detailLokasi)?.toLowerCase().includes(q);
    const matchType = draft.tipeKamar?.toLowerCase().includes(q);
    const matchKeyword = "draft".includes(q) || "draf".includes(q);
    return Boolean(matchName || matchCity || matchDistrict || matchAddress || matchType || matchKeyword);
  }, [draft, searchQuery]);

  const draftThumbnail = useMemo(() => getDraftThumbnail(draft), [draft]);

  const handleDeleteDraft = () => {
    deleteSavedPropertyDraft();
    setDraft(null);
    setDeleteTarget(null);
    toast.success(isEn ? "Property draft deleted." : "Draf properti berhasil dihapus.");
  };

  const handleDeleteProperty = async (property: Property) => {
    setIsDeleting(true);
    try {
      const idOrSlug = ("id" in property && property.id) || property.slug;
      const res = await fetch(`/api/properties/${idOrSlug}`, {
        method: "DELETE",
      });
      if (res.ok || res.status === 204) {
        setProps((prev) =>
          prev.filter((item) =>
            "id" in item && item.id ? item.id !== property.id : item.slug !== property.slug
          )
        );
        toast.success(
          isEn
            ? `Property "${property.name}" deleted.`
            : `Properti "${property.name}" berhasil dihapus.`
        );
      } else {
        const json = await res.json().catch(() => null);
        toast.error(json?.error?.message || (isEn ? "Failed to delete property." : "Gagal menghapus properti."));
      }
    } catch (err) {
      console.error("Failed to delete property:", err);
      toast.error(isEn ? "Error deleting property." : "Terjadi kesalahan saat menghapus properti.");
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  const getStepName = (step: number) => {
    try {
      const key = String(step) as "1" | "2" | "3" | "4";
      return t(`stepNames.${key}`);
    } catch {
      return `Step ${step}`;
    }
  };

  const formatSavedTime = (timestamp?: number) => {
    if (!timestamp) return "";
    const diffSecs = renderNow ? Math.max(0, Math.floor((renderNow - timestamp) / 1000)) : 0;
    if (diffSecs < 60) {
      return t("draftSavedJustNow");
    }
    const diffMins = Math.floor(diffSecs / 60);
    if (diffMins < 60) {
      return t("draftSavedMinutesAgo", { minutes: diffMins });
    }
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) {
      return t("draftSavedHoursAgo", { hours: diffHours });
    }
    const date = new Date(timestamp);
    return t("draftSavedDate", {
      date: date.toLocaleDateString(locale === "en" ? "en-US" : "id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    });
  };

  if (loading) {
    return (
      <DashboardShell role="owner">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-10 w-36 rounded-lg" />
        </div>
        <Skeleton className="mb-6 h-10 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col overflow-hidden rounded-xl border border-nk-border bg-nk-surface">
              <Skeleton className="h-44 w-full" />
              <div className="p-4 space-y-3">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-full" />
              </div>
            </div>
          ))}
        </div>
      </DashboardShell>
    );
  }

  // If owner has 0 properties and no draft at all, show pristine empty state (unless loading error occurred)
  if (!loadError && props.length === 0 && !draft) {
    return (
      <DashboardShell role="owner">
        <div className="flex flex-col items-center rounded-xl border border-dashed border-nk-border bg-nk-surface/60 px-6 py-16 text-center">
          <div className="mb-4 flex size-14 items-center justify-center rounded-xl border border-[#F3DFD7] bg-[#FDF8F6] text-nk-accent">
            <Building2 className="size-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-semibold text-nk-text">{t("emptyTitle")}</h1>
          <p className="mt-1 max-w-sm text-sm text-nk-text-muted">{t("emptyBody")}</p>
          <Button
            type="button"
            variant="primary"
            onClick={() => router.push("/owner/properties/new")}
            className="mt-6"
          >
            {t("emptyCta")}
          </Button>
        </div>
        <CreatePropertyDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          onSuccess={(newProp) => {
            if (newProp) {
              setProps((prev) => [
                mapOwnerPropertyDto(newProp as OwnerPropertyApiDto, isEn),
                ...prev,
              ]);
            }
          }}
        />
      </DashboardShell>
    );
  }

  const showDraftCard = Boolean(draft && draftMatchesSearch);
  const totalItemsCount = filteredProps.length + (showDraftCard ? 1 : 0);

  return (
    <DashboardShell role="owner">
      <div className="space-y-6">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
              {t("title")}
            </h1>
            <p className="mt-1 text-sm tabular-nums text-nk-text-muted">
              {t("showingResults", { count: props.length + (draft ? 1 : 0) })}
            </p>
          </div>
          <div className="flex flex-col items-start sm:items-end gap-1.5">
            <Button
              type="button"
              variant="primary"
              disabled={atLimit}
              onClick={() => router.push("/owner/properties/new")}
            >
              {atLimit && <Lock className="size-3.5" aria-hidden="true" />}
              {t("add")}
            </Button>
            {atLimit && (
              <p className="text-xs text-[#8A6A1F]">{t("addLocked")}</p>
            )}
          </div>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {isEn ? "Unable to load your property list." : "Gagal memuat daftar properti Anda."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRetry} disabled={isRefreshing}>
              <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {/* Search Input Bar */}
        <div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-nk-text-muted" aria-hidden="true" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("searchPlaceholder")}
              className="h-10 bg-nk-surface pl-10 pr-10"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-nk-text-muted hover:text-nk-text cursor-pointer"
                aria-label={isEn ? "Clear search" : "Hapus pencarian"}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
          {searchQuery.trim() && (
            <div className="mt-2 flex items-center justify-between text-xs text-nk-text-muted">
              <span className="tabular-nums">
                {t("showingResults", {
                  count: totalItemsCount,
                })}
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="font-medium text-nk-accent hover:underline cursor-pointer"
              >
                {t("clearSearch")}
              </button>
            </div>
          )}
        </div>

        {/* Main Content Area */}
        {searchQuery.trim() && totalItemsCount === 0 ? (
          /* Empty Search Results */
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-nk-border bg-nk-surface px-6 py-14 text-center">
            <div className="mb-3 flex size-12 items-center justify-center rounded-xl border border-nk-border bg-nk-section text-nk-text-muted">
              <SearchX className="size-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-semibold text-nk-text">{t("searchEmptyTitle")}</h3>
            <p className="mt-1 max-w-sm text-sm text-nk-text-muted">
              {t("searchEmptyDesc", { query: searchQuery })}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSearchQuery("")}
              className="mt-4"
            >
              {t("clearSearch")}
            </Button>
          </div>
        ) : (
          /* Unified Grid of Properties & Draft */
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {/* 1. DRAFT CARD */}
            {showDraftCard && draft && (
              <article className="flex flex-col overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
                <Link href="/owner/properties/new?resume=draft" className="relative block">
                  {draftThumbnail ? (
                    <img
                      src={draftThumbnail}
                      alt={draft.namaKos || "Draft"}
                      className="aspect-[16/9] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[16/9] w-full items-center justify-center bg-nk-warm text-nk-text-muted">
                      <Building2 className="size-10 opacity-40" aria-hidden="true" />
                    </div>
                  )}
                  <div className="absolute right-2.5 top-2.5">
                    <StatusBadge color="red">{t("draftBadge")}</StatusBadge>
                  </div>
                </Link>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h2 className="truncate text-base font-semibold text-nk-text">
                      <Link
                        href="/owner/properties/new?resume=draft"
                        className="hover:text-nk-accent transition-colors"
                      >
                        {draft.namaKos?.trim() || t("draftUntitled")}
                      </Link>
                    </h2>
                    <p className="truncate text-sm text-nk-text-muted">
                      {[draft.kecamatan, draft.kabupatenKota].filter(Boolean).join(", ") ||
                        draft.alamatSearch ||
                        t("draftNoLocation")}
                    </p>

                    <div className="mt-3 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] p-3">
                      <p className="text-xs font-semibold text-[#9C3B32]">
                        {t("draftActionRequired")}
                      </p>
                      <p className="mt-0.5 text-xs text-[#9C3B32]">
                        {t("draftSearchNotice")}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center gap-3 text-xs text-nk-text-muted">
                      <span className="tabular-nums">
                        {t("draftStepProgress", {
                          step: draft.step || 1,
                          stepName: getStepName(draft.step || 1),
                        })}
                      </span>
                      {draft.savedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{formatSavedTime(draft.savedAt)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setDeleteTarget("draft")}
                      className="flex-1 py-2"
                    >
                      {t("deleteProperty")}
                    </Button>
                    <Button
                      href="/owner/properties/new?resume=draft"
                      variant="outline"
                      size="sm"
                      className="flex-1 py-2"
                    >
                      {t("draftContinue")}
                    </Button>
                  </div>
                </div>
              </article>
            )}

            {/* 2. REGULAR PROPERTIES CARDS */}
            {filteredProps.map((p) => {
              const totalRooms = p.roomTypes.reduce((acc, rt) => acc + rt.total, 0);
              const filledRooms = p.roomTypes.reduce(
                (acc, rt) => acc + (rt.total - rt.available),
                0
              );
              return (
                <article
                  key={p.slug}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
                >
                  <div className="relative">
                    <img
                      src={getKosImage(p.slug || p.imageSeed, "main")}
                      alt={p.name}
                      className="aspect-[16/9] w-full object-cover"
                    />
                    <div className="absolute right-2.5 top-2.5">
                      {p.verificationStatus === "verified" && (
                        <StatusBadge color="green">{t("verified")}</StatusBadge>
                      )}
                      {p.verificationStatus === "pending" && (
                        <StatusBadge color="yellow">{t("pending")}</StatusBadge>
                      )}
                      {p.verificationStatus === "rejected" && (
                        <StatusBadge color="red">{t("rejected")}</StatusBadge>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <h2 className="truncate text-base font-semibold text-nk-text">{p.name}</h2>
                      <p className="truncate text-sm text-nk-text-muted">
                        {p.district}, {p.city}
                      </p>

                      {p.verificationStatus === "rejected" && p.verificationNote && (
                        <div className="mt-3 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] p-3">
                          <p className="text-xs text-[#9C3B32]">
                            {t("rejectionReason", { reason: p.verificationNote })}
                          </p>
                          <button
                            type="button"
                            disabled={submittingId === (("id" in p ? p.id : "") || p.slug)}
                            onClick={() => handleResubmitVerification(("id" in p ? p.id : "") || p.slug)}
                            className="mt-2 text-xs font-medium text-[#9C3B32] underline underline-offset-4 hover:opacity-80 cursor-pointer disabled:opacity-50"
                          >
                            {submittingId === (("id" in p ? p.id : "") || p.slug)
                              ? isEn
                                ? "Submitting..."
                                : "Mengajukan..."
                              : t("resubmit")}
                          </button>
                        </div>
                      )}

                      <div className="mt-3 flex items-center gap-3 text-xs tabular-nums text-nk-text-muted">
                        <span>{t("rooms", { count: totalRooms })}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t("occupancy", { count: filledRooms, total: totalRooms })}</span>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setDeleteTarget(p)}
                        className="flex-1 py-2"
                      >
                        {t("deleteProperty")}
                      </Button>
                      <Button
                        href={`/owner/properties/${p.slug}`}
                        variant="outline"
                        size="sm"
                        className="flex-1 py-2"
                      >
                        {t("manage")}
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Dialog Before Deleting Kost (Draft or Live Property) */}
      <Dialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {deleteTarget === "draft"
                ? t("deleteDraftTitle")
                : t("deletePropertyTitle", { name: deleteTarget?.name ?? "" })}
            </DialogTitle>
            <DialogDescription className="pt-2 text-sm text-nk-text-muted">
              {deleteTarget === "draft"
                ? t("deleteDraftDesc")
                : t("deletePropertyDesc")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={isDeleting}
              onClick={() => {
                if (deleteTarget === "draft") {
                  handleDeleteDraft();
                } else if (deleteTarget) {
                  handleDeleteProperty(deleteTarget);
                }
              }}
              className="bg-[#9C3B32] hover:bg-[#7F2F28]"
            >
              {isDeleting ? t("deleting") : t("confirmDelete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CreatePropertyDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={(newProp) => {
          if (newProp) {
            setProps((prev) => [
              mapOwnerPropertyDto(newProp as OwnerPropertyApiDto, isEn),
              ...prev,
            ]);
          }
        }}
      />
    </DashboardShell>
  );
}
