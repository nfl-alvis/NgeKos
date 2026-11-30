import type { Booking, BookingStatus } from "@/lib/data/types";

export type OwnerBookingFilter =
  | "all"
  | "pending"
  | "processing"
  | "attention"
  | "done"
  | "rejected";

export interface OwnerBookingCounts {
  total: number;
  pending: number;
  processing: number;
  attention: number;
  done: number;
  rejected: number;
}

/** True when a tenant has requested early termination awaiting the owner's decision. */
export function needsOwnerTerminationReview(b: Pick<Booking, "status" | "terminationStatus" | "terminationRequestedBy">): boolean {
  return (
    b.status === "active" &&
    b.terminationStatus === "REQUESTED" &&
    b.terminationRequestedBy === "TENANT"
  );
}

/** True when an active tenant has requested checkout inspection and has not yet checked out. */
export function needsOwnerCheckoutReview(b: Pick<Booking, "status" | "checkedOutAt" | "checkOutRequestedAt">): boolean {
  return b.status === "active" && !b.checkedOutAt && Boolean(b.checkOutRequestedAt);
}

/** True when an owner action is needed for early termination or check-out inspection. */
export function needsOwnerAttention(
  b: Pick<Booking, "status" | "terminationStatus" | "terminationRequestedBy" | "checkedOutAt" | "checkOutRequestedAt">
): boolean {
  return needsOwnerTerminationReview(b) || needsOwnerCheckoutReview(b);
}

/** True when the owner has initiated early termination awaiting the tenant's approval. */
export function needsTenantTerminationReview(b: Pick<Booking, "status" | "terminationStatus" | "terminationRequestedBy">): boolean {
  return (
    b.status === "active" &&
    b.terminationStatus === "REQUESTED" &&
    b.terminationRequestedBy === "OWNER"
  );
}

const REJECTED_STATUSES = new Set(["rejected", "expired", "cancelled"]);

export function matchesOwnerBookingFilter(booking: Booking, filter: OwnerBookingFilter): boolean {
  switch (filter) {
    case "pending":
      return booking.status === "pending";
    case "processing":
      return booking.status === "approved-awaiting-payment";
    case "attention":
      return needsOwnerAttention(booking);
    case "done":
      return booking.status === "active";
    case "rejected":
      return REJECTED_STATUSES.has(booking.status);
    default:
      return true;
  }
}

export function computeOwnerBookingCounts(bookings: Booking[]): OwnerBookingCounts {
  let pending = 0;
  let processing = 0;
  let attention = 0;
  let done = 0;
  let rejected = 0;

  for (const b of bookings) {
    if (b.status === "pending") pending++;
    else if (b.status === "approved-awaiting-payment") processing++;
    else if (b.status === "active") done++;
    else if (REJECTED_STATUSES.has(b.status)) rejected++;

    if (needsOwnerAttention(b)) attention++;
  }

  return {
    total: bookings.length,
    pending,
    processing,
    attention,
    done,
    rejected,
  };
}

export function filterOwnerBookings(
  bookings: Booking[],
  filter: OwnerBookingFilter,
  searchQuery: string
): Booking[] {
  const q = searchQuery.trim().toLowerCase();

  return bookings.filter((b) => {
    if (!matchesOwnerBookingFilter(b, filter)) return false;
    if (!q) return true;

    return [
      b.applicantName,
      b.code,
      b.id,
      b.propertyName,
      b.roomType,
      b.roomNumber,
      b.applicantPhone,
      b.applicantEmail,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

export interface OwnerBookingApiDto {
  id: string;
  code?: string | null;
  status: string;
  statusNote?: string | null;
  note?: string | null;
  startDate: string;
  createdAt: string;
  approvedAt?: string | null;
  updatedAt?: string | null;
  propertyId?: string | null;
  property?: { slug?: string | null; name?: string | null; city?: string | null } | null;
  roomTypeId?: string | null;
  roomType?: { name?: string | null } | null;
  roomUnitId?: string | null;
  roomUnit?: { number?: string | null } | null;
  applicant?: { fullName?: string | null; phone?: string | null; email?: string | null } | null;
  depositSnapshot?: number | string | null;
  monthlyPriceSnapshot?: number | null;
  checkedInAt?: string | null;
  checkInNotes?: string | null;
  checkOutRequestedAt?: string | null;
  checkOutDate?: string | null;
  checkOutNotes?: string | null;
  refundBankInfo?: Booking["refundBankInfo"] | null;
  checkedOutAt?: string | null;
  inspectionNotes?: string | null;
  depositRefundAmount?: number | string | null;
  terminationStatus?: string | null;
  terminationRequestedBy?: string | null;
  terminationReason?: string | null;
  terminationRefundAmount?: number | string | null;
}

const BOOKING_STATUS_MAP: Record<string, BookingStatus> = {
  PENDING: "pending",
  APPROVED_AWAITING_PAYMENT: "approved-awaiting-payment",
  ACTIVE: "active",
  REJECTED: "rejected",
  EXPIRED: "expired",
  CANCELLED: "cancelled",
  COMPLETED: "active",
};

/** Maps a raw `/api/bookings?as=owner` DTO into the UI `Booking` domain type. */
export function mapOwnerBookingDto(b: OwnerBookingApiDto, isEn: boolean): Booking {
  const timeline: { at: string; stage: "diajukan" | "disetujui" | "menunggu-bayar" | "lunas" }[] = [];
  if (b.createdAt) timeline.push({ at: b.createdAt, stage: "diajukan" });
  if (b.approvedAt) {
    timeline.push({ at: b.approvedAt, stage: "disetujui" });
    timeline.push({ at: b.approvedAt, stage: "menunggu-bayar" });
  }
  if (b.status === "ACTIVE" || b.status === "COMPLETED") {
    timeline.push({ at: b.updatedAt || b.createdAt, stage: "lunas" });
  }

  return {
    id: b.id,
    code: b.code || b.id,
    propertySlug: b.property?.slug || b.propertyId || "",
    propertyName: b.property?.name || "Kost",
    city: b.property?.city || "",
    roomType: b.roomType?.name || (isEn ? "Standard Room" : "Kamar Reguler"),
    roomId: b.roomUnitId || b.roomTypeId || "",
    roomNumber: b.roomUnit?.number || "-",
    startDate:
      typeof b.startDate === "string"
        ? b.startDate.slice(0, 10)
        : new Date(b.startDate).toISOString().slice(0, 10),
    note: b.note || undefined,
    status: BOOKING_STATUS_MAP[b.status] || "pending",
    statusNote: b.statusNote || undefined,
    applicantName: b.applicant?.fullName || (isEn ? "Applicant" : "Pemohon"),
    applicantPhone: b.applicant?.phone || "-",
    applicantEmail: b.applicant?.email || "-",
    createdAt: b.createdAt,
    payDeadlineMin: 1440,
    usesDp: Boolean(b.depositSnapshot),
    monthlyPrice: b.monthlyPriceSnapshot || 0,
    timeline: timeline.length > 0 ? timeline : [{ at: b.createdAt, stage: "diajukan" }],
    payments: [],
    checkedInAt: b.checkedInAt || null,
    checkInNotes: b.checkInNotes || null,
    checkOutRequestedAt: b.checkOutRequestedAt || null,
    checkOutDate: b.checkOutDate || null,
    checkOutNotes: b.checkOutNotes || null,
    refundBankInfo: b.refundBankInfo || null,
    checkedOutAt: b.checkedOutAt || null,
    inspectionNotes: b.inspectionNotes || null,
    depositRefundAmount: b.depositRefundAmount ? Number(b.depositRefundAmount) : null,
    terminationStatus: (b.terminationStatus as Booking["terminationStatus"]) || "NONE",
    terminationRequestedBy: (b.terminationRequestedBy as Booking["terminationRequestedBy"]) || null,
    terminationReason: b.terminationReason || null,
    terminationRefundAmount: b.terminationRefundAmount ? Number(b.terminationRefundAmount) : null,
  };
}

/** Shared summary of an owner-owned property for filters and selectors. */
export interface OwnerPropertyOption {
  id: string;
  slug: string;
  name: string;
}

/** Fetches up to 100 properties owned by the authenticated owner, throwing on HTTP error. */
export async function fetchOwnerProperties(signal?: AbortSignal): Promise<OwnerPropertyOption[]> {
  const res = await fetch("/api/properties?mine=true&limit=100", { signal });
  if (!res.ok) {
    throw new Error("Gagal memuat daftar properti.");
  }
  const json = await res.json();
  return Array.isArray(json?.data) ? (json.data as OwnerPropertyOption[]) : [];
}

/** Fetches bookings belonging to the signed-in owner and maps them uniformly. */
export async function fetchOwnerBookings(isEn: boolean, signal?: AbortSignal): Promise<Booking[]> {
  const res = await fetch("/api/bookings?as=owner&limit=100", { signal });
  if (!res.ok) {
    throw new Error(isEn ? "Unable to load incoming bookings." : "Gagal memuat data booking.");
  }
  const json = await res.json();
  const raw = Array.isArray(json?.data)
    ? json.data
    : Array.isArray(json?.data?.items)
      ? json.data.items
      : [];
  return (raw as OwnerBookingApiDto[]).map((b) => mapOwnerBookingDto(b, isEn));
}
