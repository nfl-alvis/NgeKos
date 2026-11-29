import { z } from "zod";
import { Prisma } from "@prisma/client";
import { requireUser } from "@/server/auth";
import { parseJson, successResponse, withApi, ApiError } from "@/server/http";
import { prisma } from "@/lib/prisma";
import { bookingIdentifierWhere } from "@/server/booking-identifier";
import { createSnapTransaction, getMidtransConfig } from "@/server/midtrans";
import {
  buildMidtransOrderId,
  calculateServiceFeeBreakdown,
  type OnlineRentalKind,
} from "@/lib/platform-fee";

const chargeSchema = z
  .object({
    bookingId: z.string().trim().min(1).optional(),
    invoiceId: z.string().trim().min(1).optional(),
    returnUrl: z.string().optional(),
  })
  .refine((data) => Boolean(data.bookingId || data.invoiceId), {
    message: "Booking ID atau Invoice ID wajib diisi.",
  });

type CheckoutTarget = {
  kind: OnlineRentalKind;
  targetId: string;
  orderId: string;
  baseAmount: number;
  itemId: string;
  itemLabel: string;
  customer: {
    first_name: string;
    email: string;
    phone?: string;
  };
  bookingId?: string;
  invoiceId?: string;
};

export const POST = withApi(async (request: Request) => {
  const { profile } = await requireUser();
  const input = await parseJson(request, chargeSchema);

  let target: CheckoutTarget;

  if (input.invoiceId) {
    const invoice = await prisma.invoice.findFirst({
      where: {
        OR: [{ id: input.invoiceId }, { code: input.invoiceId }],
      },
      include: {
        tenant: { select: { id: true, fullName: true, email: true, phone: true } },
        property: { select: { name: true, ownerId: true } },
      },
    });

    if (!invoice) {
      throw new ApiError(404, "INVOICE_NOT_FOUND", "Tagihan sewa tidak ditemukan.");
    }

    if (profile.role !== "ADMIN" && invoice.tenantId !== profile.id) {
      throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses untuk membayar tagihan ini.");
    }

    if (invoice.status === "PAID") {
      throw new ApiError(400, "ALREADY_PAID", "Tagihan ini sudah berstatus lunas.");
    }
    if (invoice.status === "CANCELLED") {
      throw new ApiError(400, "INVALID_INVOICE_STATUS", "Tagihan yang sudah dibatalkan tidak dapat dibayar.");
    }

    target = {
      kind: "INVOICE_ONLINE",
      targetId: invoice.id,
      orderId: buildMidtransOrderId("INVOICE", invoice.id),
      baseAmount: Math.max(0, Math.round(Number(invoice.amount || 0))),
      itemId: invoice.id,
      itemLabel: `Tagihan ${invoice.property?.name || "Kost"}`,
      customer: {
        first_name: invoice.tenant?.fullName || profile.fullName || "Penyewa",
        email: invoice.tenant?.email || profile.email || "customer@ngekost.id",
        phone: invoice.tenant?.phone || profile.phone || undefined,
      },
      invoiceId: invoice.id,
    };
  } else {
    const bookingIdOrCode = input.bookingId!;
    const booking = await prisma.booking.findFirst({
      where: bookingIdentifierWhere(bookingIdOrCode),
      include: {
        applicant: { select: { id: true, fullName: true, email: true, phone: true } },
        property: { select: { name: true, ownerId: true } },
      },
    });

    if (!booking) {
      throw new ApiError(404, "BOOKING_NOT_FOUND", "Data pengajuan sewa tidak ditemukan.");
    }

    if (
      profile.role !== "ADMIN" &&
      booking.applicantId !== profile.id &&
      booking.property?.ownerId !== profile.id
    ) {
      throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke booking ini.");
    }

    if (profile.role !== "ADMIN" && booking.applicantId !== profile.id) {
      throw new ApiError(403, "FORBIDDEN", "Hanya penyewa pengaju yang dapat melakukan pembayaran booking ini.");
    }

    if (booking.status !== "APPROVED_AWAITING_PAYMENT") {
      if (booking.status === "PENDING") {
        throw new ApiError(
          400,
          "PENDING_APPROVAL",
          "Pengajuan booking ini masih menunggu persetujuan dari pemilik kos. Pembayaran baru dapat diproses setelah disetujui."
        );
      }
      if (booking.status === "ACTIVE") {
        throw new ApiError(400, "ALREADY_PAID", "Booking ini sudah berstatus aktif / lunas.");
      }
      throw new ApiError(
        400,
        "INVALID_BOOKING_STATUS",
        `Booking dengan status ${booking.status} tidak dapat diproses pembayarannya.`
      );
    }

    const baseAmount =
      booking.depositSnapshot !== null && booking.depositSnapshot !== undefined
        ? Number(booking.depositSnapshot)
        : Number(booking.monthlyPriceSnapshot);

    target = {
      kind: "BOOKING_ONLINE",
      targetId: booking.id,
      orderId: buildMidtransOrderId("BOOKING", booking.code || booking.id.slice(0, 8)),
      baseAmount: Math.max(0, Math.round(baseAmount)),
      itemId: booking.roomTypeId,
      itemLabel: `Sewa ${booking.property?.name || "Kost"}`,
      customer: {
        first_name: booking.applicant?.fullName || profile.fullName || "Penyewa",
        email: booking.applicant?.email || profile.email || "customer@ngekost.id",
        phone: booking.applicant?.phone || profile.phone || undefined,
      },
      bookingId: booking.id,
    };
  }

  const breakdown = calculateServiceFeeBreakdown(target.baseAmount, target.kind);
  const config = getMidtransConfig();

  if (!config.isConfigured) {
    return successResponse({
      isConfigured: false,
      message:
        "MIDTRANS_SERVER_KEY is not set in the environment variables (.env.local). Add the key from the Midtrans Sandbox/Production dashboard.",
      ...(target.bookingId ? { bookingId: target.bookingId } : { invoiceId: target.invoiceId }),
      baseAmount: breakdown.baseAmount,
      feeRateBps: breakdown.feeRateBps,
      feeAmount: breakdown.feeAmount,
      grossAmount: breakdown.grossAmount,
      token: null,
      redirectUrl: null,
      clientKey: config.clientKey || null,
      isProduction: config.isProduction,
    });
  }

  const itemDetails: Array<{ id: string; name: string; price: number; quantity: number }> = [
    {
      id: target.itemId,
      name: target.itemLabel.slice(0, 50),
      price: breakdown.baseAmount,
      quantity: 1,
    },
  ];
  if (breakdown.feeAmount > 0) {
    itemDetails.push({
      id: "platform-service-fee",
      name: "Biaya Layanan Platform (1,5%)",
      price: breakdown.feeAmount,
      quantity: 1,
    });
  }

  let snapResult;
  try {
    snapResult = await createSnapTransaction({
      orderId: target.orderId,
      grossAmount: breakdown.grossAmount,
      customerDetails: target.customer,
      itemDetails,
      callbacks: input.returnUrl ? { finish: input.returnUrl } : undefined,
    });
  } catch (error) {
    if (error instanceof TypeError && error.message === "fetch failed") {
      throw new ApiError(
        503,
        "PAYMENT_GATEWAY_UNAVAILABLE",
        "Tidak dapat terhubung ke Midtrans. Periksa koneksi server, lalu coba lagi."
      );
    }
    throw error;
  }

  await prisma.payment.upsert({
    where: { midtransOrderId: target.orderId },
    update: {
      snapToken: snapResult.token,
      status: "PENDING",
      amount: new Prisma.Decimal(breakdown.grossAmount),
      baseAmount: new Prisma.Decimal(breakdown.baseAmount),
      feeRateBps: breakdown.feeRateBps,
      feeAmount: new Prisma.Decimal(breakdown.feeAmount),
      netAmount: new Prisma.Decimal(breakdown.ownerNetAmount),
    },
    create: {
      ...(target.bookingId ? { bookingId: target.bookingId } : {}),
      ...(target.invoiceId ? { invoiceId: target.invoiceId } : {}),
      method: "MIDTRANS",
      status: "PENDING",
      amount: new Prisma.Decimal(breakdown.grossAmount),
      baseAmount: new Prisma.Decimal(breakdown.baseAmount),
      feeRateBps: breakdown.feeRateBps,
      feeAmount: new Prisma.Decimal(breakdown.feeAmount),
      netAmount: new Prisma.Decimal(breakdown.ownerNetAmount),
      reference: target.orderId,
      midtransOrderId: target.orderId,
      snapToken: snapResult.token,
      recordedById: profile.id,
    },
  });

  return successResponse({
    isConfigured: true,
    ...(target.bookingId ? { bookingId: target.bookingId } : { invoiceId: target.invoiceId }),
    orderId: target.orderId,
    baseAmount: breakdown.baseAmount,
    feeRateBps: breakdown.feeRateBps,
    feeAmount: breakdown.feeAmount,
    grossAmount: breakdown.grossAmount,
    token: snapResult.token,
    redirectUrl: snapResult.redirect_url,
    clientKey: config.clientKey,
    isProduction: config.isProduction,
  });
});
