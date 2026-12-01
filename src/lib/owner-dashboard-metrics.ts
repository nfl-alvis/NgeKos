export type OwnerRevenueRange = "weekly" | "monthly" | "yearly";

export interface OwnerStarRow {
  star: number;
  count: number;
  pct: number;
}

export interface OwnerInvoiceLike {
  status?: string | null;
  amount?: unknown;
  amountSnapshot?: unknown;
  paidAt?: string | Date | null;
  dueDate?: string | Date | null;
  createdAt?: string | Date | null;
}

export interface OwnerPropertyRoomLike {
  roomTypes?: Array<{
    total?: number;
    available?: number;
    units?: Array<{ status?: string | null }>;
  }>;
}

export function computeOwnerStarDistribution(
  reviews: Array<{ rating?: number | null }>
): OwnerStarRow[] {
  const counts = new Map<number, number>([
    [5, 0],
    [4, 0],
    [3, 0],
    [2, 0],
    [1, 0],
  ]);

  let total = 0;
  for (const r of reviews) {
    const rounded = Math.round(Number(r.rating ?? 0));
    if (rounded >= 1 && rounded <= 5) {
      counts.set(rounded, (counts.get(rounded) ?? 0) + 1);
      total += 1;
    }
  }

  return [5, 4, 3, 2, 1].map((star) => {
    const count = counts.get(star) ?? 0;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return { star, count, pct };
  });
}

function toInvoicePaidDate(inv: OwnerInvoiceLike): Date | null {
  const raw = inv.paidAt || inv.dueDate || inv.createdAt;
  if (!raw) return null;
  const d = raw instanceof Date ? raw : new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function invoiceAmountValue(inv: OwnerInvoiceLike): number {
  return Math.max(0, Number(inv.amount ?? inv.amountSnapshot ?? 0) || 0);
}

export function computeOwnerChartData(
  invoices: OwnerInvoiceLike[],
  range: OwnerRevenueRange,
  labels: string[],
  now = new Date()
): Array<{ label: string; value: number }> {
  const paidInvoices = invoices.filter(
    (inv) => String(inv.status || "").toUpperCase() === "PAID"
  );
  const currentYear = now.getUTCFullYear();

  const weekStartMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() - 6
  );
  const weekEndMs = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1
  );

  return labels.map((label, i) => {
    let sum = 0;

    for (const inv of paidInvoices) {
      const d = toInvoicePaidDate(inv);
      if (!d) continue;

      if (range === "monthly") {
        if (d.getUTCFullYear() === currentYear && d.getUTCMonth() === i) {
          sum += invoiceAmountValue(inv);
        }
      } else if (range === "weekly") {
        const ms = d.getTime();
        if (ms >= weekStartMs && ms < weekEndMs) {
          const monFirstIndex = (d.getUTCDay() + 6) % 7;
          if (monFirstIndex === i) {
            sum += invoiceAmountValue(inv);
          }
        }
      } else if (range === "yearly") {
        const yearNum = Number(label);
        if (Number.isFinite(yearNum) && d.getUTCFullYear() === yearNum) {
          sum += invoiceAmountValue(inv);
        }
      }
    }

    const valInMillions = Math.round((sum / 1_000_000) * 10) / 10;
    return { label, value: valInMillions };
  });
}

export function computeOwnerKpiSparks(
  invoices: OwnerInvoiceLike[],
  bookings: Array<{ status?: string | null; createdAt?: string | null }>,
  currentOccupancyPct: number,
  now = new Date()
) {
  const revenue: number[] = [];
  const bookingsSeries: number[] = [];
  const arrears: number[] = [];
  const occupancy: number[] = [];

  for (let offset = 7; offset >= 0; offset -= 1) {
    const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const y = slot.getUTCFullYear();
    const m = slot.getUTCMonth();

    let revMonth = 0;
    let arrearsMonth = 0;
    for (const inv of invoices) {
      const d = toInvoicePaidDate(inv);
      if (!d || d.getUTCFullYear() !== y || d.getUTCMonth() !== m) continue;
      if (String(inv.status || "").toUpperCase() === "PAID") {
        revMonth += invoiceAmountValue(inv);
      } else if (String(inv.status || "").toUpperCase() !== "CANCELLED") {
        arrearsMonth += invoiceAmountValue(inv);
      }
    }

    let bookingMonth = 0;
    for (const b of bookings) {
      if (!b.createdAt) continue;
      const bd = new Date(b.createdAt);
      if (Number.isNaN(bd.getTime())) continue;
      if (bd.getUTCFullYear() === y && bd.getUTCMonth() === m) {
        bookingMonth += 1;
      }
    }

    revenue.push(Math.round((revMonth / 1_000_000) * 10) / 10);
    arrears.push(Math.round((arrearsMonth / 1_000_000) * 10) / 10);
    bookingsSeries.push(bookingMonth);
    occupancy.push(offset === 0 ? currentOccupancyPct : 0);
  }

  return {
    revenue,
    bookings: bookingsSeries,
    arrears,
    occupancy,
  };
}

export function summarizeOwnerRoomStatuses(property?: OwnerPropertyRoomLike | null) {
  let occupied = 0;
  let available = 0;
  let reserved = 0;
  let repair = 0;
  let total = 0;

  if (property?.roomTypes) {
    for (const rt of property.roomTypes) {
      if (Array.isArray(rt.units) && rt.units.length > 0) {
        for (const unit of rt.units) {
          total += 1;
          const st = String(unit.status || "").toUpperCase();
          if (st === "OCCUPIED") occupied += 1;
          else if (st === "RESERVED") reserved += 1;
          else if (st === "MAINTENANCE") repair += 1;
          else available += 1;
        }
      } else {
        const rtTotal = Math.max(0, Number(rt.total || 0));
        const rtAvail = Math.min(rtTotal, Math.max(0, Number(rt.available || 0)));
        total += rtTotal;
        available += rtAvail;
        occupied += Math.max(0, rtTotal - rtAvail);
      }
    }
  }

  const occupancyPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
  return { occupied, available, reserved, repair, total, occupancyPct };
}

/** Aggregates real unit-level room occupancy across an owner's entire property portfolio. */
export function summarizePortfolioOccupancy(properties: OwnerPropertyRoomLike[]) {
  let occupied = 0;
  let available = 0;
  let reserved = 0;
  let repair = 0;
  let total = 0;

  for (const prop of properties) {
    const s = summarizeOwnerRoomStatuses(prop);
    occupied += s.occupied;
    available += s.available;
    reserved += s.reserved;
    repair += s.repair;
    total += s.total;
  }

  const occupancyPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
  return { occupied, available, reserved, repair, total, occupancyPct };
}

/** Returns true for active invoices still awaiting tenant payment (excludes PAID and CANCELLED). */
export function isActiveUnpaidInvoice(inv: { status?: string | null }): boolean {
  const st = String(inv.status || "").toUpperCase();
  return st !== "PAID" && st !== "CANCELLED";
}

/** Computes exact IDR revenue totals, paid invoice count, and period-over-period delta for the selected range. */
export function computeRevenuePeriodSummary(
  invoices: OwnerInvoiceLike[],
  range: OwnerRevenueRange,
  now = new Date()
): { totalIdr: number; paidCount: number; deltaPct: number | null } {
  const paidInvoices = invoices.filter(
    (inv) => String(inv.status || "").toUpperCase() === "PAID"
  );
  const currentYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth();

  const weekStartMs = Date.UTC(currentYear, currentMonth, now.getUTCDate() - 6);
  const weekEndMs = Date.UTC(currentYear, currentMonth, now.getUTCDate() + 1);
  const prevWeekStartMs = weekStartMs - 7 * 86_400_000;

  let totalIdr = 0;
  let paidCount = 0;
  let currentBucket = 0;
  let previousBucket = 0;

  for (const inv of paidInvoices) {
    const d = toInvoicePaidDate(inv);
    if (!d) continue;
    const amt = invoiceAmountValue(inv);

    if (range === "monthly") {
      if (d.getUTCFullYear() === currentYear) {
        totalIdr += amt;
        paidCount += 1;
        if (d.getUTCMonth() === currentMonth) currentBucket += amt;
        else if (d.getUTCMonth() === currentMonth - 1) previousBucket += amt;
      }
    } else if (range === "weekly") {
      const ms = d.getTime();
      if (ms >= weekStartMs && ms < weekEndMs) {
        totalIdr += amt;
        paidCount += 1;
        currentBucket += amt;
      } else if (ms >= prevWeekStartMs && ms < weekStartMs) {
        previousBucket += amt;
      }
    } else {
      totalIdr += amt;
      paidCount += 1;
      if (d.getUTCFullYear() === currentYear) currentBucket += amt;
      else if (d.getUTCFullYear() === currentYear - 1) previousBucket += amt;
    }
  }

  const deltaPct =
    currentBucket > 0 && previousBucket > 0
      ? Math.round(((currentBucket - previousBucket) / previousBucket) * 100)
      : null;

  return { totalIdr, paidCount, deltaPct };
}
