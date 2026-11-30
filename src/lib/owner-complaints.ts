export type OwnerComplaintStatus =
  | "OPEN"
  | "ACKNOWLEDGED"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "CLOSED";

export type OwnerComplaintCategory =
  | "FACILITY"
  | "CLEANLINESS"
  | "SECURITY"
  | "PAYMENT"
  | "OTHER";

export type OwnerComplaintFilter = "all" | "open" | "processing" | "resolved";

export interface OwnerComplaintHistoryEntry {
  id?: string;
  status: OwnerComplaintStatus;
  note?: string | null;
  createdAt: string;
}

export interface OwnerComplaintItem {
  id: string;
  code: string;
  category: OwnerComplaintCategory;
  title: string;
  description: string;
  status: OwnerComplaintStatus;
  ownerNote?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  property?: { id: string; name: string; slug: string } | null;
  agreement?: { id: string; roomUnit?: { number?: string | null } | null } | null;
  tenant?: {
    id: string;
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
  } | null;
  history?: OwnerComplaintHistoryEntry[];
}

export interface OwnerComplaintSummary {
  total: number;
  open: number;
  processing: number;
  resolved: number;
}

export const COMPLAINT_TRANSITIONS: Record<OwnerComplaintStatus, readonly OwnerComplaintStatus[]> = {
  OPEN: ["ACKNOWLEDGED", "CLOSED"],
  ACKNOWLEDGED: ["IN_PROGRESS", "CLOSED"],
  IN_PROGRESS: ["RESOLVED", "CLOSED"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"],
  CLOSED: [],
};

/** Returns backend-permitted next statuses from the given complaint state. */
export function getAllowedComplaintTransitions(
  current: OwnerComplaintStatus
): readonly OwnerComplaintStatus[] {
  return COMPLAINT_TRANSITIONS[current] ?? [];
}

/** Computes counts per operational bucket across all owner property complaints. */
export function computeComplaintSummary(items: OwnerComplaintItem[]): OwnerComplaintSummary {
  let open = 0;
  let processing = 0;
  let resolved = 0;

  for (const item of items) {
    if (item.status === "OPEN") open++;
    else if (item.status === "ACKNOWLEDGED" || item.status === "IN_PROGRESS") processing++;
    else if (item.status === "RESOLVED" || item.status === "CLOSED") resolved++;
  }

  return { total: items.length, open, processing, resolved };
}

/** Filters complaints by bucket and searches across code, title, description, room, property, and tenant. */
export function filterOwnerComplaints(
  items: OwnerComplaintItem[],
  filter: OwnerComplaintFilter,
  searchQuery: string
): OwnerComplaintItem[] {
  const q = searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (filter === "open" && item.status !== "OPEN") return false;
    if (filter === "processing" && item.status !== "ACKNOWLEDGED" && item.status !== "IN_PROGRESS") {
      return false;
    }
    if (filter === "resolved" && item.status !== "RESOLVED" && item.status !== "CLOSED") {
      return false;
    }
    if (!q) return true;

    return [
      item.code,
      item.title,
      item.description,
      item.property?.name,
      item.agreement?.roomUnit?.number,
      item.tenant?.fullName,
      item.tenant?.email,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q);
  });
}

export async function fetchOwnerComplaints(signal?: AbortSignal): Promise<OwnerComplaintItem[]> {
  const res = await fetch("/api/complaints", { signal });
  if (!res.ok) {
    throw new Error("Gagal memuat daftar keluhan & maintenance.");
  }
  const json = await res.json();
  return Array.isArray(json?.data) ? (json.data as OwnerComplaintItem[]) : [];
}

export async function updateOwnerComplaintStatus(
  id: string,
  status: OwnerComplaintStatus,
  note?: string
): Promise<OwnerComplaintItem> {
  const res = await fetch(`/api/complaints/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      status,
      ...(note?.trim() ? { note: note.trim() } : {}),
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || json?.message || "Gagal memperbarui status keluhan.");
  }
  return json.data as OwnerComplaintItem;
}
