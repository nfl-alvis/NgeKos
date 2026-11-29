import { z } from "zod";
import { requireUser } from "@/server/auth";
import { parseJson, successResponse, withApi, ApiError } from "@/server/http";
import { prisma } from "@/lib/prisma";
import { bookingIdentifierWhere } from "@/server/booking-identifier";
import { parseMidtransOrderId } from "@/lib/platform-fee";
import {
  getMidtransTransactionStatus,
  type MidtransTransactionStatusResponse,
} from "@/server/midtrans";
import {
  settleBookingPayment,
  settleInvoicePayment,
  settleSubscriptionPayment,
  failBookingPayment,
  failInvoicePayment,
  failSubscriptionPayment,
} from "@/server/payment-service";

const statusSchema = z
  .object({
    orderId: z.string().trim().min(1).optional(),
    bookingId: z.string().trim().min(1).optional(),
    invoiceId: z.string().trim().min(1).optional(),
  })
  .refine((val) => Boolean(val.orderId || val.bookingId || val.invoiceId), {
    message: "Order ID, Booking ID, or Invoice ID is required",
  });

function isMidtransPaidStatus(status: MidtransTransactionStatusResponse): boolean {
  return (
    status.transaction_status === "settlement" ||
    (status.transaction_status === "capture" && status.fraud_status === "accept")
  );
}

function isMidtransFailedStatus(status: MidtransTransactionStatusResponse): boolean {
  return (
    status.transaction_status === "cancel" ||
    status.transaction_status === "deny" ||
    status.transaction_status === "expire"
  );
}

async function applyBookingMidtransStatus(params: {
  bookingId: string;
  orderId: string;
  status: MidtransTransactionStatusResponse;
  snapToken?: string | null;
  allowFail?: boolean;
}) {
  const { bookingId, orderId, status, snapToken, allowFail = true } = params;
  if (isMidtransPaidStatus(status)) {
    const settleRes = await settleBookingPayment({
      bookingId,
      amount: Number(status.gross_amount),
      midtransOrderId: orderId,
      snapToken: snapToken ?? null,
      paymentType: status.payment_type ?? null,
      statusNote: "Payment verified via Midtrans Status API",
      historyNote: `Pembayaran terkonfirmasi via Midtrans Status API (${status.payment_type || "online"})`,
    });

    return {
      settled: true,
      alreadySettled: settleRes.alreadySettled,
      transactionStatus: status.transaction_status,
      bookingId,
      orderId,
    };
  }

  if (allowFail && isMidtransFailedStatus(status)) {
    await failBookingPayment(bookingId, orderId, status.transaction_status);
  }

  return {
    settled: false,
    transactionStatus: status.transaction_status,
    bookingId,
    orderId,
  };
}

async function applyInvoiceMidtransStatus(params: {
  invoiceId: string;
  orderId: string;
  status: MidtransTransactionStatusResponse;
  snapToken?: string | null;
  allowFail?: boolean;
}) {
  const { invoiceId, orderId, status, snapToken, allowFail = true } = params;
  if (isMidtransPaidStatus(status)) {
    const settleRes = await settleInvoicePayment({
      invoiceId,
      amount: Number(status.gross_amount),
      midtransOrderId: orderId,
      snapToken: snapToken ?? null,
      paymentType: status.payment_type ?? null,
      statusNote: "Invoice verified via Midtrans Status API",
    });

    return {
      settled: true,
      alreadySettled: settleRes.alreadySettled,
      transactionStatus: status.transaction_status,
      invoiceId,
      orderId,
    };
  }

  if (allowFail && isMidtransFailedStatus(status)) {
    await failInvoicePayment(invoiceId, orderId, status.transaction_status);
  }

  return {
    settled: false,
    transactionStatus: status.transaction_status,
    invoiceId,
    orderId,
  };
}

export const POST = withApi(async (request: Request) => {
  const { profile } = await requireUser();
  const input = await parseJson(request, statusSchema);

  // 1. Jika orderId diberikan, cek langsung ke Midtrans Core API
  if (input.orderId) {
    let status: MidtransTransactionStatusResponse | null = null;
    try {
      status = await getMidtransTransactionStatus(input.orderId);
    } catch (error) {
      if (error instanceof Error && error.message.includes("404")) {
        if (!input.bookingId && !input.invoiceId) {
          throw new ApiError(404, "TRANSACTION_NOT_FOUND", "Transaksi tidak ditemukan di Midtrans.");
        }
        status = null;
      } else {
        throw error;
      }
    }

    const parsedOrder = parseMidtransOrderId(input.orderId);

    if (status && parsedOrder?.kind === "BOOKING") {
      const booking = await prisma.booking.findFirst({
        where: bookingIdentifierWhere(parsedOrder.identifier),
        include: { property: { select: { ownerId: true } } },
      });

      if (!booking) {
        throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking tidak ditemukan.");
      }

      if (
        profile.role !== "ADMIN" &&
        booking.applicantId !== profile.id &&
        booking.property?.ownerId !== profile.id
      ) {
        throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke booking ini.");
      }

      return successResponse(
        await applyBookingMidtransStatus({
          bookingId: booking.id,
          orderId: input.orderId,
          status,
        })
      );
    }

    if (status && parsedOrder?.kind === "INVOICE") {
      const invoice = await prisma.invoice.findFirst({
        where: { OR: [{ id: parsedOrder.identifier }, { code: parsedOrder.identifier }] },
        include: { property: { select: { ownerId: true } } },
      });

      if (!invoice) {
        throw new ApiError(404, "INVOICE_NOT_FOUND", "Tagihan tidak ditemukan.");
      }

      if (
        profile.role !== "ADMIN" &&
        invoice.tenantId !== profile.id &&
        invoice.property?.ownerId !== profile.id
      ) {
        throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke tagihan ini.");
      }

      return successResponse(
        await applyInvoiceMidtransStatus({
          invoiceId: invoice.id,
          orderId: input.orderId,
          status,
        })
      );
    }

    if (status && parsedOrder?.kind === "SUBSCRIPTION") {
      const payment = await prisma.payment.findUnique({
        where: { midtransOrderId: input.orderId },
        select: { id: true, recordedById: true },
      });

      if (!payment) {
        throw new ApiError(404, "PAYMENT_NOT_FOUND", "Record pembayaran langganan tidak ditemukan.");
      }

      if (profile.role !== "ADMIN" && payment.recordedById !== profile.id) {
        throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke transaksi ini.");
      }

      if (isMidtransPaidStatus(status)) {
        const settleRes = await settleSubscriptionPayment({
          orderId: input.orderId,
          amount: Number(status.gross_amount),
          paymentType: status.payment_type ?? null,
          statusNote: "Subscription verified via Midtrans Status API",
        });

        return successResponse({
          settled: true,
          alreadySettled: settleRes.alreadySettled,
          transactionStatus: status.transaction_status,
          subscriptionId: settleRes.subscriptionId,
        });
      }

      if (isMidtransFailedStatus(status)) {
        await failSubscriptionPayment(input.orderId, status.transaction_status);
      }

      return successResponse({
        settled: false,
        transactionStatus: status.transaction_status,
      });
    }

    if (status) {
      throw new ApiError(400, "INVALID_ORDER_ID", "Format orderId tidak dikenali.");
    }
  }

  // 2. Fallback / Lookup berdasarkan invoiceId (mis. saat return URL dari /tenant/bills)
  if (!input.bookingId && input.invoiceId) {
    const invoice = await prisma.invoice.findFirst({
      where: { OR: [{ id: input.invoiceId }, { code: input.invoiceId }] },
      include: { property: { select: { ownerId: true } } },
    });

    if (!invoice) {
      throw new ApiError(404, "INVOICE_NOT_FOUND", "Tagihan tidak ditemukan.");
    }

    if (
      profile.role !== "ADMIN" &&
      invoice.tenantId !== profile.id &&
      invoice.property?.ownerId !== profile.id
    ) {
      throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke tagihan ini.");
    }

    if (invoice.status === "PAID") {
      return successResponse({
        settled: true,
        alreadySettled: true,
        transactionStatus: "settlement",
        invoiceId: invoice.id,
      });
    }

    const recentPayments = prisma.payment?.findMany
      ? await prisma.payment.findMany({
          where: {
            invoiceId: invoice.id,
            midtransOrderId: { not: null },
          },
          orderBy: { createdAt: "desc" },
          take: 5,
          select: { midtransOrderId: true, snapToken: true },
        })
      : [];

    let latestStatus = "pending";
    for (let i = 0; i < recentPayments.length; i++) {
      const orderId = recentPayments[i]?.midtransOrderId;
      if (!orderId) continue;

      let status: MidtransTransactionStatusResponse;
      try {
        status = await getMidtransTransactionStatus(orderId);
      } catch (error) {
        if (error instanceof Error && error.message.includes("404")) {
          continue;
        }
        throw error;
      }

      if (i === 0) latestStatus = status.transaction_status;

      if (isMidtransPaidStatus(status)) {
        return successResponse(
          await applyInvoiceMidtransStatus({
            invoiceId: invoice.id,
            orderId,
            status,
            snapToken: recentPayments[i]?.snapToken ?? null,
          })
        );
      }

      if (i === 0 && isMidtransFailedStatus(status)) {
        return successResponse(
          await applyInvoiceMidtransStatus({
            invoiceId: invoice.id,
            orderId,
            status,
            snapToken: recentPayments[i]?.snapToken ?? null,
            allowFail: true,
          })
        );
      }
    }

    return successResponse({
      settled: false,
      transactionStatus: latestStatus,
      invoiceId: invoice.id,
    });
  }

  // 3. Fallback / Lookup berdasarkan bookingId (mis. saat return URL tidak membawa ?order_id=)
  if (!input.bookingId) {
    throw new ApiError(400, "INVALID_REQUEST", "Order ID, Booking ID, atau Invoice ID diperlukan.");
  }

  const booking = await prisma.booking.findFirst({
    where: bookingIdentifierWhere(input.bookingId),
    include: { property: { select: { ownerId: true } } },
  });

  if (!booking) {
    throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking tidak ditemukan.");
  }

  if (
    profile.role !== "ADMIN" &&
    booking.applicantId !== profile.id &&
    booking.property?.ownerId !== profile.id
  ) {
    throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke booking ini.");
  }

  if (booking.status === "ACTIVE") {
    return successResponse({
      settled: true,
      alreadySettled: true,
      transactionStatus: "settlement",
      bookingId: booking.id,
    });
  }

  const recentPayments = prisma.payment?.findMany
    ? await prisma.payment.findMany({
        where: {
          bookingId: booking.id,
          midtransOrderId: { not: null },
        },
        orderBy: { createdAt: "desc" },
        take: 5,
        select: { midtransOrderId: true, snapToken: true },
      })
    : [];

  let latestTransactionStatus = "pending";
  for (let i = 0; i < recentPayments.length; i++) {
    const orderId = recentPayments[i]?.midtransOrderId;
    if (!orderId) continue;

    let status: MidtransTransactionStatusResponse;
    try {
      status = await getMidtransTransactionStatus(orderId);
    } catch (error) {
      if (error instanceof Error && error.message.includes("404")) {
        continue;
      }
      throw error;
    }

    if (i === 0) {
      latestTransactionStatus = status.transaction_status;
    }

    if (isMidtransPaidStatus(status)) {
      return successResponse(
        await applyBookingMidtransStatus({
          bookingId: booking.id,
          orderId,
          status,
          snapToken: recentPayments[i]?.snapToken ?? null,
        })
      );
    }

    if (i === 0 && isMidtransFailedStatus(status)) {
      return successResponse(
        await applyBookingMidtransStatus({
          bookingId: booking.id,
          orderId,
          status,
          snapToken: recentPayments[i]?.snapToken ?? null,
          allowFail: true,
        })
      );
    }
  }

  return successResponse({
    settled: false,
    transactionStatus: latestTransactionStatus,
    bookingId: booking.id,
  });
});
