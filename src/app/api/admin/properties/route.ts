import { requireUser } from "@/server/auth";
import { env } from "@/lib/env";
import { prisma } from "@/lib/prisma";
import { successResponse, withApi } from "@/server/http";

export const maxDuration = 60;

function resolveStorageUrl(path: string) {
  if (!path) return "";
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("/") ||
    path.startsWith("blob:") ||
    path.startsWith("data:")
  ) {
    return path;
  }
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET}/${encoded}`;
}

export const GET = withApi(async () => {
  await requireUser(["ADMIN"]);

  const [properties, deleteLogs] = await Promise.all([
    prisma.property.findMany({
      orderBy: [{ deletedAt: "asc" }, { updatedAt: "desc" }],
      take: 250,
      include: {
        owner: {
          select: { id: true, fullName: true, email: true, phone: true },
        },
        images: {
          orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }],
        },
        facilities: {
          include: {
            facility: { select: { key: true, nameId: true, nameEn: true } },
          },
        },
        roomTypes: {
          where: { deletedAt: null },
          orderBy: { pricePerMonth: "asc" },
          include: {
            units: {
              where: { deletedAt: null },
              select: { id: true, number: true, floor: true, status: true },
            },
          },
        },
        _count: {
          select: {
            agreements: { where: { status: "ACTIVE" } },
          },
        },
      },
    }),
    prisma.auditLog.findMany({
      where: { entityType: "PROPERTY", action: "property.delete" },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { entityId: true, metadata: true, createdAt: true },
    }),
  ]);

  const deleteReasonById = new Map<string, string>();
  for (const log of deleteLogs) {
    if (!log.entityId || deleteReasonById.has(log.entityId)) continue;
    const meta = log.metadata as Record<string, unknown> | null;
    const reason = typeof meta?.reason === "string" ? meta.reason : undefined;
    if (reason) deleteReasonById.set(log.entityId, reason);
  }

  const items = properties.map((p) => {
    const roomTypes = p.roomTypes.map((rt) => {
      const total = rt.units.length;
      const available = rt.units.filter((u) => u.status === "AVAILABLE").length;
      const occupied = rt.units.filter((u) => u.status === "OCCUPIED").length;
      const reserved = rt.units.filter((u) => u.status === "RESERVED").length;
      const maintenance = rt.units.filter((u) => u.status === "MAINTENANCE").length;
      return {
        id: rt.id,
        name: rt.name,
        pricePerMonth: Number(rt.pricePerMonth),
        sizeM2: rt.sizeM2 === null ? null : Number(rt.sizeM2),
        capacity: rt.capacity,
        total,
        available,
        occupied,
        reserved,
        maintenance,
      };
    });

    const totalRooms = roomTypes.reduce((sum, rt) => sum + rt.total, 0);
    const availableRooms = roomTypes.reduce((sum, rt) => sum + rt.available, 0);
    const occupiedRooms = roomTypes.reduce((sum, rt) => sum + rt.occupied, 0);

    return {
      id: p.id,
      slug: p.slug,
      name: p.name,
      city: p.city,
      district: p.district,
      address: p.address,
      gender: p.gender,
      status: p.status,
      rejectionNote: p.rejectionNote,
      depositAmount: p.depositAmount === null ? null : Number(p.depositAmount),
      minPrice: Number(p.minMonthlyPrice),
      distanceToCampusM: p.distanceToCampusM,
      rating: Number(p.averageRating),
      reviewCount: p.reviewCount,
      updatedAt: p.updatedAt,
      deletedAt: p.deletedAt,
      deleteReason: p.deletedAt ? deleteReasonById.get(p.id) ?? null : null,
      activeAgreements: p._count.agreements,
      totalRooms,
      availableRooms,
      occupiedRooms,
      owner: p.owner,
      images: p.images.map((img) => ({
        id: img.id,
        url: resolveStorageUrl(img.storagePath),
        isCover: img.isCover,
      })),
      facilities: p.facilities.map(({ facility }) => ({
        key: facility.key,
        nameId: facility.nameId,
        nameEn: facility.nameEn,
      })),
      roomTypes,
    };
  });

  return successResponse(items);
});
