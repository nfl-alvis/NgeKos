-- AlterTable: payments (Mamikos-style transparent service fee persistence)
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "base_amount" DECIMAL(14,0);
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "fee_rate_bps" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "fee_amount" DECIMAL(14,0) NOT NULL DEFAULT 0;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "net_amount" DECIMAL(14,0);

-- Backfill legacy pre-service-fee records honestly (fee_amount = 0, base/net = amount)
UPDATE "payments"
SET
  "base_amount" = COALESCE("base_amount", "amount"),
  "net_amount" = COALESCE("net_amount", "amount")
WHERE "base_amount" IS NULL OR "net_amount" IS NULL;
