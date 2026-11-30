import type { Booking } from "./data/types";
import { needsOwnerTerminationReview } from "./owner-bookings";

export type OwnerRefundStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "PROCESSED"
  | "CANCELLED";

export interface OwnerRefundItem {
  id: string;
  bookingId: string;
  rawBookingId: string;
  bookingStatus: string;
  propertyName: string;
  propertySlug: string;
  user: string;
  userEmail: string;
  userPhone?: string | null;
  amount: number;
  reason: string;
  status: OwnerRefundStatus;
  uiStatus: "diajukan" | "disetujui" | "ditolak" | "diproses" | "dibatalkan";
  rejectionReason: string | null;
  adminNote: string | null;
  requestedAt: string;
  decidedAt?: string | null;
  processedAt?: string | null;
  payment?: {
    id: string;
    amount: number;
    method: string;
    status: string;
  } | null;
}

export interface OwnerRefundSummary {
  pendingTerminationReviews: number;
  approvedTerminations: number;
  pendingPaymentRefunds: number;
  processedPaymentRefunds: number;
  totalSettledAmount: number;
}

/** Summarizes both early-lease terminations and payment refund requests for an owner. */
export function computeOwnerRefundSummary(
  bookings: Booking[],
  refunds: OwnerRefundItem[]
): OwnerRefundSummary {
  let pendingTerminationReviews = 0;
  let approvedTerminations = 0;
  let totalSettledAmount = 0;

  for (const b of bookings) {
    if (needsOwnerTerminationReview(b)) {
      pendingTerminationReviews++;
    }
    if (b.terminationStatus === "APPROVED") {
      approvedTerminations++;
      totalSettledAmount += Number(b.terminationRefundAmount || 0);
    }
  }

  let pendingPaymentRefunds = 0;
  let processedPaymentRefunds = 0;

  for (const r of refunds) {
    if (r.status === "PENDING" || r.status === "APPROVED") {
      pendingPaymentRefunds++;
    } else if (r.status === "PROCESSED") {
      processedPaymentRefunds++;
      totalSettledAmount += Number(r.amount || 0);
    }
  }

  return {
    pendingTerminationReviews,
    approvedTerminations,
    pendingPaymentRefunds,
    processedPaymentRefunds,
    totalSettledAmount,
  };
}

/** Filters and prioritizes owner early-termination bookings, putting actionable requests first. */
export function filterOwnerTerminationBookings(
  bookings: Booking[],
  searchQuery: string
): Booking[] {
  const q = searchQuery.trim().toLowerCase();
  const list = bookings.filter((b) => b.terminationStatus && b.terminationStatus !== "NONE");
  list.sort((a, b) => {
    const aNeeds = needsOwnerTerminationReview(a) ? 0 : 1;
    const bNeeds = needsOwnerTerminationReview(b) ? 0 : 1;
    if (aNeeds !== bNeeds) return aNeeds - bNeeds;
    return b.createdAt.localeCompare(a.createdAt);
  });
  if (!q) return list;
  return list.filter((b) =>
    [b.code, b.applicantName, b.propertyName, b.roomNumber, b.terminationReason]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q)
  );
}

/** Filters payment refund rows by refund status ("all" or RefundStatus) and search query. */
export function filterOwnerRefunds(
  refunds: OwnerRefundItem[],
  statusFilter: string,
  searchQuery: string
): OwnerRefundItem[] {
  const q = searchQuery.trim().toLowerCase();

  return refunds.filter((r) => {
    if (statusFilter !== "all" && r.status !== statusFilter) return false;
    if (!q) return true;

    return [r.bookingId, r.propertyName, r.user, r.userEmail, r.reason, r.adminNote]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

export async function fetchOwnerRefunds(signal?: AbortSignal): Promise<OwnerRefundItem[]> {
  const res = await fetch("/api/refunds?limit=100", { signal });
  if (!res.ok) {
    throw new Error("Gagal memuat daftar pengajuan refund.");
  }
  const json = await res.json();
  return Array.isArray(json?.data) ? (json.data as OwnerRefundItem[]) : [];
}
