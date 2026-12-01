import "server-only";

/** Shared interactive Prisma transaction options tuned for remote PgBouncer latency. */
export const DB_TX_OPTIONS = {
  maxWait: 10_000,
  timeout: 20_000,
} as const;
