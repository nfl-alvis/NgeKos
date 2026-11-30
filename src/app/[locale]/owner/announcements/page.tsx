"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale } from "next-intl";
import {
  AlertCircle,
  Eye,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import { DashboardFilterDropdown, DashboardSearchInput } from "@/components/dashboard/ListToolbar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import {
  computeAnnouncementSummary,
  createOwnerAnnouncement,
  deleteOwnerAnnouncement,
  fetchOwnerAnnouncements,
  filterOwnerAnnouncements,
  isAnnouncementActive,
  type OwnerAnnouncementItem,
  type OwnerAnnouncementStatusFilter,
} from "@/lib/owner-announcements";
import { fetchOwnerProperties, type OwnerPropertyOption } from "@/lib/owner-bookings";
import { cn } from "@/lib/utils";

function formatDate(iso: string, isEn: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString(isEn ? "en-GB" : "id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function AnnouncementsSkeleton() {
  return (
    <div aria-busy="true" className="space-y-6">
      <div className="grid grid-cols-2 divide-x divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface sm:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="space-y-2 p-5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-14" />
          </div>
        ))}
      </div>
      <div className="space-y-3 rounded-xl border border-[#E5E4DE] bg-nk-surface p-6">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    </div>
  );
}

export default function OwnerAnnouncementsPage() {
  const locale = useLocale();
  const isEn = locale === "en";

  const [items, setItems] = useState<OwnerAnnouncementItem[]>([]);
  const [properties, setProperties] = useState<OwnerPropertyOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [propertyFilter, setPropertyFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<OwnerAnnouncementStatusFilter>("all");
  const [search, setSearch] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [formPropertyId, setFormPropertyId] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formBody, setFormBody] = useState("");
  const [formExpiresDate, setFormExpiresDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<OwnerAnnouncementItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadAll = useCallback((signal?: AbortSignal) => {
    return Promise.all([
      fetchOwnerAnnouncements(signal),
      fetchOwnerProperties(signal),
    ]);
  }, []);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadAll()
      .then(([annList, propList]) => {
        setLoadError(false);
        setItems(annList);
        setProperties(propList);
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsRefreshing(false));
  };

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal)
      .then(([annList, propList]) => {
        setLoadError(false);
        setItems(annList);
        setProperties(propList);
        if (propList.length > 0) {
          setFormPropertyId((prev) => prev || propList[0].id);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [loadAll]);

  const summary = useMemo(() => computeAnnouncementSummary(items), [items]);
  const filtered = useMemo(
    () => filterOwnerAnnouncements(items, propertyFilter, statusFilter, search),
    [items, propertyFilter, statusFilter, search]
  );

  const propertyFilterItems = useMemo(
    () => [
      { value: "all", label: isEn ? "All Properties" : "Semua Kos" },
      ...properties.map((p) => ({ value: p.slug, label: p.name })),
    ],
    [properties, isEn]
  );

  const propertyCreateItems = useMemo(
    () => properties.map((p) => ({ value: p.id, label: p.name })),
    [properties]
  );

  const statusOptions: { id: OwnerAnnouncementStatusFilter; label: string; count: number }[] = [
    { id: "all", label: isEn ? "All" : "Semua", count: summary.total },
    { id: "active", label: isEn ? "Active" : "Aktif", count: summary.active },
    { id: "expired", label: isEn ? "Expired" : "Kedaluwarsa", count: summary.expired },
  ];

  const openCreateModal = () => {
    if (properties.length > 0 && !formPropertyId) {
      setFormPropertyId(properties[0].id);
    }
    setFormTitle("");
    setFormBody("");
    setFormExpiresDate("");
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formPropertyId || formTitle.trim().length < 3 || formBody.trim().length < 3) {
      toast.error(
        isEn
          ? "Please select a property and enter at least 3 characters for title & content."
          : "Pilih properti kos dan isi judul serta pengumuman minimal 3 karakter."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createOwnerAnnouncement({
        propertyId: formPropertyId,
        title: formTitle,
        body: formBody,
        expiresDate: formExpiresDate,
      });
      setItems((prev) => [created, ...prev]);
      setCreateOpen(false);
      toast.success(isEn ? "Announcement published to residents." : "Pengumuman berhasil diterbitkan.");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to publish announcement."
            : "Gagal menerbitkan pengumuman."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteOwnerAnnouncement(deleteTarget.id);
      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      toast.success(isEn ? "Announcement deleted." : "Pengumuman berhasil dihapus.");
    } catch (err: unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to delete announcement."
            : "Gagal menghapus pengumuman."
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <DashboardShell role="owner">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-nk-text">
              {isEn ? "Property Announcements" : "Pengumuman Kos"}
            </h1>
            <p className="mt-1 text-sm text-nk-text-muted">
              {isEn
                ? "Broadcast maintenance schedules, house rules, and notices to your active residents."
                : "Sebarkan info pemeliharaan, jadwal air/listrik, atau pemberitahuan ke penghuni kos."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isRefreshing}
            >
              <RefreshCw className={cn("size-3.5", isRefreshing && "animate-spin")} aria-hidden="true" />
              {isEn ? "Refresh" : "Segarkan"}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={openCreateModal}
              disabled={properties.length === 0}
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {isEn ? "New Announcement" : "Buat Pengumuman"}
            </Button>
          </div>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {isEn ? "Unable to load announcements." : "Gagal memuat data pengumuman kos."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRefresh}>
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <AnnouncementsSkeleton />
        ) : (
          <>
            <section
              aria-label={isEn ? "Announcement summary" : "Ringkasan pengumuman"}
              className="grid grid-cols-2 divide-x divide-y divide-[#F1EFE9] overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:grid-cols-4 sm:divide-y-0"
            >
              <div className="p-5">
                <p className="text-xs font-medium text-nk-text-muted">
                  {isEn ? "Published" : "Total Pengumuman"}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                  {summary.total}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-[#2F6B3C]">
                  {isEn ? "Active" : "Sedang Aktif"}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-[#2F6B3C] tabular-nums">
                  {summary.active}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-nk-text-muted">
                  {isEn ? "Expired" : "Kedaluwarsa"}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-nk-text-muted tabular-nums">
                  {summary.expired}
                </p>
              </div>
              <div className="p-5">
                <p className="text-xs font-medium text-nk-text-muted">
                  {isEn ? "Resident Reads" : "Total Dibaca Penghuni"}
                </p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-nk-text tabular-nums">
                  {summary.totalReads}
                </p>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
              <div className="flex flex-col gap-3 border-b border-[#F1EFE9] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-nk-text">
                    {isEn ? "Broadcast Feed" : "Daftar Pengumuman Terbit"}
                  </h2>
                  <p className="mt-0.5 text-xs text-nk-text-muted tabular-nums">
                    {isEn
                      ? `Showing ${filtered.length} of ${items.length} announcements`
                      : `Menampilkan ${filtered.length} dari ${items.length} pengumuman`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <DashboardSearchInput
                    value={search}
                    onChange={setSearch}
                    placeholder={isEn ? "Search title or message..." : "Cari judul atau isi pengumuman..."}
                    className="w-full sm:w-64"
                  />
                  <div className="w-44">
                    <Select
                      value={propertyFilter}
                      onValueChange={(v) => setPropertyFilter(v ?? "all")}
                      items={propertyFilterItems}
                    >
                      <SelectTrigger aria-label={isEn ? "Filter property" : "Filter properti"} className="h-9 bg-nk-surface text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {propertyFilterItems.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <DashboardFilterDropdown
                    options={statusOptions}
                    value={statusFilter}
                    onChange={setStatusFilter}
                    ariaLabel={isEn ? "Filter announcement status" : "Filter status pengumuman"}
                  />
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <div className="flex size-11 items-center justify-center rounded-full border border-[#E5E4DE] bg-[#FAF9F7] text-nk-text-muted">
                    <Megaphone className="size-5" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-nk-text">
                    {search || propertyFilter !== "all" || statusFilter !== "all"
                      ? isEn
                        ? "No announcements match this filter"
                        : "Tidak ada pengumuman sesuai filter ini"
                      : isEn
                        ? "No announcements published yet"
                        : "Belum ada pengumuman yang diterbitkan"}
                  </p>
                  <p className="mt-1 max-w-sm text-xs text-nk-text-muted">
                    {properties.length === 0
                      ? isEn
                        ? "Add a property first before broadcasting notices to residents."
                        : "Tambahkan properti kos terlebih dahulu untuk mulai membuat pengumuman."
                      : isEn
                        ? "Create your first announcement to inform residents about upcoming updates."
                        : "Buat pengumuman pertama untuk mengabari penghuni kos secara terstruktur."}
                  </p>
                  {properties.length > 0 && !search && propertyFilter === "all" && statusFilter === "all" && (
                    <Button type="button" variant="primary" size="sm" onClick={openCreateModal} className="mt-4">
                      <Plus className="size-3.5" aria-hidden="true" />
                      {isEn ? "Create First Announcement" : "Buat Pengumuman Pertama"}
                    </Button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-[#F1EFE9]">
                  {filtered.map((item) => {
                    const active = isAnnouncementActive(item);
                    const readCount = item._count?.reads ?? 0;

                    return (
                      <article
                        key={item.id}
                        className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-[#FAF9F7]/60 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="min-w-0 max-w-2xl space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-[#FDF8F6] px-2 py-0.5 text-xs font-medium text-nk-accent">
                              {item.property?.name || "-"}
                            </span>
                            <StatusBadge color={active ? "green" : "gray"}>
                              {active ? (isEn ? "Active" : "Aktif") : isEn ? "Expired" : "Kedaluwarsa"}
                            </StatusBadge>
                          </div>
                          <h3 className="text-sm font-semibold text-nk-text">{item.title}</h3>
                          <p className="whitespace-pre-line text-sm leading-relaxed text-nk-text-muted">
                            {item.body}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-nk-text-muted tabular-nums">
                            <span>
                              {isEn ? "Published:" : "Terbit:"} {formatDate(item.publishedAt || item.createdAt, isEn)}
                            </span>
                            {item.expiresAt && (
                              <span>
                                {isEn ? "Ends:" : "Berakhir:"} {formatDate(item.expiresAt, isEn)}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <Eye className="size-3.5" aria-hidden="true" />
                              {isEn ? `${readCount} read(s)` : `${readCount} penghuni membaca`}
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 sm:pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setDeleteTarget(item)}
                            className="text-[#9C3B32] hover:bg-[#FAEAE8] hover:text-[#9C3B32]"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            {isEn ? "Delete" : "Hapus"}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Create Announcement Modal */}
      <Dialog open={createOpen} onOpenChange={(o) => !isSubmitting && setCreateOpen(o)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{isEn ? "Create Announcement" : "Buat Pengumuman Kos"}</DialogTitle>
            <DialogDescription className="text-xs">
              {isEn
                ? "Active residents of the selected property will immediately see this notice."
                : "Pengumuman akan langsung tampil di halaman Pengumuman semua penghuni aktif pada properti terpilih."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="mt-2 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ann-property" className="text-xs font-medium text-nk-text">
                {isEn ? "Target Property" : "Properti Kos"}
              </Label>
              <Select
                value={formPropertyId}
                onValueChange={(v) => v && setFormPropertyId(v)}
                items={propertyCreateItems}
              >
                <SelectTrigger id="ann-property" className="w-full bg-nk-surface text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {propertyCreateItems.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ann-title" className="text-xs font-medium text-nk-text">
                {isEn ? "Title" : "Judul Pengumuman"}
              </Label>
              <Input
                id="ann-title"
                required
                minLength={3}
                maxLength={160}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={isEn ? "e.g. Water tank cleaning schedule" : "Contoh: Jadwal pengurasan toren air"}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ann-body" className="text-xs font-medium text-nk-text">
                {isEn ? "Message" : "Isi Pengumuman"}
              </Label>
              <Textarea
                id="ann-body"
                required
                minLength={3}
                maxLength={5000}
                rows={4}
                value={formBody}
                onChange={(e) => setFormBody(e.target.value)}
                placeholder={
                  isEn
                    ? "Write clear details including dates or actions for residents."
                    : "Tuliskan detail waktu, lokasi terdampak, dan imbauan untuk penghuni."
                }
                className="resize-none bg-nk-surface text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ann-expires" className="text-xs font-medium text-nk-text">
                {isEn ? "Visible Until (Optional)" : "Berlaku Hingga (Opsional)"}
              </Label>
              <Input
                id="ann-expires"
                type="date"
                value={formExpiresDate}
                onChange={(e) => setFormExpiresDate(e.target.value)}
              />
              <p className="text-xs text-nk-text-muted">
                {isEn
                  ? "Leave blank to keep the announcement active indefinitely."
                  : "Kosongkan jika pengumuman berlaku seterusnya sampai dihapus manual."}
              </p>
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                {isEn ? "Cancel" : "Batal"}
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
                {isSubmitting && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                {isEn ? "Publish Announcement" : "Terbitkan Pengumuman"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          {deleteTarget && (
            <>
              <DialogHeader>
                <DialogTitle>{isEn ? "Delete Announcement?" : "Hapus Pengumuman?"}</DialogTitle>
                <DialogDescription className="text-xs">
                  {deleteTarget.title} · {deleteTarget.property?.name || "-"}
                </DialogDescription>
              </DialogHeader>
              <p className="text-xs text-nk-text-muted">
                {isEn
                  ? "Residents will no longer see this announcement."
                  : "Pengumuman ini akan dihapus permanen dan tidak lagi terlihat oleh penghuni."}
              </p>
              <DialogFooter className="mt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
                  {isEn ? "Cancel" : "Batal"}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                >
                  {isDeleting && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                  {isEn ? "Confirm Delete" : "Ya, Hapus"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
