import "server-only";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DB_TX_OPTIONS } from "@/server/db-tx";
import { ApiError } from "@/server/http";
import { recordAuditLog } from "@/server/audit-service";
import { isTelegramConfigured, sendTelegramMessage } from "@/server/telegram-service";
import {
  PLATFORM_SERVICE_FEE_BPS,
  extractPaymentFeeFromRecord,
  type OnlineRentalKind,
  type ServiceFeeBreakdown,
  type StoredPaymentFeeLike,
} from "@/lib/platform-fee";

export interface SettleBookingPaymentInput {
  bookingId: string;
  amount: number;
  baseAmount?: number;
  feeAmount?: number;
  feeRateBps?: number;
  midtransOrderId: string;
  snapToken?: string | null;
  paymentType?: string | null;
  statusNote: string;
  historyNote: string;
}

export interface SettleBookingPaymentResult {
  settled: true;
  alreadySettled: boolean;
  bookingId: string;
}

export interface SettleInvoicePaymentInput {
  invoiceId: string;
  amount: number;
  baseAmount?: number;
  feeAmount?: number;
  feeRateBps?: number;
  midtransOrderId: string;
  snapToken?: string | null;
  paymentType?: string | null;
  statusNote?: string;
}

export interface SettleInvoicePaymentResult {
  settled: true;
  alreadySettled: boolean;
  invoiceId: string;
}

function resolveSettledRentalSplit(params: {
  kind: OnlineRentalKind;
  paidAmount: number;
  authoritativeBase?: number | null;
  storedPayment?: Partial<StoredPaymentFeeLike> | null;
  explicitBaseAmount?: number;
  explicitFeeAmount?: number;
  explicitFeeRateBps?: number;
}): ServiceFeeBreakdown {
  const paidGross = Math.max(0, Math.round(Number(params.paidAmount || 0)));

  if (params.explicitBaseAmount !== undefined) {
    const baseAmount = Math.max(0, Math.round(Number(params.explicitBaseAmount)));
    const feeAmount =
      params.explicitFeeAmount !== undefined
        ? Math.max(0, Math.round(Number(params.explicitFeeAmount)))
        : Math.max(0, paidGross - baseAmount);
    const feeRateBps =
      params.explicitFeeRateBps ?? (feeAmount > 0 ? PLATFORM_SERVICE_FEE_BPS : 0);
    return {
      kind: params.kind,
      baseAmount,
      feeRateBps,
      feeAmount,
      grossAmount: paidGross > 0 ? paidGross : baseAmount + feeAmount,
      ownerNetAmount: baseAmount,
      platformRevenueAmount: feeAmount,
    };
  }

  if (
    params.storedPayment &&
    params.storedPayment.baseAmount !== null &&
    params.storedPayment.baseAmount !== undefined
  ) {
    return extractPaymentFeeFromRecord({
      amount: params.storedPayment.amount ?? paidGross,
      baseAmount: params.storedPayment.baseAmount,
      feeRateBps: params.storedPayment.feeRateBps,
      feeAmount: params.storedPayment.feeAmount,
      netAmount: params.storedPayment.netAmount,
      method: "MIDTRANS",
      midtransOrderId: params.storedPayment.midtransOrderId,
      bookingId: params.storedPayment.bookingId,
      invoiceId: params.storedPayment.invoiceId,
    });
  }

  if (
    params.authoritativeBase !== null &&
    params.authoritativeBase !== undefined &&
    Number.isFinite(Number(params.authoritativeBase))
  ) {
    const baseAmount = Math.max(0, Math.round(Number(params.authoritativeBase)));
    const feeAmount = Math.max(0, paidGross - baseAmount);
    return {
      kind: params.kind,
      baseAmount,
      feeRateBps: feeAmount > 0 ? PLATFORM_SERVICE_FEE_BPS : 0,
      feeAmount,
      grossAmount: paidGross > 0 ? paidGross : baseAmount,
      ownerNetAmount: Math.min(baseAmount, paidGross > 0 ? paidGross : baseAmount),
      platformRevenueAmount: feeAmount,
    };
  }

  return {
    kind: params.kind,
    baseAmount: paidGross,
    feeRateBps: 0,
    feeAmount: 0,
    grossAmount: paidGross,
    ownerNetAmount: paidGross,
    platformRevenueAmount: 0,
  };
}

async function recordIdempotentEscrowHoldInTx(
  tx: Prisma.TransactionClient,
  params: {
    ownerId?: string | null;
    amount: number;
    referenceId: string;
    description: string;
    payoutEligibleAt: Date | null;
  }
) {
  const escrowAmount = Math.max(0, Math.round(Number(params.amount || 0)));
  if (
    escrowAmount <= 0 ||
    !params.ownerId ||
    !tx.wallet ||
    !tx.walletTransaction
  ) {
    return;
  }

  const ownerId = params.ownerId;
  let ownerWallet = await tx.wallet.findUnique({ where: { profileId: ownerId } });
  if (!ownerWallet) {
    ownerWallet = await tx.wallet.create({
      data: { profileId: ownerId, balance: 0, heldBalance: 0 },
    });
  }

  const existingHold = tx.walletTransaction.findFirst
    ? await tx.walletTransaction.findFirst({
        where: {
          walletId: ownerWallet.id,
          referenceId: params.referenceId,
          type: "EARNING_HOLD",
        },
        select: { id: true },
      })
    : null;

  if (!existingHold) {
    await tx.wallet.update({
      where: { id: ownerWallet.id },
      data: { heldBalance: { increment: escrowAmount } },
    });

    await tx.walletTransaction.create({
      data: {
        walletId: ownerWallet.id,
        amount: escrowAmount,
        type: "EARNING_HOLD",
        status: "PENDING",
        referenceId: params.referenceId,
        description: params.description,
        payoutEligibleAt: params.payoutEligibleAt,
      },
    });
  }
}

/**
 * Menandai booking sebagai lunas: booking menjadi ACTIVE, unit kamar menjadi
 * OCCUPIED, dan mencatat baris Payment berstatus VERIFIED beserta rincian service fee.
 *
 * Idempoten — pemanggilan ulang untuk booking yang sudah ACTIVE
 * tidak mengubah apa pun dan tidak menduplikasi baris Payment.
 * Mencatat audit log secara atomik.
 */
export async function settleBookingPayment(
  input: SettleBookingPaymentInput,
): Promise<SettleBookingPaymentResult> {
  const txResult = await prisma.$transaction(async (tx) => {
    const booking = await tx.booking.findUnique({
      where: { id: input.bookingId },
      select: {
        id: true,
        code: true,
        status: true,
        roomUnitId: true,
        propertyId: true,
        roomTypeId: true,
        applicantId: true,
        monthlyPriceSnapshot: true,
        depositSnapshot: true,
        checkedInAt: true,
        applicant: { select: { fullName: true } },
        property: { select: { ownerId: true, name: true } },
      },
    });
    if (!booking) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking not found");

    if (booking.status === "ACTIVE") {
      return { alreadySettled: true, bookingId: booking.id, telegramInfo: null };
    }

    let roomUnitId = booking.roomUnitId;
    if (roomUnitId) {
      await tx.roomUnit.update({
        where: { id: roomUnitId },
        data: { status: "OCCUPIED" },
      });
    } else {
      const availableUnit = await tx.roomUnit.findFirst({
        where: {
          propertyId: booking.propertyId,
          roomTypeId: booking.roomTypeId,
          status: "AVAILABLE",
          deletedAt: null,
          agreements: { none: { status: "ACTIVE" } },
        },
        orderBy: { number: "asc" },
      });
      if (availableUnit) {
        const claimedFallback = await tx.roomUnit.updateMany({
          where: {
            id: availableUnit.id,
            status: "AVAILABLE",
            deletedAt: null,
            agreements: { none: { status: "ACTIVE" } },
          },
          data: { status: "OCCUPIED" },
        });
        if (claimedFallback.count !== 1) {
          throw new ApiError(409, "ROOM_UNAVAILABLE", "The room is no longer available");
        }
        roomUnitId = availableUnit.id;
      }
    }

    const settledAt = new Date();
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "ACTIVE",
        roomUnitId,
        statusNote: input.statusNote,
        history: {
          create: {
            status: "ACTIVE",
            note: input.historyNote,
          },
        },
      },
    });

    let paymentId = "unknown";
    const existingPayment = await tx.payment.findUnique({
      where: { midtransOrderId: input.midtransOrderId },
      select: {
        id: true,
        status: true,
        amount: true,
        baseAmount: true,
        feeRateBps: true,
        feeAmount: true,
        netAmount: true,
      },
    });

    const rawSnapshot =
      booking.depositSnapshot !== null && booking.depositSnapshot !== undefined
        ? Number(booking.depositSnapshot)
        : booking.monthlyPriceSnapshot !== null && booking.monthlyPriceSnapshot !== undefined
          ? Number(booking.monthlyPriceSnapshot)
          : null;

    const breakdown = resolveSettledRentalSplit({
      kind: "BOOKING_ONLINE",
      paidAmount: input.amount,
      authoritativeBase: rawSnapshot,
      storedPayment: existingPayment
        ? { ...existingPayment, midtransOrderId: input.midtransOrderId, bookingId: booking.id }
        : null,
      explicitBaseAmount: input.baseAmount,
      explicitFeeAmount: input.feeAmount,
      explicitFeeRateBps: input.feeRateBps,
    });

    if (!existingPayment) {
      const createdPayment = await tx.payment.create({
        data: {
          bookingId: booking.id,
          method: "MIDTRANS",
          status: "VERIFIED",
          amount: new Prisma.Decimal(breakdown.grossAmount),
          baseAmount: new Prisma.Decimal(breakdown.baseAmount),
          feeRateBps: breakdown.feeRateBps,
          feeAmount: new Prisma.Decimal(breakdown.feeAmount),
          netAmount: new Prisma.Decimal(breakdown.ownerNetAmount),
          reference: input.midtransOrderId,
          midtransOrderId: input.midtransOrderId,
          snapToken: input.snapToken ?? null,
          paymentType: input.paymentType ?? null,
          paidAt: settledAt,
          settlementAt: settledAt,
          verifiedAt: settledAt,
        },
      });
      paymentId = createdPayment.id;
    } else {
      await tx.payment.update({
        where: { midtransOrderId: input.midtransOrderId },
        data: {
          status: "VERIFIED",
          amount: new Prisma.Decimal(breakdown.grossAmount),
          baseAmount: new Prisma.Decimal(breakdown.baseAmount),
          feeRateBps: breakdown.feeRateBps,
          feeAmount: new Prisma.Decimal(breakdown.feeAmount),
          netAmount: new Prisma.Decimal(breakdown.ownerNetAmount),
          paymentType: input.paymentType ?? undefined,
          paidAt: settledAt,
          settlementAt: settledAt,
          verifiedAt: settledAt,
        },
      });
      paymentId = existingPayment.id;
    }

    // Escrow: Record owner's rental share (excluding platform service fee) in owner's wallet as heldBalance (idempotent per booking)
    const escrowAmount = Math.max(0, Math.round(breakdown.ownerNetAmount));
    const payoutEligibleAt = booking.checkedInAt
      ? new Date(new Date(booking.checkedInAt).getTime() + 24 * 60 * 60 * 1000)
      : null;

    const isDpPayment =
      booking.depositSnapshot !== null &&
      booking.depositSnapshot !== undefined &&
      Number(booking.depositSnapshot) > 0 &&
      Math.round(Number(booking.depositSnapshot)) === escrowAmount;

    await recordIdempotentEscrowHoldInTx(tx, {
      ownerId: booking.property?.ownerId,
      amount: escrowAmount,
      referenceId: booking.id,
      description: isDpPayment
        ? `Pembayaran DP / Booking (${booking.property?.name || "Properti"}${booking.code ? ` #${booking.code}` : ""}) - Menunggu Check-in`
        : `Uang sewa (${booking.property?.name || "Properti"}${booking.code ? ` #${booking.code}` : ""}) - Menunggu Check-in`,
      payoutEligibleAt,
    });

    const formattedOwnerAmount = `Rp ${breakdown.ownerNetAmount.toLocaleString("id-ID")}`;
    const formattedPaidAmount = `Rp ${breakdown.grossAmount.toLocaleString("id-ID")}`;
    const bookingLabel = booking.code ? `#${booking.code} ` : "";
    const propertyName = booking.property?.name || "Properti";
    const tenantName = booking.applicant?.fullName || "Penyewa";

    if (tx.notification?.create) {
      if (booking.property?.ownerId) {
        await tx.notification.create({
          data: {
            profileId: booking.property.ownerId,
            type: "PAYMENT",
            title: "Pembayaran Booking Diterima",
            body: `${tenantName} telah melunasi pembayaran ${bookingLabel}(${propertyName}) sebesar ${formattedOwnerAmount}. Dana masuk ke Saldo Tertahan (Escrow).`,
            linkUrl: "/owner/wallet",
          },
        });
      }

      if (booking.applicantId) {
        await tx.notification.create({
          data: {
            profileId: booking.applicantId,
            type: "PAYMENT",
            title: "Pembayaran Berhasil Dikonfirmasi",
            body: `Pembayaran Anda untuk booking ${bookingLabel}(${propertyName}) sebesar ${formattedPaidAmount} telah terverifikasi.`,
            linkUrl: `/dashboard/bookings/${booking.id}`,
          },
        });
      }
    }

    const telegramInfo = booking.property?.ownerId
      ? {
          ownerId: booking.property.ownerId,
          bookingCode: booking.code || booking.id.slice(0, 8),
          propertyName,
          tenantName,
          ownerNetAmount: breakdown.ownerNetAmount,
        }
      : null;

    // Catat audit log atomik
    await recordAuditLog({
      tx,
      action: "payment.settle",
      entityType: "payment",
      entityId: paymentId,
      description: `Midtrans payment settled for booking ${booking.id} (${input.midtransOrderId})`,
      metadata: {
        bookingId: booking.id,
        midtransOrderId: input.midtransOrderId,
        amount: breakdown.grossAmount,
        baseAmount: breakdown.baseAmount,
        feeAmount: breakdown.feeAmount,
        ownerNetAmount: breakdown.ownerNetAmount,
        paymentType: input.paymentType,
      },
    });

    return { alreadySettled: false, bookingId: booking.id, telegramInfo };
  }, DB_TX_OPTIONS);

  if (!txResult.alreadySettled && txResult.telegramInfo && isTelegramConfigured()) {
    try {
      const ownerProfile = await prisma.profile.findUnique({
        where: { id: txResult.telegramInfo.ownerId },
        select: { telegramChatId: true },
      });
      if (ownerProfile?.telegramChatId) {
        const formattedAmount = `Rp ${txResult.telegramInfo.ownerNetAmount.toLocaleString("id-ID")}`;
        await sendTelegramMessage(
          ownerProfile.telegramChatId,
          `💰 <b>Pembayaran Booking Diterima!</b>\n\n` +
            `Kode: <b>#${txResult.telegramInfo.bookingCode}</b>\n` +
            `Properti: <b>${txResult.telegramInfo.propertyName}</b>\n` +
            `Penyewa: <b>${txResult.telegramInfo.tenantName}</b>\n` +
            `Nominal: <b>${formattedAmount}</b>\n\n` +
            `Dana telah masuk ke <b>Saldo Tertahan (Escrow)</b> dan siap dicairkan H+1 setelah penyewa check-in.`
        );
      }
    } catch (tgErr) {
      console.warn("[settleBookingPayment] Telegram notification failed:", tgErr);
    }
  }

  return {
    settled: true,
    alreadySettled: txResult.alreadySettled,
    bookingId: txResult.bookingId,
  };
}

export interface SettleSubscriptionPaymentInput {
  orderId: string;
  amount: number;
  paymentType?: string | null;
  statusNote?: string;
  historyNote?: string;
}

export interface SettleSubscriptionPaymentResult {
  settled: true;
  alreadySettled: boolean;
  subscriptionId: string;
}

/**
 * Menandai pembayaran paket langganan owner sebagai lunas:
 * Subscription menjadi ACTIVE dengan masa aktif 30 hari ke depan,
 * Payment menjadi VERIFIED (0% komisi service fee), dan dicatat audit log.
 * Idempoten bila dipanggil berulang.
 */
export async function settleSubscriptionPayment(
  input: SettleSubscriptionPaymentInput,
): Promise<SettleSubscriptionPaymentResult> {
  return prisma.$transaction(async (tx) => {
    // 1. Cari baris Payment berdasarkan midtransOrderId
    const payment = await tx.payment.findUnique({
      where: { midtransOrderId: input.orderId },
      include: {
        recordedBy: true,
      },
    });

    if (!payment) {
      throw new ApiError(404, "PAYMENT_NOT_FOUND", `Payment with order ID ${input.orderId} not found.`);
    }

    const ownerId = payment.recordedById;
    if (!ownerId) {
      throw new ApiError(400, "INVALID_PAYMENT", "Payment is not associated with an owner.");
    }

    // Idempotency: Jika payment sudah VERIFIED, tidak ada operasi berulang
    if (payment.status === "VERIFIED") {
      const existingSub = await tx.subscription.findFirst({
        where: { ownerId },
        orderBy: { createdAt: "desc" },
      });
      return {
        settled: true,
        alreadySettled: true,
        subscriptionId: existingSub?.id || "",
      };
    }

    // 2. Ekstrak kode plan dari order ID (Format: SUB-{ownerPrefix}-{planCode}-{timestamp})
    const parts = input.orderId.split("-");
    let planCode = "";
    if (parts.length >= 4) {
      planCode = parts.slice(2, -1).join("-");
    }

    const plan = planCode
      ? await tx.subscriptionPlan.findUnique({ where: { code: planCode } })
      : await tx.subscriptionPlan.findFirst({
          where: { active: true },
          orderBy: { priceMonthly: "asc" },
        });

    if (!plan) {
      throw new ApiError(404, "PLAN_NOT_FOUND", `Subscription plan '${planCode}' not found.`);
    }

    const settledAt = new Date();
    const periodStart = new Date();
    const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    // 3. Update atau buat subscription owner
    const existingSub = await tx.subscription.findFirst({
      where: { ownerId },
      orderBy: { createdAt: "desc" },
    });

    let subscriptionId: string;
    if (existingSub) {
      const updatedSub = await tx.subscription.update({
        where: { id: existingSub.id },
        data: {
          planId: plan.id,
          status: "ACTIVE",
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
          cancelledAt: null,
        },
      });
      subscriptionId = updatedSub.id;
    } else {
      const createdSub = await tx.subscription.create({
        data: {
          ownerId,
          planId: plan.id,
          status: "ACTIVE",
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
        },
      });
      subscriptionId = createdSub.id;
    }

    const planAmount = Math.max(0, Math.round(Number(plan.priceMonthly || input.amount || 0)));

    // 4. Update Payment menjadi VERIFIED (0% service fee commission, 100% platform SaaS revenue)
    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "VERIFIED",
        amount: new Prisma.Decimal(planAmount),
        baseAmount: new Prisma.Decimal(planAmount),
        feeRateBps: 0,
        feeAmount: new Prisma.Decimal(0),
        netAmount: new Prisma.Decimal(0),
        paymentType: input.paymentType ?? payment.paymentType,
        paidAt: settledAt,
        settlementAt: settledAt,
        verifiedAt: settledAt,
        note: `Subscription activated: ${plan.name} (${plan.code})`,
      },
    });

    if (tx.notification?.create) {
      await tx.notification.create({
        data: {
          profileId: ownerId,
          type: "SUBSCRIPTION",
          title: "Paket Langganan Aktif",
          body: `Pembayaran paket ${plan.name} sebesar Rp ${Math.round(planAmount).toLocaleString("id-ID")} telah berhasil dikonfirmasi.`,
          linkUrl: "/owner/subscription",
        },
      });
    }

    // 5. Catat audit log atomik
    await recordAuditLog({
      tx,
      action: "subscription.paid",
      entityType: "subscription",
      entityId: subscriptionId,
      description: `Midtrans payment settled for subscription ${subscriptionId} (Plan: ${plan.name}, Order: ${input.orderId})`,
      metadata: {
        ownerId,
        planCode: plan.code,
        midtransOrderId: input.orderId,
        amount: planAmount,
        feeAmount: 0,
        paymentType: input.paymentType,
      },
    });

    return { settled: true, alreadySettled: false, subscriptionId };
  }, DB_TX_OPTIONS);
}

/**
 * Menandai tagihan sewa bulanan (Invoice) lunas via Midtrans:
 * Invoice menjadi PAID, Payment menjadi VERIFIED beserta rincian service fee,
 * dan 100% nominal tagihan masuk Escrow Owner dengan jadwal rilis H+1.
 */
export async function settleInvoicePayment(
  input: SettleInvoicePaymentInput
): Promise<SettleInvoicePaymentResult> {
  const txResult = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: input.invoiceId },
      select: {
        id: true,
        code: true,
        status: true,
        amount: true,
        tenantId: true,
        propertyId: true,
        tenant: { select: { fullName: true } },
        property: { select: { ownerId: true, name: true } },
      },
    });
    if (!invoice) throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found");

    const existingPayment = await tx.payment.findUnique({
      where: { midtransOrderId: input.midtransOrderId },
      select: {
        id: true,
        status: true,
        amount: true,
        baseAmount: true,
        feeRateBps: true,
        feeAmount: true,
        netAmount: true,
      },
    });

    if (invoice.status === "PAID" && existingPayment?.status === "VERIFIED") {
      return { alreadySettled: true, invoiceId: invoice.id, telegramInfo: null };
    }

    const settledAt = new Date();
    const breakdown = resolveSettledRentalSplit({
      kind: "INVOICE_ONLINE",
      paidAmount: input.amount,
      authoritativeBase: Number(invoice.amount),
      storedPayment: existingPayment
        ? { ...existingPayment, midtransOrderId: input.midtransOrderId, invoiceId: invoice.id }
        : null,
      explicitBaseAmount: input.baseAmount,
      explicitFeeAmount: input.feeAmount,
      explicitFeeRateBps: input.feeRateBps,
    });

    if (invoice.status !== "PAID") {
      await tx.invoice.update({
        where: { id: invoice.id },
        data: { status: "PAID", paidAt: settledAt },
      });
    }

    let paymentId = "unknown";
    if (!existingPayment) {
      const createdPayment = await tx.payment.create({
        data: {
          invoiceId: invoice.id,
          method: "MIDTRANS",
          status: "VERIFIED",
          amount: new Prisma.Decimal(breakdown.grossAmount),
          baseAmount: new Prisma.Decimal(breakdown.baseAmount),
          feeRateBps: breakdown.feeRateBps,
          feeAmount: new Prisma.Decimal(breakdown.feeAmount),
          netAmount: new Prisma.Decimal(breakdown.ownerNetAmount),
          reference: input.midtransOrderId,
          midtransOrderId: input.midtransOrderId,
          snapToken: input.snapToken ?? null,
          paymentType: input.paymentType ?? null,
          note: input.statusNote ?? `Pembayaran tagihan ${invoice.code || invoice.id} via Midtrans`,
          paidAt: settledAt,
          settlementAt: settledAt,
          verifiedAt: settledAt,
        },
      });
      paymentId = createdPayment.id;
    } else {
      await tx.payment.update({
        where: { midtransOrderId: input.midtransOrderId },
        data: {
          status: "VERIFIED",
          amount: new Prisma.Decimal(breakdown.grossAmount),
          baseAmount: new Prisma.Decimal(breakdown.baseAmount),
          feeRateBps: breakdown.feeRateBps,
          feeAmount: new Prisma.Decimal(breakdown.feeAmount),
          netAmount: new Prisma.Decimal(breakdown.ownerNetAmount),
          paymentType: input.paymentType ?? undefined,
          paidAt: settledAt,
          settlementAt: settledAt,
          verifiedAt: settledAt,
        },
      });
      paymentId = existingPayment.id;
    }

    // Escrow H+1 (24 jam setelah pembayaran tagihan terkonfirmasi)
    const payoutEligibleAt = new Date(settledAt.getTime() + 24 * 60 * 60 * 1000);
    await recordIdempotentEscrowHoldInTx(tx, {
      ownerId: invoice.property?.ownerId,
      amount: breakdown.ownerNetAmount,
      referenceId: invoice.id,
      description: `Pembayaran tagihan sewa (${invoice.code || invoice.id.slice(0, 8)} · ${invoice.property?.name || "Properti"})`,
      payoutEligibleAt,
    });

    const formattedOwnerAmount = `Rp ${breakdown.ownerNetAmount.toLocaleString("id-ID")}`;
    const formattedPaidAmount = `Rp ${breakdown.grossAmount.toLocaleString("id-ID")}`;
    const propertyName = invoice.property?.name || "Properti";
    const tenantName = invoice.tenant?.fullName || "Penyewa";

    if (tx.notification?.create) {
      if (invoice.property?.ownerId) {
        await tx.notification.create({
          data: {
            profileId: invoice.property.ownerId,
            type: "PAYMENT",
            title: "Tagihan Sewa Dibayar Online",
            body: `${tenantName} melunasi tagihan ${invoice.code || ""} (${propertyName}) sebesar ${formattedOwnerAmount}. Dana masuk escrow H+1.`,
            linkUrl: "/owner/wallet",
          },
        });
      }
      if (invoice.tenantId) {
        await tx.notification.create({
          data: {
            profileId: invoice.tenantId,
            type: "PAYMENT",
            title: "Pembayaran Tagihan Berhasil",
            body: `Tagihan ${invoice.code || ""} (${propertyName}) sebesar ${formattedPaidAmount} telah terverifikasi lunas.`,
            linkUrl: "/tenant/bills",
          },
        });
      }
    }

    await recordAuditLog({
      tx,
      action: "invoice.payment.settle",
      entityType: "payment",
      entityId: paymentId,
      description: `Midtrans invoice payment settled for ${invoice.id} (${input.midtransOrderId})`,
      metadata: {
        invoiceId: invoice.id,
        midtransOrderId: input.midtransOrderId,
        amount: breakdown.grossAmount,
        baseAmount: breakdown.baseAmount,
        feeAmount: breakdown.feeAmount,
        ownerNetAmount: breakdown.ownerNetAmount,
        paymentType: input.paymentType,
      },
    });

    const telegramInfo = invoice.property?.ownerId
      ? {
          ownerId: invoice.property.ownerId,
          invoiceCode: invoice.code || invoice.id.slice(0, 8),
          propertyName,
          tenantName,
          ownerNetAmount: breakdown.ownerNetAmount,
        }
      : null;

    return { alreadySettled: false, invoiceId: invoice.id, telegramInfo };
  }, DB_TX_OPTIONS);

  if (!txResult.alreadySettled && txResult.telegramInfo && isTelegramConfigured()) {
    try {
      const ownerProfile = await prisma.profile.findUnique({
        where: { id: txResult.telegramInfo.ownerId },
        select: { telegramChatId: true },
      });
      if (ownerProfile?.telegramChatId) {
        const formattedAmount = `Rp ${txResult.telegramInfo.ownerNetAmount.toLocaleString("id-ID")}`;
        await sendTelegramMessage(
          ownerProfile.telegramChatId,
          `💰 <b>Tagihan Sewa Dibayar Online!</b>\n\n` +
            `Invoice: <b>${txResult.telegramInfo.invoiceCode}</b>\n` +
            `Properti: <b>${txResult.telegramInfo.propertyName}</b>\n` +
            `Penyewa: <b>${txResult.telegramInfo.tenantName}</b>\n` +
            `Nominal: <b>${formattedAmount}</b>\n\n` +
            `Dana masuk ke <b>Saldo Tertahan (Escrow)</b> dan otomatis cair H+1.`
        );
      }
    } catch (tgErr) {
      console.warn("[settleInvoicePayment] Telegram notification failed:", tgErr);
    }
  }

  return {
    settled: true,
    alreadySettled: txResult.alreadySettled,
    invoiceId: txResult.invoiceId,
  };
}

export async function failInvoicePayment(
  invoiceId: string,
  orderId: string,
  status: string
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { midtransOrderId: orderId },
      select: { id: true, status: true },
    });
    if (payment && payment.status === "PENDING") {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED", note: `Midtrans invoice transaction ${status}` },
      });
    }

    await recordAuditLog({
      tx,
      action: "invoice.payment_failed",
      entityType: "invoice",
      entityId: invoiceId,
      description: `Invoice payment failed for ${invoiceId} (${status})`,
      metadata: { invoiceId, orderId, status },
    });
  }, DB_TX_OPTIONS);
}

/**
 * Menandai booking gagal atau dibatalkan saat webhook menerima cancel/deny/expire.
 */
export async function failBookingPayment(
  bookingId: string,
  orderId: string,
  status: string
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const nextStatus = status === "expire" ? "EXPIRED" : "CANCELLED";
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: nextStatus,
        statusNote: `Status pembayaran Midtrans: ${status}`,
        history: {
          create: {
            status: nextStatus,
            note: `Pembayaran tidak selesai (${status})`,
          },
        },
      },
    });

    const payment = await tx.payment.findUnique({
      where: { midtransOrderId: orderId },
      select: { id: true, status: true },
    });
    if (payment && payment.status === "PENDING") {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED", note: `Midtrans payment status: ${status}` },
      });
    }

    await recordAuditLog({
      tx,
      action: "payment.failed",
      entityType: "booking",
      entityId: bookingId,
      description: `Payment failed for booking ${bookingId} (${status})`,
      metadata: { bookingId, orderId, status },
    });
  }, DB_TX_OPTIONS);
}

/**
 * Menandai pembayaran langganan owner gagal saat webhook menerima cancel/deny/expire.
 */
export async function failSubscriptionPayment(
  orderId: string,
  status: string
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { midtransOrderId: orderId },
      select: { id: true, status: true, recordedById: true },
    });
    if (payment && payment.status === "PENDING") {
      await tx.payment.update({
        where: { id: payment.id },
        data: { status: "FAILED", note: `Midtrans subscription payment status: ${status}` },
      });

      await recordAuditLog({
        tx,
        action: "subscription.payment_failed",
        entityType: "payment",
        entityId: payment.id,
        description: `Subscription payment failed (${status}) for order ${orderId}`,
        metadata: { orderId, status, ownerId: payment.recordedById },
      });
    }
  }, DB_TX_OPTIONS);
}
