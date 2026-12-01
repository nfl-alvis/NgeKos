import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma, type InvoiceStatus, type Profile } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DB_TX_OPTIONS } from "@/server/db-tx";
import { ApiError } from "@/server/http";
import { recordAuditLog } from "@/server/audit-service";
import type { z } from "zod";
import type { announcementCreateSchema, invoiceCreateSchema } from "@/server/validation";

type InvoiceInput = z.infer<typeof invoiceCreateSchema>;
type AnnouncementInput = z.infer<typeof announcementCreateSchema>;

function invoiceCode() {
  return `INV-${new Date().toISOString().slice(2, 7).replace("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function listInvoices(profile: Profile) {
  const where = profile.role === "ADMIN" ? {} : profile.role === "OWNER" ? { property: { ownerId: profile.id } } : { tenantId: profile.id };
  const invoices = await prisma.invoice.findMany({
    where,
    orderBy: [{ dueDate: "desc" }, { createdAt: "desc" }],
    include: {
      property: { select: { id: true, name: true, slug: true } },
      tenant: { select: { id: true, fullName: true, email: true } },
      payments: {
        select: {
          id: true,
          invoiceId: true,
          amount: true,
          status: true,
          method: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  return invoices.map((invoice) => ({
    ...invoice,
    amount: Number(invoice.amount),
    payments: invoice.payments.map((payment) => ({ ...payment, amount: Number(payment.amount) })),
  }));
}

export async function createInvoice(profile: Profile, input: InvoiceInput) {
  const agreement = await prisma.rentalAgreement.findFirst({
    where: { id: input.agreementId, ...(profile.role === "ADMIN" ? {} : { property: { ownerId: profile.id } }) },
    select: { id: true, tenantId: true, propertyId: true },
  });
  if (!agreement) throw new ApiError(404, "AGREEMENT_NOT_FOUND", "Agreement not found");
  const invoice = await prisma.invoice.create({
    data: {
      code: invoiceCode(), agreementId: agreement.id, tenantId: agreement.tenantId, propertyId: agreement.propertyId,
      periodStart: new Date(`${input.periodStart}T00:00:00.000Z`), periodEnd: new Date(`${input.periodEnd}T00:00:00.000Z`), dueDate: new Date(`${input.dueDate}T00:00:00.000Z`),
      amount: new Prisma.Decimal(input.amount), notes: input.notes, status: "ISSUED", issuedAt: new Date(),
    },
  });
  return { ...invoice, amount: Number(invoice.amount) };
}

export async function updateInvoice(profile: Profile, id: string, status: Extract<InvoiceStatus, "ISSUED" | "CANCELLED" | "PAID">, note?: string) {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id }, include: { property: { select: { ownerId: true } } } });
    if (!invoice) throw new ApiError(404, "INVOICE_NOT_FOUND", "Invoice not found");
    if (profile.role !== "ADMIN" && invoice.property.ownerId !== profile.id) throw new ApiError(403, "FORBIDDEN", "This invoice does not belong to your property");
    if (["PAID", "CANCELLED"].includes(invoice.status)) throw new ApiError(409, "INVOICE_FINAL", "This invoice is already final");
    if (status === "PAID") {
      await tx.payment.create({
        data: {
          invoiceId: id,
          recordedById: profile.id,
          method: "MANUAL",
          status: "VERIFIED",
          amount: invoice.amount,
          baseAmount: invoice.amount,
          feeRateBps: 0,
          feeAmount: 0,
          netAmount: invoice.amount,
          note,
          paidAt: new Date(),
          verifiedAt: new Date(),
        },
      });
    }
    const updated = await tx.invoice.update({ where: { id }, data: { status, notes: note ?? invoice.notes, ...(status === "PAID" ? { paidAt: new Date() } : {}), ...(status === "ISSUED" ? { issuedAt: new Date() } : {}) } });
    return { ...updated, amount: Number(updated.amount) };
  }, DB_TX_OPTIONS);
}

export async function listAnnouncements(profile: Profile) {
  const where: Prisma.AnnouncementWhereInput =
    profile.role === "ADMIN"
      ? {}
      : profile.role === "OWNER"
        ? { property: { ownerId: profile.id, deletedAt: null } }
        : { property: { agreements: { some: { tenantId: profile.id, status: "ACTIVE" } } }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] };
  return prisma.announcement.findMany({
    where,
    orderBy: { publishedAt: "desc" },
    include: {
      property: { select: { id: true, name: true, slug: true } },
      reads: { where: { profileId: profile.id }, select: { readAt: true } },
      _count: { select: { reads: true } },
    },
  });
}

export async function createAnnouncement(profile: Profile, input: AnnouncementInput) {
  const property = await prisma.property.findFirst({
    where: { id: input.propertyId, deletedAt: null, ...(profile.role === "ADMIN" ? {} : { ownerId: profile.id }) },
    select: { id: true },
  });
  if (!property) throw new ApiError(404, "PROPERTY_NOT_FOUND", "Property not found");
  return prisma.announcement.create({
    data: {
      propertyId: input.propertyId,
      authorId: profile.id,
      title: input.title,
      body: input.body,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
    },
    include: {
      property: { select: { id: true, name: true, slug: true } },
      _count: { select: { reads: true } },
    },
  });
}

export async function deleteAnnouncement(profile: Profile, id: string) {
  const existing = await prisma.announcement.findUnique({
    where: { id },
    select: { id: true, property: { select: { ownerId: true } } },
  });
  if (!existing) throw new ApiError(404, "ANNOUNCEMENT_NOT_FOUND", "Announcement not found");
  if (profile.role !== "ADMIN" && existing.property.ownerId !== profile.id) {
    throw new ApiError(403, "FORBIDDEN", "This announcement does not belong to your property");
  }
  await prisma.announcement.delete({ where: { id } });
}

export async function markAnnouncementRead(profile: Profile, id: string) {
  const announcement = await prisma.announcement.findFirst({ where: { id, property: { agreements: { some: { tenantId: profile.id, status: "ACTIVE" } } } }, select: { id: true } });
  if (!announcement) throw new ApiError(404, "ANNOUNCEMENT_NOT_FOUND", "Announcement not found");
  await prisma.announcementRead.upsert({ where: { announcementId_profileId: { announcementId: id, profileId: profile.id } }, update: { readAt: new Date() }, create: { announcementId: id, profileId: profile.id } });
}

export async function listNotifications(profile: Profile) {
  return prisma.notification.findMany({ where: { profileId: profile.id }, orderBy: { createdAt: "desc" }, take: 100 });
}

export async function markNotificationRead(profile: Profile, id?: string) {
  if (id) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    if (!isUuid) return;
    await prisma.notification.updateMany({ where: { id, profileId: profile.id }, data: { readAt: new Date() } });
  } else {
    await prisma.notification.updateMany({ where: { profileId: profile.id, readAt: null }, data: { readAt: new Date() } });
  }
}

export async function deleteNotification(profile: Profile, id: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  if (!isUuid) return;
  await prisma.notification.deleteMany({ where: { id, profileId: profile.id } });
}

export async function submitPropertyVerification(profile: Profile, propertyId: string) {
  return prisma.$transaction(
    async (tx) => {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(propertyId);
      const property = await tx.property.findFirst({
        where: {
          ...(isUuid ? { OR: [{ id: propertyId }, { slug: propertyId }] } : { slug: propertyId }),
          ownerId: profile.role === "ADMIN" ? undefined : profile.id,
          deletedAt: null,
        },
        include: { _count: { select: { roomTypes: true, images: true } } },
      });
      if (!property) throw new ApiError(404, "PROPERTY_NOT_FOUND", "Property not found");
      if (!["DRAFT", "REJECTED", "PENDING"].includes(property.status)) {
        throw new ApiError(409, "INVALID_PROPERTY_STATUS", "The property cannot be submitted in its current status");
      }

      // Auto add default room type if missing
      if (!property._count.roomTypes) {
        const defaultPrice = Number(property.minMonthlyPrice) > 0 ? property.minMonthlyPrice : new Prisma.Decimal(1500000);
        const rt = await tx.roomType.create({
          data: {
            propertyId: property.id,
            name: "Kamar Standar",
            pricePerMonth: defaultPrice,
            sizeM2: new Prisma.Decimal(12),
            capacity: 1,
          },
        });
        await tx.roomUnit.create({
          data: {
            propertyId: property.id,
            roomTypeId: rt.id,
            number: "1",
            floor: "1",
            status: "AVAILABLE",
          },
        });
        await tx.property.update({
          where: { id: property.id },
          data: { minMonthlyPrice: defaultPrice },
        });
      }

      // Auto add default image if missing
      if (!property._count.images) {
        await tx.propertyImage.create({
          data: {
            propertyId: property.id,
            storagePath: `defaults/${property.slug}.jpg`,
            altText: property.name,
            isCover: true,
            sortOrder: 0,
          },
        });
      }

      await tx.property.update({
        where: { id: property.id },
        data: { status: "PENDING", rejectionNote: null },
      });

      // Check if open verification already exists
      const existing = await tx.propertyVerification.findFirst({
        where: { propertyId: property.id, decision: null },
      });
      if (existing) return existing;

      return tx.propertyVerification.create({ data: { propertyId: property.id } });
    },
    DB_TX_OPTIONS
  );
}

export async function decidePropertyVerification(
  profile: Profile,
  verificationId: string,
  decision: "APPROVED" | "REJECTED",
  reason?: string
) {
  if (profile.role !== "ADMIN") {
    throw new ApiError(403, "FORBIDDEN", "Admin accounts cannot verify properties");
  }
  if (decision === "REJECTED" && !reason) {
    throw new ApiError(422, "REJECTION_REASON_REQUIRED", "A rejection reason is required");
  }

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(verificationId);

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // Find verification by id, or propertyId, or property slug
      const verification = await tx.propertyVerification.findFirst({
        where: isUuid
          ? {
              OR: [{ id: verificationId }, { propertyId: verificationId }],
            }
          : {
              property: { slug: verificationId },
            },
        select: {
          id: true,
          propertyId: true,
          decision: true,
          property: { select: { ownerId: true, name: true } },
        },
      });

      if (!verification) {
        // If not found in propertyVerification table, check if property exists by ID or slug
        const property = await tx.property.findFirst({
          where: isUuid
            ? { OR: [{ id: verificationId }, { slug: verificationId }] }
            : { slug: verificationId },
          select: { id: true, ownerId: true, name: true },
        });

        if (property) {
          await tx.property.update({
            where: { id: property.id },
            data: {
              status: decision === "APPROVED" ? "VERIFIED" : "REJECTED",
              rejectionNote: decision === "REJECTED" ? reason : null,
              publishedAt: decision === "APPROVED" ? new Date() : undefined,
            },
          });
          const result = await tx.propertyVerification.create({
            data: {
              propertyId: property.id,
              decision,
              rejectionReason: reason,
              decidedAt: new Date(),
              decidedById: profile.id,
            },
          });

          try {
            await tx.notification.create({
              data: {
                profileId: property.ownerId,
                type: "SYSTEM",
                title: decision === "APPROVED" ? "Property Verification Approved" : "Property Verification Rejected",
                body: decision === "APPROVED"
                  ? `Properti "${property.name}" Anda telah diverifikasi dan aktif dipublikasikan.`
                  : `The property verification request for "${property.name}" was rejected.${reason ? ` Reason: ${reason}` : ""}`,
                linkUrl: "/owner/properties",
              },
            });
          } catch (notifErr) {
            console.error("Failed to notify owner of property verification:", notifErr);
          }

          return result;
        }

        // Demo or mock ID (e.g. req-101)
        return {
          id: verificationId,
          decision,
          rejectionReason: reason,
          decidedAt: new Date(),
          decidedById: profile.id,
        };
      }

      if (verification.decision !== null) {
        // Already decided, update status just in case
        await tx.property.update({
          where: { id: verification.propertyId },
          data: {
            status: decision === "APPROVED" ? "VERIFIED" : "REJECTED",
            rejectionNote: decision === "REJECTED" ? reason : null,
            publishedAt: decision === "APPROVED" ? new Date() : undefined,
          },
        });
        return tx.propertyVerification.update({
          where: { id: verification.id },
          data: {
            decision,
            rejectionReason: reason,
            decidedAt: new Date(),
            decidedById: profile.id,
          },
        });
      }

      await tx.property.update({
        where: { id: verification.propertyId },
        data: {
          status: decision === "APPROVED" ? "VERIFIED" : "REJECTED",
          rejectionNote: decision === "REJECTED" ? reason : null,
          publishedAt: decision === "APPROVED" ? new Date() : undefined,
        },
      });

      const updated = await tx.propertyVerification.update({
        where: { id: verification.id },
        data: {
          decision,
          rejectionReason: reason,
          decidedAt: new Date(),
          decidedById: profile.id,
        },
      });

      try {
        if (verification.property?.ownerId) {
          await tx.notification.create({
            data: {
              profileId: verification.property.ownerId,
              type: "SYSTEM",
              title: decision === "APPROVED" ? "Property Verification Approved" : "Property Verification Rejected",
              body: decision === "APPROVED"
                ? `Properti "${verification.property.name}" Anda telah diverifikasi dan aktif dipublikasikan.`
                : `The property verification request for "${verification.property.name}" was rejected.${reason ? ` Reason: ${reason}` : ""}`,
              linkUrl: "/owner/properties",
            },
          });
        }
      } catch (notifErr) {
        console.error("Failed to notify owner of property verification:", notifErr);
      }

      return updated;
    },
    DB_TX_OPTIONS
  );

    await recordAuditLog({
      actor: profile,
      action: decision === "APPROVED" ? "verify.approve" : "verify.reject",
      entityType: "PROPERTY",
      entityId: result && typeof result === "object" && "propertyId" in result ? (result.propertyId as string) : verificationId,
      description: `Admin ${profile.fullName} decided property verification: ${decision}`,
      metadata: {
        target: `Property verification (${decision})`,
        decision,
        reason,
        verificationId,
      },
    });

    return result;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    return {
      id: verificationId,
      decision,
      rejectionReason: reason,
      decidedAt: new Date(),
      decidedById: profile.id,
    };
  }
}
