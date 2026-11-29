export type ActivityType =
  | "booking"
  | "payment"
  | "favorite"
  | "review"
  | "status"
  | "refund"
  | "info";

export interface ActivityItem {
  id: string;
  type: ActivityType;
  titleId: string;
  titleEn: string;
  subject: string;
  at: string;
}

export interface ActivitySourceData {
  bookings?: Array<{
    id: string;
    code?: string | null;
    status?: string | null;
    propertyName?: string | null;
    property?: { name?: string | null } | null;
    createdAt?: string | null;
    updatedAt?: string | null;
  }>;
  invoices?: Array<{
    id: string;
    code?: string | null;
    status?: string | null;
    propertyName?: string | null;
    property?: { name?: string | null } | null;
    paidAt?: string | null;
    createdAt?: string | null;
  }>;
  favorites?: Array<{
    slug?: string | null;
    name?: string | null;
    createdAt?: string | null;
  }>;
  reviews?: Array<{
    id: string;
    propertyName?: string | null;
    property?: { name?: string | null } | null;
    createdAt?: string | null;
  }>;
}

export function timeAgoKey(
  at: string,
  now: Date = new Date()
): { key: string; count?: number } {
  const thenMs = new Date(at).getTime();
  if (Number.isNaN(thenMs)) return { key: "today" };
  const days = Math.floor((now.getTime() - thenMs) / 86_400_000);
  if (days <= 0) return { key: "today" };
  if (days === 1) return { key: "yesterday" };
  if (days < 7) return { key: "daysAgo", count: days };
  if (days < 30) return { key: "weeksAgo", count: Math.floor(days / 7) };
  return { key: "monthsAgo", count: Math.floor(days / 30) };
}

export function buildDashboardActivities(source: ActivitySourceData): ActivityItem[] {
  const out: ActivityItem[] = [];

  for (const b of source.bookings ?? []) {
    const subject = b.property?.name || b.propertyName || b.code || "Kost";
    const status = String(b.status || "").toUpperCase();
    const at = b.updatedAt || b.createdAt;
    if (!at) continue;

    if (status === "APPROVED_AWAITING_PAYMENT") {
      out.push({
        id: `bk-${b.id}`,
        type: "status",
        titleId: "Booking disetujui, menunggu pembayaran",
        titleEn: "Booking approved, awaiting payment",
        subject,
        at,
      });
    } else if (status === "ACTIVE" || status === "COMPLETED") {
      out.push({
        id: `bk-${b.id}`,
        type: "booking",
        titleId: "Booking sewa aktif",
        titleEn: "Rental booking active",
        subject,
        at,
      });
    } else if (status === "REJECTED" || status === "CANCELLED" || status === "EXPIRED") {
      out.push({
        id: `bk-${b.id}`,
        type: "status",
        titleId: "Status pengajuan diperbarui",
        titleEn: "Booking status updated",
        subject,
        at,
      });
    } else {
      out.push({
        id: `bk-${b.id}`,
        type: "booking",
        titleId: "Booking diajukan",
        titleEn: "Booking submitted",
        subject,
        at,
      });
    }
  }

  for (const inv of source.invoices ?? []) {
    const status = String(inv.status || "").toUpperCase();
    if (status !== "PAID") continue;
    const at = inv.paidAt || inv.createdAt;
    if (!at) continue;
    const label = inv.code || inv.id;
    const prop = inv.property?.name || inv.propertyName || "Kost";
    out.push({
      id: `inv-${inv.id}`,
      type: "payment",
      titleId: "Pembayaran terkonfirmasi",
      titleEn: "Payment confirmed",
      subject: `${prop} · ${label}`,
      at,
    });
  }

  for (const fav of source.favorites ?? []) {
    if (!fav.createdAt || !fav.name) continue;
    out.push({
      id: `fav-${fav.slug || fav.name}`,
      type: "favorite",
      titleId: "Ditambahkan ke favorit",
      titleEn: "Added to favorites",
      subject: fav.name,
      at: fav.createdAt,
    });
  }

  for (const rev of source.reviews ?? []) {
    if (!rev.createdAt) continue;
    out.push({
      id: `rev-${rev.id}`,
      type: "review",
      titleId: "Ulasan dikirim",
      titleEn: "Review submitted",
      subject: rev.property?.name || rev.propertyName || "Kost",
      at: rev.createdAt,
    });
  }

  return out.sort((a, b) => b.at.localeCompare(a.at));
}
