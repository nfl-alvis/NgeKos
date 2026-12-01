import "server-only";
import { Prisma, type Profile } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DB_TX_OPTIONS } from "@/server/db-tx";
import { ApiError } from "@/server/http";
import { propertyIdentifierWhere } from "@/server/properties";
import { z } from "zod";
import type { roomTypeCreateSchema, roomUnitCreateSchema } from "@/server/validation";

type RoomTypeInput = z.infer<typeof roomTypeCreateSchema>;
type RoomUnitInput = z.infer<typeof roomUnitCreateSchema>;

async function ownedProperty(profile: Profile, propertyId: string) {
  const whereIdentifier = propertyIdentifierWhere(propertyId);
  const property = await prisma.property.findFirst({
    where: {
      ...whereIdentifier,
      deletedAt: null,
    },
    select: { id: true, ownerId: true },
  });
  if (!property) throw new ApiError(404, "PROPERTY_NOT_FOUND", "Property not found");
  if (profile.role !== "ADMIN" && property.ownerId !== profile.id) {
    throw new ApiError(403, "FORBIDDEN", "You do not own this property");
  }
  return property;
}

export async function listRoomUnits(profile: Profile, propertyId: string) {
  const prop = await ownedProperty(profile, propertyId);
  return prisma.roomUnit.findMany({
    where: { propertyId: prop.id, deletedAt: null },
    include: {
      roomType: {
        select: { id: true, name: true, pricePerMonth: true, sizeM2: true },
      },
    },
    orderBy: { number: "asc" },
  });
}

async function refreshMinPrice(tx: Prisma.TransactionClient, propertyId: string) {
  const aggregate = await tx.roomType.aggregate({ where: { propertyId, deletedAt: null }, _min: { pricePerMonth: true } });
  await tx.property.update({ where: { id: propertyId }, data: { minMonthlyPrice: aggregate._min.pricePerMonth ?? new Prisma.Decimal(0) } });
}

export async function createRoomType(profile: Profile, propertyId: string, input: RoomTypeInput) {
  const prop = await ownedProperty(profile, propertyId);
  const normalizedName = input.name.trim();

  const existingActive = await prisma.roomType.findFirst({
    where: { propertyId: prop.id, name: normalizedName, deletedAt: null },
    select: { id: true },
  });
  if (existingActive) {
    throw new ApiError(409, "ROOM_TYPE_EXISTS", `Tipe kamar "${normalizedName}" sudah ada di properti ini`);
  }

  const staleDeleted = await prisma.roomType.findMany({
    where: { propertyId: prop.id, name: normalizedName, deletedAt: { not: null } },
    select: { id: true, name: true },
  });
  if (Array.isArray(staleDeleted)) {
    for (const stale of staleDeleted) {
      await prisma.roomType.update({
        where: { id: stale.id },
        data: { name: `${stale.name}__deleted_${Date.now()}` },
      });
    }
  }

  return prisma.$transaction(async (tx) => {
    const { facilities, ...rest } = input;
    const desc =
      input.description ??
      (facilities && facilities.length > 0
        ? JSON.stringify({ facilities })
        : null);
    const roomType = await tx.roomType.create({
      data: {
        ...rest,
        name: normalizedName,
        description: desc,
        propertyId: prop.id,
        pricePerMonth: new Prisma.Decimal(input.pricePerMonth),
        sizeM2: input.sizeM2 ? new Prisma.Decimal(input.sizeM2) : undefined,
      },
    });
    await refreshMinPrice(tx, prop.id);
    return {
      ...roomType,
      pricePerMonth: Number(roomType.pricePerMonth),
      sizeM2: roomType.sizeM2 ? Number(roomType.sizeM2) : null,
      facilities: facilities ?? [],
    };
  }, DB_TX_OPTIONS);
}

export async function createRoomUnit(profile: Profile, propertyId: string, input: RoomUnitInput) {
  const prop = await ownedProperty(profile, propertyId);
  const isUuid = z.string().uuid().safeParse(input.roomTypeId).success;
  if (!isUuid) {
    throw new ApiError(422, "ROOM_TYPE_MISMATCH", "This room type is not available on this property");
  }
  const roomType = await prisma.roomType.findFirst({
    where: { id: input.roomTypeId, propertyId: prop.id, deletedAt: null },
    select: { id: true },
  });
  if (!roomType) throw new ApiError(422, "ROOM_TYPE_MISMATCH", "This room type is not available on this property");

  const normalizedNumber = input.number.trim();

  const existingActive = await prisma.roomUnit.findFirst({
    where: { propertyId: prop.id, number: normalizedNumber, deletedAt: null },
    select: { id: true },
  });
  if (existingActive) {
    throw new ApiError(409, "ROOM_UNIT_EXISTS", `Nomor kamar "${normalizedNumber}" sudah ada di properti ini`);
  }

  const staleDeleted = await prisma.roomUnit.findMany({
    where: { propertyId: prop.id, number: normalizedNumber, deletedAt: { not: null } },
    select: { id: true, number: true },
  });
  if (Array.isArray(staleDeleted)) {
    for (const stale of staleDeleted) {
      await prisma.roomUnit.update({
        where: { id: stale.id },
        data: { number: `${stale.number}__deleted_${Date.now()}` },
      });
    }
  }

  return prisma.roomUnit.create({
    data: {
      ...input,
      number: normalizedNumber,
      propertyId: prop.id,
    },
  });
}

export async function updateRoomUnitStatus(profile: Profile, propertyId: string, roomId: string, status: "AVAILABLE" | "MAINTENANCE" | "OCCUPIED") {
  const prop = await ownedProperty(profile, propertyId);
  const unit = await prisma.roomUnit.findFirst({ where: { id: roomId, propertyId: prop.id, deletedAt: null } });
  if (!unit) throw new ApiError(404, "ROOM_NOT_FOUND", "Room not found");
  if (unit.status === "RESERVED") throw new ApiError(409, "ROOM_IN_USE", "A reserved room's status cannot be changed manually");
  return prisma.roomUnit.update({ where: { id: roomId }, data: { status } });
}

export async function deleteRoomUnit(profile: Profile, propertyId: string, roomId: string) {
  const prop = await ownedProperty(profile, propertyId);
  const unit = await prisma.roomUnit.findFirst({ where: { id: roomId, propertyId: prop.id, deletedAt: null } });
  if (!unit) throw new ApiError(404, "ROOM_NOT_FOUND", "Room not found");
  if (unit.status === "RESERVED" || unit.status === "OCCUPIED") {
    throw new ApiError(409, "ROOM_IN_USE", "The room is reserved or occupied and cannot be deleted");
  }
  const archivedNumber = `${unit.number}__deleted_${Date.now()}`;
  await prisma.roomUnit.update({
    where: { id: roomId },
    data: { deletedAt: new Date(), number: archivedNumber },
  });
  return { success: true, id: roomId };
}

export async function deleteRoomType(profile: Profile, propertyId: string, roomTypeId: string) {
  const prop = await ownedProperty(profile, propertyId);
  const existing = await prisma.roomType.findFirst({
    where: { id: roomTypeId, propertyId: prop.id, deletedAt: null },
  });
  if (!existing) throw new ApiError(404, "ROOM_TYPE_NOT_FOUND", "Room type not found");

  const [activeUnits, activeBookings] = await Promise.all([
    prisma.roomUnit.count({ where: { roomTypeId, deletedAt: null } }),
    prisma.booking.count({ where: { roomTypeId, status: { in: ["PENDING", "APPROVED_AWAITING_PAYMENT", "ACTIVE"] } } }),
  ]);
  if (activeBookings > 0) {
    throw new ApiError(409, "ROOM_TYPE_IN_USE", "This room type still has active bookings and cannot be deleted");
  }
  if (activeUnits > 0) {
    throw new ApiError(409, "ROOM_TYPE_IN_USE", `Tipe kamar masih memiliki ${activeUnits} unit kamar. Hapus unit kamarnya terlebih dahulu.`);
  }

  return prisma.$transaction(async (tx) => {
    const archivedName = `${existing.name}__deleted_${Date.now()}`;
    await tx.roomType.update({
      where: { id: roomTypeId },
      data: { deletedAt: new Date(), name: archivedName },
    });
    await refreshMinPrice(tx, prop.id);
    return { success: true, id: roomTypeId };
  }, DB_TX_OPTIONS);
}

export async function updateRoomType(
  profile: Profile,
  propertyId: string,
  roomTypeId: string,
  input: Partial<RoomTypeInput>
) {
  const prop = await ownedProperty(profile, propertyId);
  const existing = await prisma.roomType.findFirst({
    where: { id: roomTypeId, propertyId: prop.id, deletedAt: null },
  });
  if (!existing) throw new ApiError(404, "ROOM_TYPE_NOT_FOUND", "Room type not found");

  const { facilities, ...rest } = input;
  let newDescription = input.description;
  if (facilities !== undefined) {
    let currentNote: string | undefined;
    if (existing.description) {
      try {
        const parsed = JSON.parse(existing.description);
        currentNote = parsed.note;
      } catch {
        currentNote = existing.description;
      }
    }
    newDescription = JSON.stringify({
      facilities,
      ...(currentNote ? { note: currentNote } : {}),
      ...(input.description ? { note: input.description } : {}),
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.roomType.update({
      where: { id: roomTypeId },
      data: {
        ...(rest.name ? { name: rest.name } : {}),
        ...(newDescription !== undefined ? { description: newDescription } : {}),
        ...(rest.pricePerMonth !== undefined ? { pricePerMonth: new Prisma.Decimal(rest.pricePerMonth) } : {}),
        ...(rest.sizeM2 !== undefined ? { sizeM2: rest.sizeM2 ? new Prisma.Decimal(rest.sizeM2) : null } : {}),
        ...(rest.capacity !== undefined ? { capacity: rest.capacity } : {}),
      },
    });
    if (input.pricePerMonth) {
      await refreshMinPrice(tx, prop.id);
    }
    return {
      ...updated,
      pricePerMonth: Number(updated.pricePerMonth),
      sizeM2: updated.sizeM2 ? Number(updated.sizeM2) : null,
      facilities: facilities ?? undefined,
    };
  }, DB_TX_OPTIONS);
}
