import type { Booking } from "@/lib/data/types";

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
