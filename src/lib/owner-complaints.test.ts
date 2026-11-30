import { describe, expect, it } from "vitest";
import {
  computeComplaintSummary,
  filterOwnerComplaints,
  getAllowedComplaintTransitions,
  type OwnerComplaintItem,
} from "./owner-complaints";

const SAMPLE_COMPLAINTS: OwnerComplaintItem[] = [
  {
    id: "cmp-1",
    code: "CMP-2026-AAA111",
    category: "FACILITY",
    title: "AC Kamar Bocor",
    description: "Air menetes dari unit indoor sejak semalam.",
    status: "OPEN",
    createdAt: "2026-11-28T10:00:00.000Z",
    updatedAt: "2026-11-28T10:00:00.000Z",
    property: { id: "p-1", name: "Kos Melati Indah", slug: "kos-melati" },
    agreement: { id: "agr-1", roomUnit: { number: "A-101" } },
    tenant: { id: "t-1", fullName: "Budi Santoso", phone: "08123456789" },
  },
  {
    id: "cmp-2",
    code: "CMP-2026-BBB222",
    category: "CLEANLINESS",
    title: "Lampu Koridor Mati",
    description: "Lampu depan tangga lantai 2 padam.",
    status: "IN_PROGRESS",
    ownerNote: "Teknisi sedang beli bohlam pengganti.",
    createdAt: "2026-11-27T08:00:00.000Z",
    updatedAt: "2026-11-27T12:00:00.000Z",
    property: { id: "p-2", name: "Kos Anggrek", slug: "kos-anggrek" },
    agreement: { id: "agr-2", roomUnit: { number: "B-202" } },
    tenant: { id: "t-2", fullName: "Siti Aminah", phone: "08987654321" },
  },
  {
    id: "cmp-3",
    code: "CMP-2026-CCC333",
    category: "SECURITY",
    title: "Kunci Gerbang Seret",
    description: "Gembok pagar depan macet saat dikunci malam.",
    status: "RESOLVED",
    ownerNote: "Sudah dilumasi dan diganti silindernya.",
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-22T15:00:00.000Z",
    resolvedAt: "2026-11-22T15:00:00.000Z",
    property: { id: "p-1", name: "Kos Melati Indah", slug: "kos-melati" },
    agreement: { id: "agr-3", roomUnit: { number: "A-102" } },
    tenant: { id: "t-3", fullName: "Rizky Pratama", phone: null },
  },
];

describe("owner-complaints domain logic", () => {
  it("enforces valid backend complaint state transitions", () => {
    expect(getAllowedComplaintTransitions("OPEN")).toEqual(["ACKNOWLEDGED", "CLOSED"]);
    expect(getAllowedComplaintTransitions("ACKNOWLEDGED")).toEqual(["IN_PROGRESS", "CLOSED"]);
    expect(getAllowedComplaintTransitions("IN_PROGRESS")).toEqual(["RESOLVED", "CLOSED"]);
    expect(getAllowedComplaintTransitions("RESOLVED")).toEqual(["CLOSED", "IN_PROGRESS"]);
    expect(getAllowedComplaintTransitions("CLOSED")).toEqual([]);
  });

  it("computes summary bucket counts accurately", () => {
    expect(computeComplaintSummary(SAMPLE_COMPLAINTS)).toEqual({
      total: 3,
      open: 1,
      processing: 1,
      resolved: 1,
    });
  });

  it("filters by status bucket and searches across tenant, room, property, and code", () => {
    expect(filterOwnerComplaints(SAMPLE_COMPLAINTS, "open", "").map((c) => c.id)).toEqual(["cmp-1"]);
    expect(filterOwnerComplaints(SAMPLE_COMPLAINTS, "processing", "").map((c) => c.id)).toEqual(["cmp-2"]);
    expect(filterOwnerComplaints(SAMPLE_COMPLAINTS, "resolved", "").map((c) => c.id)).toEqual(["cmp-3"]);
    expect(filterOwnerComplaints(SAMPLE_COMPLAINTS, "all", "B-202").map((c) => c.id)).toEqual(["cmp-2"]);
    expect(filterOwnerComplaints(SAMPLE_COMPLAINTS, "all", "budi").map((c) => c.id)).toEqual(["cmp-1"]);
    expect(filterOwnerComplaints(SAMPLE_COMPLAINTS, "all", "CCC333").map((c) => c.id)).toEqual(["cmp-3"]);
  });
});
