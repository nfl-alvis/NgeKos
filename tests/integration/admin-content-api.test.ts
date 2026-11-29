import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@prisma/client";

const { mockPrisma, mockRequireUser, mockRecordAuditLog } = vi.hoisted(() => ({
  mockPrisma: {
    property: { findMany: vi.fn() },
    popularCity: { findMany: vi.fn(), upsert: vi.fn() },
    faqEntry: { findMany: vi.fn(), create: vi.fn() },
  },
  mockRequireUser: vi.fn(),
  mockRecordAuditLog: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("@/server/auth", () => ({ requireUser: mockRequireUser }));
vi.mock("@/server/audit-service", () => ({ recordAuditLog: mockRecordAuditLog }));

import { GET, PATCH } from "@/app/api/admin/content/route";

describe("/api/admin/content: DB-backed cities & FAQ metadata", () => {
  const adminProfile = {
    id: "admin-1",
    role: "ADMIN",
    email: "admin@ngekost.id",
    fullName: "Admin",
  } as Profile;

  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireUser.mockResolvedValue({ profile: adminProfile });
  });

  it("GET aggregates verified properties by city and merges PopularCity active flags from DB", async () => {
    mockPrisma.property.findMany.mockResolvedValue([
      {
        city: "Malang",
        _count: { roomUnits: 12 },
      },
      {
        city: "Malang",
        _count: { roomUnits: 8 },
      },
      {
        city: "Bandung",
        _count: { roomUnits: 5 },
      },
    ]);
    mockPrisma.popularCity.findMany.mockResolvedValue([
      { id: "c-bdg", slug: "bandung", name: "Bandung", active: false },
    ]);
    mockPrisma.faqEntry.findMany.mockResolvedValue([
      {
        id: "f-1",
        category: "booking",
        questionId: "Bagaimana cara booking?",
        questionEn: "How to book?",
        active: true,
        updatedAt: new Date("2026-11-28T00:00:00Z"),
      },
    ]);

    const res = await GET(new Request("http://localhost:3000/api/admin/content"));
    expect(res.status).toBe(200);
    const json = await res.json();

    expect(json.data.cities).toEqual([
      {
        name: "Malang",
        slug: "malang",
        propertyCount: 2,
        roomCount: 20,
        status: "tayang",
      },
      {
        name: "Bandung",
        slug: "bandung",
        propertyCount: 1,
        roomCount: 5,
        status: "disembunyikan",
      },
    ]);
    expect(json.data.faqGroups).toHaveLength(1);
    expect(json.data.faqGroups[0]).toMatchObject({
      key: "booking",
      itemCount: 1,
    });
  });

  it("PATCH persists PopularCity visibility toggle in DB and writes audit log", async () => {
    mockPrisma.popularCity.upsert.mockResolvedValue({
      id: "c-mlg",
      slug: "malang",
      name: "Malang",
      active: false,
    });
    mockRecordAuditLog.mockResolvedValue({});

    const req = new Request("http://localhost:3000/api/admin/content", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:3000",
      },
      body: JSON.stringify({ city: "Malang", active: false }),
    });

    const res = await PATCH(req);
    expect(res.status).toBe(200);
    expect(mockPrisma.popularCity.upsert).toHaveBeenCalledWith({
      where: { slug: "malang" },
      update: { active: false, name: "Malang" },
      create: { slug: "malang", name: "Malang", active: false },
    });
    expect(mockRecordAuditLog).toHaveBeenCalled();
  });
});
