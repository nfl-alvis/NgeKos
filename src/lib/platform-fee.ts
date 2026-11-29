/**
 * Platform Service Fee & Revenue Domain Policy (Mamikos Model).
 *
 * - Online rent & booking checkout via Midtrans (`BOOK-*`, `INV-*`):
 *   Transparent 1.5% (`PLATFORM_SERVICE_FEE_BPS = 150`) service fee is added
 *   on top of the owner's listed base rent/deposit. Owners receive 100% of
 *   `baseAmount` (`ownerNetAmount = baseAmount`), while `feeAmount` accrues to
 *   the platform.
 * - Manual off-platform invoice settlements (`MANUAL`, `BANK_TRANSFER`, `CASH`):
 *   0% platform service fee (`feeAmount = 0`), no automatic wallet escrow credit.
 * - Owner SaaS subscriptions (`SUB-*`):
 *   0% service fee commission (`feeAmount = 0`); 100% of plan price is SaaS revenue.
 */

export const PLATFORM_SERVICE_FEE_BPS = 150;

export type PaymentRevenueKind =
  | "BOOKING_ONLINE"
  | "INVOICE_ONLINE"
  | "INVOICE_MANUAL"
  | "SUBSCRIPTION";

export type OnlineRentalKind = "BOOKING_ONLINE" | "INVOICE_ONLINE";

export interface ServiceFeeBreakdown {
  kind: PaymentRevenueKind;
  baseAmount: number;
  feeRateBps: number;
  feeAmount: number;
  grossAmount: number;
  ownerNetAmount: number;
  platformRevenueAmount: number;
}

export interface StoredPaymentFeeLike {
  amount: unknown;
  baseAmount?: unknown;
  feeRateBps?: unknown;
  feeAmount?: unknown;
  netAmount?: unknown;
  midtransOrderId?: string | null;
  reference?: string | null;
  method?: string | null;
  bookingId?: string | null;
  invoiceId?: string | null;
}

export type ParsedMidtransOrder =
  | { kind: "BOOKING"; identifier: string }
  | { kind: "INVOICE"; identifier: string }
  | { kind: "SUBSCRIPTION"; identifier: string };

function normalizeIdr(value: unknown): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

/**
 * Computes itemized payment breakdown from an owner's base price / invoice amount.
 */
export function calculateServiceFeeBreakdown(
  baseAmount: number,
  kind: PaymentRevenueKind
): ServiceFeeBreakdown {
  const base = normalizeIdr(baseAmount);

  if (kind === "BOOKING_ONLINE" || kind === "INVOICE_ONLINE") {
    const feeAmount = Math.round((base * PLATFORM_SERVICE_FEE_BPS) / 10_000);
    return {
      kind,
      baseAmount: base,
      feeRateBps: PLATFORM_SERVICE_FEE_BPS,
      feeAmount,
      grossAmount: base + feeAmount,
      ownerNetAmount: base,
      platformRevenueAmount: feeAmount,
    };
  }

  if (kind === "SUBSCRIPTION") {
    return {
      kind,
      baseAmount: base,
      feeRateBps: 0,
      feeAmount: 0,
      grossAmount: base,
      ownerNetAmount: 0,
      platformRevenueAmount: base,
    };
  }

  return {
    kind: "INVOICE_MANUAL",
    baseAmount: base,
    feeRateBps: 0,
    feeAmount: 0,
    grossAmount: base,
    ownerNetAmount: base,
    platformRevenueAmount: 0,
  };
}

/**
 * Classifies a payment row / checkout intent without inventing fees on subscriptions or manual payments.
 */
export function classifyPaymentKind(input: {
  orderId?: string | null;
  method?: string | null;
  bookingId?: string | null;
  invoiceId?: string | null;
}): PaymentRevenueKind {
  const orderId = input.orderId?.trim() || "";
  if (orderId.startsWith("SUB-")) return "SUBSCRIPTION";
  if (orderId.startsWith("INV-")) return "INVOICE_ONLINE";

  const method = (input.method || "").toUpperCase();
  if (input.invoiceId) {
    return method === "MIDTRANS" ? "INVOICE_ONLINE" : "INVOICE_MANUAL";
  }
  if (orderId.startsWith("BOOK-") || input.bookingId) {
    return "BOOKING_ONLINE";
  }

  return method === "MIDTRANS" ? "BOOKING_ONLINE" : "INVOICE_MANUAL";
}

/**
 * Extracts honest persisted fee & net figures from a stored payment record.
 * Never fabricates 1.5% on subscriptions, manual payments, or pre-fee legacy records.
 */
export function extractPaymentFeeFromRecord(
  record: StoredPaymentFeeLike
): ServiceFeeBreakdown {
  const grossAmount = normalizeIdr(record.amount);
  const kind = classifyPaymentKind({
    orderId: record.midtransOrderId || record.reference,
    method: record.method,
    bookingId: record.bookingId,
    invoiceId: record.invoiceId,
  });

  if (kind === "SUBSCRIPTION") {
    return {
      kind,
      baseAmount: grossAmount,
      feeRateBps: 0,
      feeAmount: 0,
      grossAmount,
      ownerNetAmount: 0,
      platformRevenueAmount: grossAmount,
    };
  }

  const hasPersistedBase =
    record.baseAmount !== null && record.baseAmount !== undefined;
  const hasPersistedFee =
    record.feeAmount !== null && record.feeAmount !== undefined;

  if (hasPersistedBase || hasPersistedFee) {
    const feeAmount = hasPersistedFee ? normalizeIdr(record.feeAmount) : 0;
    const baseAmount = hasPersistedBase
      ? normalizeIdr(record.baseAmount)
      : Math.max(0, grossAmount - feeAmount);
    const ownerNetAmount =
      record.netAmount !== null && record.netAmount !== undefined
        ? normalizeIdr(record.netAmount)
        : baseAmount;
    const feeRateBps =
      record.feeRateBps !== null && record.feeRateBps !== undefined
        ? Math.max(0, Math.round(Number(record.feeRateBps)))
        : feeAmount > 0
          ? PLATFORM_SERVICE_FEE_BPS
          : 0;

    return {
      kind,
      baseAmount,
      feeRateBps,
      feeAmount,
      grossAmount,
      ownerNetAmount,
      platformRevenueAmount: feeAmount,
    };
  }

  // Legacy / unlinked rows without persisted fee columns record 0 fee honestly.
  return {
    kind,
    baseAmount: grossAmount,
    feeRateBps: 0,
    feeAmount: 0,
    grossAmount,
    ownerNetAmount: grossAmount,
    platformRevenueAmount: 0,
  };
}

/**
 * Resolves authoritative Midtrans expected gross_amount and clean owner/platform split.
 * Prevents tampering on webhook/status sync and prevents service fees from leaking into owner escrow.
 */
export function resolveExpectedOnlineCheckout(
  baseAmount: number,
  kind: OnlineRentalKind,
  storedPayment?: Partial<StoredPaymentFeeLike> | null
): { expectedGrossAmount: number; breakdown: ServiceFeeBreakdown } {
  const computed = calculateServiceFeeBreakdown(baseAmount, kind);

  if (storedPayment && storedPayment.amount != null) {
    const storedGross = normalizeIdr(storedPayment.amount);
    if (storedGross > 0) {
      const hasExplicitFee =
        storedPayment.feeAmount !== null && storedPayment.feeAmount !== undefined;
      const storedBase =
        storedPayment.baseAmount !== null && storedPayment.baseAmount !== undefined
          ? normalizeIdr(storedPayment.baseAmount)
          : computed.baseAmount;
      const feeAmount = hasExplicitFee
        ? normalizeIdr(storedPayment.feeAmount)
        : Math.max(0, storedGross - storedBase);
      const ownerNetAmount =
        storedPayment.netAmount !== null && storedPayment.netAmount !== undefined
          ? normalizeIdr(storedPayment.netAmount)
          : Math.max(0, storedGross - feeAmount);
      const feeRateBps =
        storedPayment.feeRateBps !== null && storedPayment.feeRateBps !== undefined
          ? Math.max(0, Math.round(Number(storedPayment.feeRateBps)))
          : feeAmount > 0
            ? PLATFORM_SERVICE_FEE_BPS
            : 0;

      return {
        expectedGrossAmount: storedGross,
        breakdown: {
          kind,
          baseAmount: ownerNetAmount,
          feeRateBps,
          feeAmount,
          grossAmount: storedGross,
          ownerNetAmount,
          platformRevenueAmount: feeAmount,
        },
      };
    }
  }

  return {
    expectedGrossAmount: computed.grossAmount,
    breakdown: computed,
  };
}

export function buildMidtransOrderId(
  kind: "BOOKING" | "INVOICE" | "SUBSCRIPTION",
  identifier: string,
  timestamp = Date.now()
): string {
  const prefix = kind === "BOOKING" ? "BOOK" : kind === "INVOICE" ? "INV" : "SUB";
  return `${prefix}-${identifier}-${timestamp}`;
}

export function parseMidtransOrderId(orderId: string): ParsedMidtransOrder | null {
  if (!orderId) return null;

  if (orderId.startsWith("BOOK-")) {
    const lastDash = orderId.lastIndexOf("-");
    const identifier = lastDash > 5 ? orderId.slice(5, lastDash) : orderId.slice(5);
    return identifier ? { kind: "BOOKING", identifier } : null;
  }

  if (orderId.startsWith("INV-")) {
    const lastDash = orderId.lastIndexOf("-");
    const identifier = lastDash > 4 ? orderId.slice(4, lastDash) : orderId.slice(4);
    return identifier ? { kind: "INVOICE", identifier } : null;
  }

  if (orderId.startsWith("SUB-")) {
    const lastDash = orderId.lastIndexOf("-");
    const identifier = lastDash > 4 ? orderId.slice(4, lastDash) : orderId.slice(4);
    return identifier ? { kind: "SUBSCRIPTION", identifier } : null;
  }

  return null;
}
