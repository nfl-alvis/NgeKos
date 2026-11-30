import { prisma } from "@/lib/prisma";
import { ApiError } from "@/server/http";
import { recordAuditLog } from "@/server/audit-service";
import { bookingIdentifierWhere } from "@/server/booking-identifier";
import {
  calculateDailyProrataRefund,
  canRequestTermination,
  canConfirmTermination,
} from "@/server/mutual-termination-policy";
import { creditWallet } from "@/server/wallet-service";
import { isTelegramConfigured, sendTelegramMessage } from "@/server/telegram-service";
import type { Profile } from "@prisma/client";

// Remote PostgreSQL poolers routinely exceed Prisma's 5s interactive default across multi-table writes.
const TX_OPTIONS = { timeout: 20000, maxWait: 10000 };

export interface RequestTerminationInput {
  bookingId: string;
  profile: Profile;
  reason: string;
  damageDeduction?: number;
  requestedTerminationDate?: string | Date;
}

export interface ConfirmTerminationInput {
  bookingId: string;
  profile: Profile;
  action: "APPROVE" | "REJECT";
  rejectionReason?: string;
}

export async function requestTermination(input: RequestTerminationInput) {
  const booking = await prisma.booking.findFirst({
    where: bookingIdentifierWhere(input.bookingId),
    include: {
      property: true,
      roomUnit: true,
    },
  });

  if (!booking) {
    throw new ApiError(404, "BOOKING_NOT_FOUND", "Data sewa tidak ditemukan");
  }

  const isTenant = booking.applicantId === input.profile.id;
  const isOwner = booking.property.ownerId === input.profile.id;
  const isAdmin = input.profile.role === "ADMIN";

  if (!isTenant && !isOwner && !isAdmin) {
    throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke sewa ini");
  }

  const check = canRequestTermination(booking);
  if (!check.allowed) {
    if (check.reason === "ALREADY_REQUESTED") {
      throw new ApiError(400, "ALREADY_REQUESTED", "Permohonan berhenti sewa sudah pernah diajukan dan sedang menunggu persetujuan");
    }
    throw new ApiError(400, "INVALID_STATUS", "Hanya sewa yang berstatus aktif yang dapat mengajukan penghentian sewa");
  }

  const requestedBy = isTenant ? "TENANT" : "OWNER";
  const now = new Date();
  const termDate = input.requestedTerminationDate
    ? new Date(input.requestedTerminationDate)
    : now;

  // Calculate prorata refund
  const startDate = new Date(booking.startDate);
  const durationMonths = booking.durationMonths || 1;
  const endDate = new Date(startDate);
  endDate.setMonth(endDate.getMonth() + durationMonths);

  const refundCalc = calculateDailyProrataRefund({
    periodStart: startDate,
    periodEnd: endDate,
    terminationDate: termDate,
    periodRentAmount: Number(booking.monthlyPriceSnapshot || 0) * durationMonths,
    depositAmount: Number(booking.depositSnapshot || 0),
    damageDeductionAmount: Number(input.damageDeduction || 0),
  });

  const updated = await prisma.$transaction(async (tx) => {
    const nextBooking = await tx.booking.update({
      where: { id: booking.id },
      data: {
        terminationStatus: "REQUESTED",
        terminationRequestedBy: requestedBy,
        terminationReason: input.reason.trim(),
        terminationRefundAmount: refundCalc.totalRefundToTenant,
        history: {
          create: {
            status: booking.status,
            actorId: input.profile.id,
            note: `Permohonan berhenti sewa diajukan oleh ${requestedBy === "TENANT" ? "Penyewa" : "Pemilik Kos"}: ${input.reason.trim()}`,
          },
        },
      },
      include: {
        property: true,
        roomUnit: true,
      },
    });

    const recipientProfileId =
      requestedBy === "TENANT" ? booking.property.ownerId : booking.applicantId;
    const formattedRefund = `Rp ${refundCalc.totalRefundToTenant.toLocaleString("id-ID")}`;

    try {
      await tx.notification.create({
        data: {
          profileId: recipientProfileId,
          type: "BOOKING",
          title:
            requestedBy === "TENANT"
              ? "Permohonan Berhenti Sewa dari Penyewa"
              : "Pemilik Mengajukan Berhenti Sewa",
          body:
            requestedBy === "TENANT"
              ? `${input.profile.fullName || "Penyewa"} mengajukan berhenti sewa lebih awal untuk ${booking.property.name} (#${booking.code}). Alasan: ${input.reason.trim()}. Estimasi refund: ${formattedRefund}.`
              : `Pemilik ${booking.property.name} (#${booking.code}) mengajukan penghentian sewa lebih awal. Alasan: ${input.reason.trim()}. Estimasi refund ke dompet Anda: ${formattedRefund}.`,
          linkUrl: requestedBy === "TENANT" ? "/owner/bookings" : "/tenant/contract",
        },
      });
    } catch (notifErr) {
      console.error("[requestTermination] Failed to create notification:", notifErr);
    }

    await recordAuditLog({
      tx,
      actor: input.profile,
      action: "booking.termination_request",
      entityType: "BOOKING",
      entityId: booking.id,
      description: `Termination requested by ${requestedBy} for booking ${booking.code}`,
      metadata: {
        reason: input.reason,
        refundAmount: refundCalc.totalRefundToTenant,
      },
    });

    return nextBooking;
  }, TX_OPTIONS);

  if (requestedBy === "TENANT" && isTelegramConfigured()) {
    try {
      const ownerProfile = await prisma.profile.findUnique({
        where: { id: booking.property.ownerId },
        select: { telegramChatId: true },
      });
      if (ownerProfile?.telegramChatId) {
        const formattedRefund = `Rp ${refundCalc.totalRefundToTenant.toLocaleString("id-ID")}`;
        await sendTelegramMessage(
          ownerProfile.telegramChatId,
          `⚠️ <b>Permohonan Berhenti Sewa</b>\n\n` +
            `Kode: <b>#${booking.code}</b>\n` +
            `Properti: <b>${booking.property.name}</b>\n` +
            `Penyewa: <b>${input.profile.fullName || "Penyewa"}</b>\n` +
            `Alasan: ${input.reason.trim()}\n` +
            `Estimasi Refund: <b>${formattedRefund}</b>\n\n` +
            `Silakan tinjau dan setujui/tolak di menu Booking Masuk.`
        );
      }
    } catch (tgErr) {
      console.warn("[requestTermination] Telegram notification failed:", tgErr);
    }
  }

  return updated;
}

export async function confirmTermination(input: ConfirmTerminationInput) {
  const booking = await prisma.booking.findFirst({
    where: bookingIdentifierWhere(input.bookingId),
    include: {
      property: true,
      roomUnit: true,
      agreement: true,
    },
  });

  if (!booking) {
    throw new ApiError(404, "BOOKING_NOT_FOUND", "Data sewa tidak ditemukan");
  }

  const isTenant = booking.applicantId === input.profile.id;
  const isOwner = booking.property.ownerId === input.profile.id;
  const isAdmin = input.profile.role === "ADMIN";

  if (!isTenant && !isOwner && !isAdmin) {
    throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke sewa ini");
  }

  const currentActorRole = isTenant ? "TENANT" : isOwner ? "OWNER" : "ADMIN";
  const check = canConfirmTermination({
    status: booking.status,
    terminationStatus: booking.terminationStatus,
    requestedBy: booking.terminationRequestedBy,
    currentActorRole,
  });

  if (!check.allowed) {
    if (check.reason === "CANNOT_CONFIRM_OWN_REQUEST") {
      throw new ApiError(
        400,
        "CANNOT_CONFIRM_OWN_REQUEST",
        "Anda tidak dapat menyetujui permohonan yang Anda ajukan sendiri. Menunggu konfirmasi pihak lawan."
      );
    }
    if (check.reason === "NOT_REQUESTED") {
      throw new ApiError(400, "NOT_REQUESTED", "Tidak ada permohonan berhenti sewa yang aktif");
    }
    throw new ApiError(400, "INVALID_STATUS", "Status sewa tidak valid untuk diproses");
  }

  const now = new Date();
  const requesterIsOwner = booking.terminationRequestedBy === "OWNER";
  const requesterProfileId = requesterIsOwner
    ? booking.property.ownerId
    : booking.applicantId;
  const requesterLinkUrl = requesterIsOwner ? "/owner/bookings" : "/tenant/contract";

  return prisma.$transaction(async (tx) => {
    if (input.action === "APPROVE") {
      const refundAmount = Number(booking.terminationRefundAmount || 0);

      // 1. Transition booking first with terminationStatus guard so concurrent approvals cannot double-credit
      const updated = await tx.booking.update({
        where: { id: booking.id, terminationStatus: "REQUESTED" },
        data: {
          status: "COMPLETED",
          terminationStatus: "APPROVED",
          checkedOutAt: now,
          history: {
            create: {
              status: "COMPLETED",
              actorId: input.profile.id,
              note: `Penghentian sewa disetujui bersama. Dana refund sebesar ${refundAmount} otomatis dikembalikan ke Dompet Penyewa.`,
            },
          },
        },
        include: { property: true, roomUnit: true },
      });

      // 2. Credit refund to Tenant Wallet inside the same transaction (skip if already credited on an earlier retry)
      if (refundAmount > 0) {
        const existingRefund = tx.walletTransaction?.findFirst
          ? await tx.walletTransaction.findFirst({
              where: {
                referenceId: booking.id,
                type: "RENT_REFUND",
                status: "COMPLETED",
              },
              select: { id: true },
            })
          : null;

        if (!existingRefund) {
          await creditWallet({
            profileId: booking.applicantId,
            amount: refundAmount,
            type: "RENT_REFUND",
            description: `Pengembalian dana (refund prorata sewa & deposit) berhenti sewa kos ${booking.property.name} (#${booking.code})`,
            referenceId: booking.id,
            tx,
          });
        }
      }

      // 3. Mark RoomUnit as AVAILABLE
      if (booking.roomUnitId) {
        await tx.roomUnit.update({
          where: { id: booking.roomUnitId },
          data: { status: "AVAILABLE" },
        });
      }

      // 4. Mark associated RentalAgreement as TERMINATED when present
      if (booking.agreement && tx.rentalAgreement?.update) {
        await tx.rentalAgreement.update({
          where: { id: booking.agreement.id },
          data: {
            status: "TERMINATED",
            terminatedAt: now,
          },
        });
      }

      try {
        const formattedRefund = `Rp ${refundAmount.toLocaleString("id-ID")}`;
        await tx.notification.create({
          data: {
            profileId: requesterProfileId,
            type: "BOOKING",
            title: "Berhenti Sewa Disetujui",
            body: requesterIsOwner
              ? `Penyewa menyetujui penghentian sewa untuk ${booking.property.name} (#${booking.code}). Unit kamar kembali tersedia.`
              : `Pemilik menyetujui penghentian sewa untuk ${booking.property.name} (#${booking.code}). Dana refund ${formattedRefund} telah dikembalikan ke Dompet Anda.`,
            linkUrl: requesterLinkUrl,
          },
        });
      } catch (notifErr) {
        console.error("[confirmTermination] Failed to create approval notification:", notifErr);
      }

      await recordAuditLog({
        tx,
        actor: input.profile,
        action: "booking.termination_approved",
        entityType: "BOOKING",
        entityId: booking.id,
        description: `Termination approved by ${currentActorRole} for booking ${booking.code}`,
        metadata: { refundAmount },
      });

      return updated;
    } else {
      // REJECT: Revert termination status
      const updated = await tx.booking.update({
        where: { id: booking.id, terminationStatus: "REQUESTED" },
        data: {
          terminationStatus: "REJECTED",
          history: {
            create: {
              status: booking.status,
              actorId: input.profile.id,
              note: `Permohonan berhenti sewa ditolak oleh ${currentActorRole}${input.rejectionReason ? `: ${input.rejectionReason.trim()}` : ""}`,
            },
          },
        },
        include: { property: true, roomUnit: true },
      });

      try {
        await tx.notification.create({
          data: {
            profileId: requesterProfileId,
            type: "BOOKING",
            title: "Permohonan Berhenti Sewa Ditolak",
            body: `Permohonan berhenti sewa untuk ${booking.property.name} (#${booking.code}) ditolak${input.rejectionReason ? `: ${input.rejectionReason.trim()}` : "."}`,
            linkUrl: requesterLinkUrl,
          },
        });
      } catch (notifErr) {
        console.error("[confirmTermination] Failed to create rejection notification:", notifErr);
      }

      await recordAuditLog({
        tx,
        actor: input.profile,
        action: "booking.termination_rejected",
        entityType: "BOOKING",
        entityId: booking.id,
        description: `Termination rejected by ${currentActorRole} for booking ${booking.code}`,
        metadata: { reason: input.rejectionReason },
      });

      return updated;
    }
  }, TX_OPTIONS);
}
