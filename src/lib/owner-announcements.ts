export type OwnerAnnouncementStatusFilter = "all" | "active" | "expired";

export interface OwnerAnnouncementItem {
  id: string;
  propertyId?: string;
  title: string;
  body: string;
  publishedAt: string;
  expiresAt?: string | null;
  createdAt: string;
  property?: {
    id: string;
    name: string;
    slug: string;
  } | null;
  _count?: {
    reads: number;
  };
}

export interface OwnerAnnouncementSummary {
  total: number;
  active: number;
  expired: number;
  totalReads: number;
}

/** Returns true unless the announcement has a past `expiresAt` timestamp. */
export function isAnnouncementActive(item: Pick<OwnerAnnouncementItem, "expiresAt">, nowMs = Date.now()): boolean {
  if (!item.expiresAt) return true;
  const expiresMs = new Date(item.expiresAt).getTime();
  return Number.isNaN(expiresMs) || expiresMs > nowMs;
}

/** Converts an optional YYYY-MM-DD date input to a valid UTC end-of-day ISO string. */
export function formatAnnouncementExpiryIso(dateValue: string): string | undefined {
  const trimmed = dateValue.trim();
  if (!trimmed) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return undefined;
  return `${trimmed}T23:59:59.000Z`;
}

/** Computes aggregate counts and total resident read receipts across owner announcements. */
export function computeAnnouncementSummary(
  items: OwnerAnnouncementItem[],
  nowMs = Date.now()
): OwnerAnnouncementSummary {
  let active = 0;
  let expired = 0;
  let totalReads = 0;

  for (const item of items) {
    if (isAnnouncementActive(item, nowMs)) active++;
    else expired++;
    totalReads += item._count?.reads ?? 0;
  }

  return {
    total: items.length,
    active,
    expired,
    totalReads,
  };
}

/** Filters announcements by property slug ("all" or slug), lifecycle status, and text query. */
export function filterOwnerAnnouncements(
  items: OwnerAnnouncementItem[],
  propertySlug: string,
  statusFilter: OwnerAnnouncementStatusFilter,
  searchQuery: string,
  nowMs = Date.now()
): OwnerAnnouncementItem[] {
  const q = searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (propertySlug !== "all" && item.property?.slug !== propertySlug && item.property?.id !== propertySlug) {
      return false;
    }
    const active = isAnnouncementActive(item, nowMs);
    if (statusFilter === "active" && !active) return false;
    if (statusFilter === "expired" && active) return false;
    if (!q) return true;

    return [item.title, item.body, item.property?.name]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

export async function fetchOwnerAnnouncements(signal?: AbortSignal): Promise<OwnerAnnouncementItem[]> {
  const res = await fetch("/api/announcements", { signal });
  if (!res.ok) {
    throw new Error("Gagal memuat pengumuman kos.");
  }
  const json = await res.json();
  return Array.isArray(json?.data) ? (json.data as OwnerAnnouncementItem[]) : [];
}

export async function createOwnerAnnouncement(input: {
  propertyId: string;
  title: string;
  body: string;
  expiresDate?: string;
}): Promise<OwnerAnnouncementItem> {
  const expiresAt = input.expiresDate ? formatAnnouncementExpiryIso(input.expiresDate) : undefined;
  const res = await fetch("/api/announcements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      propertyId: input.propertyId,
      title: input.title.trim(),
      body: input.body.trim(),
      ...(expiresAt ? { expiresAt } : {}),
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || "Gagal menerbitkan pengumuman.");
  }
  return json.data as OwnerAnnouncementItem;
}

export async function deleteOwnerAnnouncement(id: string): Promise<void> {
  const res = await fetch(`/api/announcements/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json?.error?.message || json?.message || "Gagal menghapus pengumuman.");
  }
}
