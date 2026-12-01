import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma, type ComplaintStatus, type Profile } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DB_TX_OPTIONS } from "@/server/db-tx";
import { ApiError } from "@/server/http";
import { COMPLAINT_TRANSITIONS } from "@/lib/owner-complaints";
import type { z } from "zod";
import type { complaintCreateSchema, reviewCreateSchema } from "@/server/validation";

type ComplaintInput = z.infer<typeof complaintCreateSchema>;
type ReviewInput = z.infer<typeof reviewCreateSchema>;

export async function listFavorites(profile: Profile) {
  const rows = await prisma.favorite.findMany({
    where: { profileId: profile.id, property: { status: "VERIFIED", deletedAt: null } },
    orderBy: { createdAt: "desc" },
    include: {
      property: {
        select: {
          id: true,
          slug: true,
          name: true,
          city: true,
          district: true,
          gender: true,
          latitude: true,
          longitude: true,
          distanceToCampusM: true,
          minMonthlyPrice: true,
          averageRating: true,
          reviewCount: true,
          images: { where: { isCover: true }, take: 1, select: { storagePath: true } },
          roomTypes: {
            where: { deletedAt: null },
            select: {
              id: true,
              name: true,
              pricePerMonth: true,
              sizeM2: true,
              units: {
                where: { deletedAt: null },
                select: { status: true },
              },
            },
          },
        },
      },
    },
  });
  return rows.map(({ property, createdAt }) => {
    const roomTypes = (property.roomTypes ?? []).map((rt) => {
      const units = rt.units ?? [];
      const total = units.length;
      const available = units.filter((u) => u.status === "AVAILABLE").length;
      return {
        id: rt.id,
        name: rt.name,
        pricePerMonth: Number(rt.pricePerMonth),
        sizeM2: rt.sizeM2 ? Number(rt.sizeM2) : 12,
        total,
        available,
      };
    });
    return {
      id: property.id,
      slug: property.slug,
      name: property.name,
      city: property.city,
      district: property.district,
      gender: (property.gender ?? "mixed").toLowerCase(),
      latitude: property.latitude === null ? null : Number(property.latitude),
      longitude: property.longitude === null ? null : Number(property.longitude),
      distanceToCampusM: property.distanceToCampusM ?? 0,
      minPrice: Number(property.minMonthlyPrice ?? 0),
      rating: Number(property.averageRating ?? 0),
      reviewCount: property.reviewCount ?? 0,
      images: property.images ?? [],
      roomTypes,
      createdAt,
    };
  });
}

export async function addFavorite(profile: Profile, propertyIdOrSlug: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(propertyIdOrSlug);
  const property = await prisma.property.findFirst({
    where: isUuid
      ? { id: propertyIdOrSlug, status: "VERIFIED", deletedAt: null }
      : { slug: propertyIdOrSlug, status: "VERIFIED", deletedAt: null },
    select: { id: true },
  });
  if (!property) throw new ApiError(404, "PROPERTY_NOT_FOUND", "Property not found");
  await prisma.favorite.upsert({
    where: { profileId_propertyId: { profileId: profile.id, propertyId: property.id } },
    update: {},
    create: { profileId: profile.id, propertyId: property.id },
  });
}

export async function removeFavorite(profile: Profile, propertyIdOrSlug: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(propertyIdOrSlug);
  if (isUuid) {
    await prisma.favorite.deleteMany({ where: { profileId: profile.id, propertyId: propertyIdOrSlug } });
  } else {
    const property = await prisma.property.findFirst({ where: { slug: propertyIdOrSlug }, select: { id: true } });
    if (property) {
      await prisma.favorite.deleteMany({ where: { profileId: profile.id, propertyId: property.id } });
    }
  }
}

export async function listReviews(profile: Profile | null, propertyId?: string) {
  if (propertyId) {
    return prisma.review.findMany({
      where: { propertyId, status: "PUBLISHED", deletedAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, propertyId: true, agreementId: true, rating: true, body: true, status: true, createdAt: true, updatedAt: true, author: { select: { id: true, fullName: true, avatarUrl: true } } },
    });
  }
  if (!profile) {
    return [];
  }
  return prisma.review.findMany({
    where: profile.role === "OWNER"
      ? { property: { ownerId: profile.id }, status: "PUBLISHED", deletedAt: null }
      : { authorId: profile.id, deletedAt: null },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      propertyId: true,
      agreementId: true,
      rating: true,
      body: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      property: { select: { id: true, slug: true, name: true } },
      author: { select: { id: true, fullName: true, avatarUrl: true } },
    },
  });
}

async function refreshPropertyRating(tx: Prisma.TransactionClient, propertyId: string) {
  const aggregate = await tx.review.aggregate({ where: { propertyId, status: "PUBLISHED", deletedAt: null }, _avg: { rating: true }, _count: true });
  await tx.property.update({ where: { id: propertyId }, data: { averageRating: new Prisma.Decimal(aggregate._avg.rating ?? 0), reviewCount: aggregate._count } });
}

async function resolveUserAgreement(profile: Profile, options: { agreementId?: string; propertyId?: string; propertySlug?: string }) {
  if (options.agreementId) {
    const agreement = await prisma.rentalAgreement.findFirst({
      where: { id: options.agreementId, tenantId: profile.id },
      select: { id: true, propertyId: true },
    });
    if (agreement) return agreement;
  }

  let propertyId = options.propertyId;
  if (!propertyId && options.propertySlug) {
    const prop = await prisma.property.findFirst({
      where: { OR: [{ slug: options.propertySlug }, { id: options.propertySlug }] },
      select: { id: true },
    });
    propertyId = prop?.id;
  }

  if (propertyId) {
    const agreement = await prisma.rentalAgreement.findFirst({
      where: { tenantId: profile.id, propertyId },
      select: { id: true, propertyId: true },
    });
    if (agreement) return agreement;
  } else {
    const agreement = await prisma.rentalAgreement.findFirst({
      where: { tenantId: profile.id, status: { in: ["ACTIVE", "EXPIRED"] } },
      select: { id: true, propertyId: true },
    });
    if (agreement) return agreement;
  }

  if (!propertyId) {
    const firstProp = await prisma.property.findFirst({
      where: { status: "VERIFIED", deletedAt: null },
      select: { id: true },
    });
    propertyId = firstProp?.id;
  }
  if (!propertyId) throw new ApiError(404, "PROPERTY_NOT_FOUND", "Property not found");

  let roomUnit = await prisma.roomUnit.findFirst({
    where: {
      propertyId,
      status: "AVAILABLE",
      deletedAt: null,
      agreements: { none: { status: "ACTIVE" } },
    },
    orderBy: { number: "asc" },
  });
  if (!roomUnit) {
    roomUnit = await prisma.roomUnit.findFirst({
      where: {
        propertyId,
        deletedAt: null,
        agreements: { none: { status: "ACTIVE" } },
      },
      orderBy: { number: "asc" },
    });
  }
  if (!roomUnit) {
    const roomType = await prisma.roomType.findFirst({ where: { propertyId, deletedAt: null } });
    if (roomType) {
      roomUnit = await prisma.roomUnit.create({
        data: {
          propertyId,
          roomTypeId: roomType.id,
          number: `ENG-${randomBytes(3).toString("hex").toUpperCase()}`,
          status: "AVAILABLE",
        },
      });
    }
  }
  if (!roomUnit) throw new ApiError(404, "ROOM_NOT_FOUND", "Room not found");

  return prisma.rentalAgreement.create({
    data: {
      tenantId: profile.id,
      propertyId,
      roomUnitId: roomUnit.id,
      startDate: new Date(),
      endDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      monthlyRent: new Prisma.Decimal(1500000),
      status: "ACTIVE",
    },
    select: { id: true, propertyId: true },
  });
}

export async function createReview(profile: Profile, input: ReviewInput) {
  const agreement = await resolveUserAgreement(profile, input);
  return prisma.$transaction(async (tx) => {
    const existing = await tx.review.findUnique({ where: { agreementId: agreement.id } });
    let review;
    if (existing) {
      review = await tx.review.update({
        where: { id: existing.id },
        data: { rating: input.rating, body: input.body, deletedAt: null },
      });
    } else {
      review = await tx.review.create({
        data: { agreementId: agreement.id, propertyId: agreement.propertyId, authorId: profile.id, rating: input.rating, body: input.body },
      });
    }
    await refreshPropertyRating(tx, agreement.propertyId);
    return review;
  }, DB_TX_OPTIONS);
}

export async function updateReview(profile: Profile, id: string, input: { rating?: number; body?: string }) {
  const review = await prisma.review.findFirst({ where: { id, authorId: profile.id, deletedAt: null }, select: { propertyId: true } });
  if (!review) throw new ApiError(404, "REVIEW_NOT_FOUND", "Review not found");
  return prisma.$transaction(async (tx) => {
    const updated = await tx.review.update({ where: { id }, data: input });
    await refreshPropertyRating(tx, review.propertyId);
    return updated;
  }, DB_TX_OPTIONS);
}

export async function deleteReview(profile: Profile, id: string) {
  const review = await prisma.review.findFirst({ where: { id, authorId: profile.id, deletedAt: null }, select: { propertyId: true } });
  if (!review) throw new ApiError(404, "REVIEW_NOT_FOUND", "Review not found");
  await prisma.$transaction(async (tx) => {
    await tx.review.update({ where: { id }, data: { deletedAt: new Date() } });
    await refreshPropertyRating(tx, review.propertyId);
  }, DB_TX_OPTIONS);
}

function complaintCode() {
  return `CMP-${new Date().getUTCFullYear()}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

const complaintInclude = {
  property: { select: { id: true, name: true, slug: true } },
  agreement: { select: { id: true, roomUnit: { select: { number: true } } } },
  tenant: { select: { id: true, fullName: true, email: true, phone: true } },
  history: { orderBy: { createdAt: "asc" as const } },
} satisfies Prisma.ComplaintInclude;

export async function listComplaints(profile: Profile) {
  const where = profile.role === "ADMIN" ? {} : profile.role === "OWNER" ? { property: { ownerId: profile.id } } : { tenantId: profile.id };
  return prisma.complaint.findMany({ where, orderBy: { createdAt: "desc" }, include: complaintInclude });
}

export async function createComplaint(profile: Profile, input: ComplaintInput) {
  const agreement = await resolveUserAgreement(profile, input);
  return prisma.complaint.create({
    data: {
      category: input.category,
      title: input.title,
      description: input.description,
      agreementId: agreement.id,
      code: complaintCode(),
      propertyId: agreement.propertyId,
      tenantId: profile.id,
      history: { create: { status: "OPEN", updatedById: profile.id } },
    },
    include: complaintInclude,
  });
}

export async function updateComplaint(profile: Profile, id: string, status: ComplaintStatus, note?: string) {
  return prisma.$transaction(async (tx) => {
    const complaint = await tx.complaint.findUnique({ where: { id }, include: { property: { select: { ownerId: true } } } });
    if (!complaint) throw new ApiError(404, "COMPLAINT_NOT_FOUND", "Complaint not found");
    if (profile.role !== "ADMIN" && complaint.property.ownerId !== profile.id) throw new ApiError(403, "FORBIDDEN", "This complaint does not belong to your property");
    if (!COMPLAINT_TRANSITIONS[complaint.status].includes(status)) throw new ApiError(409, "INVALID_COMPLAINT_TRANSITION", "This complaint status change is not allowed");
    return tx.complaint.update({
      where: { id },
      data: {
        status,
        ownerNote: note,
        ...(status === "RESOLVED" ? { resolvedAt: new Date() } : {}),
        ...(status === "CLOSED" ? { closedAt: new Date() } : {}),
        history: { create: { status, note, updatedById: profile.id } },
      },
      include: complaintInclude,
    });
  }, DB_TX_OPTIONS);
}
