import { describe, expect, it } from "vitest";
import {
  PLATFORM_SERVICE_FEE_BPS,
  buildMidtransOrderId,
  calculateServiceFeeBreakdown,
  classifyPaymentKind,
  extractPaymentFeeFromRecord,
  parseMidtransOrderId,
  resolveExpectedOnlineCheckout,
} from "./platform-fee";

describe("platform-fee: Mamikos-style transparent service fee domain module", () => {
  it("calculates 1.5% tenant service fee and preserves 100% owner net for online booking & invoice", () => {
    const booking = calculateServiceFeeBreakdown(2_500_000, "BOOKING_ONLINE");
    expect(PLATFORM_SERVICE_FEE_BPS).toBe(150);
    expect(booking).toEqual({
      kind: "BOOKING_ONLINE",
      baseAmount: 2_500_000,
      feeRateBps: 150,
      feeAmount: 37_500,
      grossAmount: 2_537_500,
      ownerNetAmount: 2_500_000,
      platformRevenueAmount: 37_500,
    });

    const invoice = calculateServiceFeeBreakdown(850_000, "INVOICE_ONLINE");
    expect(invoice).toEqual({
      kind: "INVOICE_ONLINE",
      baseAmount: 850_000,
      feeRateBps: 150,
      feeAmount: 12_750,
      grossAmount: 862_750,
      ownerNetAmount: 850_000,
      platformRevenueAmount: 12_750,
    });
  });

  it("rounds fractional fee cleanly and handles zero or negative amounts safely", () => {
    const fractional = calculateServiceFeeBreakdown(333, "BOOKING_ONLINE");
    expect(fractional.feeAmount).toBe(5);
    expect(fractional.grossAmount).toBe(338);
    expect(fractional.ownerNetAmount).toBe(333);

    const zero = calculateServiceFeeBreakdown(0, "BOOKING_ONLINE");
    expect(zero.feeAmount).toBe(0);
    expect(zero.grossAmount).toBe(0);
    expect(zero.ownerNetAmount).toBe(0);

    const negative = calculateServiceFeeBreakdown(-5000, "INVOICE_ONLINE");
    expect(negative.baseAmount).toBe(0);
    expect(negative.feeAmount).toBe(0);
    expect(negative.grossAmount).toBe(0);
  });

  it("charges 0% service fee for manual owner invoices and owner SaaS subscriptions", () => {
    const manual = calculateServiceFeeBreakdown(1_500_000, "INVOICE_MANUAL");
    expect(manual).toEqual({
      kind: "INVOICE_MANUAL",
      baseAmount: 1_500_000,
      feeRateBps: 0,
      feeAmount: 0,
      grossAmount: 1_500_000,
      ownerNetAmount: 1_500_000,
      platformRevenueAmount: 0,
    });

    const sub = calculateServiceFeeBreakdown(249_000, "SUBSCRIPTION");
    expect(sub).toEqual({
      kind: "SUBSCRIPTION",
      baseAmount: 249_000,
      feeRateBps: 0,
      feeAmount: 0,
      grossAmount: 249_000,
      ownerNetAmount: 0,
      platformRevenueAmount: 249_000,
    });
  });

  it("classifies payment records accurately by orderId, method, and links", () => {
    expect(
      classifyPaymentKind({
        orderId: "SUB-58983471-professional-1795",
        method: "MIDTRANS",
      })
    ).toBe("SUBSCRIPTION");

    expect(
      classifyPaymentKind({
        orderId: "INV-c8efe8fd-1795",
        method: "MIDTRANS",
        invoiceId: "inv-1",
      })
    ).toBe("INVOICE_ONLINE");

    expect(
      classifyPaymentKind({
        invoiceId: "inv-1",
        method: "MANUAL",
      })
    ).toBe("INVOICE_MANUAL");

    expect(
      classifyPaymentKind({
        orderId: "BOOK-BK-001-1795",
        method: "MIDTRANS",
        bookingId: "book-1",
      })
    ).toBe("BOOKING_ONLINE");
  });

  it("reads persisted DB fees honestly without inventing fake 1.5% on subscriptions or manual transfers", () => {
    // New online booking with persisted service fee
    const onlineBooking = extractPaymentFeeFromRecord({
      amount: 2_537_500,
      baseAmount: 2_500_000,
      feeRateBps: 150,
      feeAmount: 37_500,
      netAmount: 2_500_000,
      midtransOrderId: "BOOK-BK-1-1795",
      method: "MIDTRANS",
      bookingId: "b-1",
    });
    expect(onlineBooking.feeAmount).toBe(37_500);
    expect(onlineBooking.baseAmount).toBe(2_500_000);
    expect(onlineBooking.grossAmount).toBe(2_537_500);
    expect(onlineBooking.kind).toBe("BOOKING_ONLINE");

    // Owner subscription SUB-* must NEVER be assigned a fake 1.5% fee
    const subscription = extractPaymentFeeFromRecord({
      amount: 249_000,
      midtransOrderId: "SUB-owner-pro-1795",
      method: "MIDTRANS",
    });
    expect(subscription.kind).toBe("SUBSCRIPTION");
    expect(subscription.feeAmount).toBe(0);
    expect(subscription.platformRevenueAmount).toBe(249_000);

    // Manual/bank-transfer invoice without Midtrans must have 0 service fee
    const manualInv = extractPaymentFeeFromRecord({
      amount: 1_950_000,
      method: "BANK_TRANSFER",
      invoiceId: "inv-1",
    });
    expect(manualInv.kind).toBe("INVOICE_MANUAL");
    expect(manualInv.feeAmount).toBe(0);
    expect(manualInv.platformRevenueAmount).toBe(0);
  });

  it("verifies Midtrans gross amount including 1.5% service fee and excludes service fee from owner escrow", () => {
    const check = resolveExpectedOnlineCheckout(2_500_000, "BOOKING_ONLINE");
    expect(check.expectedGrossAmount).toBe(2_537_500);
    expect(check.breakdown.feeAmount).toBe(37_500);
    expect(check.breakdown.ownerNetAmount).toBe(2_500_000);

    // If a Payment row was stored earlier via charge with exact amounts, respect it
    const withStored = resolveExpectedOnlineCheckout(850_000, "BOOKING_ONLINE", {
      amount: 862_750,
      baseAmount: 850_000,
      feeAmount: 12_750,
      feeRateBps: 150,
      netAmount: 850_000,
    });
    expect(withStored.expectedGrossAmount).toBe(862_750);
    expect(withStored.breakdown.ownerNetAmount).toBe(850_000);
    expect(withStored.breakdown.feeAmount).toBe(12_750);
  });

  it("builds and parses BOOK-*, INV-*, and SUB-* Midtrans order IDs losslessly even with UUID or hyphenated codes", () => {
    const bookOrder = buildMidtransOrderId("BOOKING", "BK-261126-3F94FF", 1795670457943);
    expect(bookOrder).toBe("BOOK-BK-261126-3F94FF-1795670457943");
    expect(parseMidtransOrderId(bookOrder)).toEqual({
      kind: "BOOKING",
      identifier: "BK-261126-3F94FF",
    });

    const invUuid = "c8efe8fd-23b5-4ada-93a2-c8c3666fe91d";
    const invOrder = buildMidtransOrderId("INVOICE", invUuid, 1795670457943);
    expect(invOrder).toBe(`INV-${invUuid}-1795670457943`);
    expect(parseMidtransOrderId(invOrder)).toEqual({
      kind: "INVOICE",
      identifier: invUuid,
    });

    const invCodeOrder = buildMidtransOrderId("INVOICE", "INV-2611-A1B2C3", 1795670457943);
    expect(parseMidtransOrderId(invCodeOrder)).toEqual({
      kind: "INVOICE",
      identifier: "INV-2611-A1B2C3",
    });

    const subOrder = buildMidtransOrderId("SUBSCRIPTION", "58983471-professional", 1795670457943);
    expect(parseMidtransOrderId(subOrder)).toEqual({
      kind: "SUBSCRIPTION",
      identifier: "58983471-professional",
    });

    expect(parseMidtransOrderId("UNKNOWN-123")).toBeNull();
  });
});
