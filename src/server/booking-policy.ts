import type { BookingStatus, UserRole } from "@prisma/client";

const ownerTransitions: Partial<Record<BookingStatus, readonly BookingStatus[]>> = {
  PENDING: ["APPROVED_AWAITING_PAYMENT", "REJECTED"],
  APPROVED_AWAITING_PAYMENT: ["CANCELLED"],
};

const seekerTransitions: Partial<Record<BookingStatus, readonly BookingStatus[]>> = {
  PENDING: ["CANCELLED"],
  APPROVED_AWAITING_PAYMENT: ["CANCELLED"],
};

export function canTransitionBooking(
  current: BookingStatus,
  next: BookingStatus,
  role: UserRole,
): boolean {
  if (role === "ADMIN") return current !== next;
  if (role === "SEEKER" && next === "CANCELLED") {
    return current === "PENDING" || current === "APPROVED_AWAITING_PAYMENT";
  }
  const transitions = role === "OWNER" ? ownerTransitions : seekerTransitions;
  return transitions[current]?.includes(next) ?? false;
}
