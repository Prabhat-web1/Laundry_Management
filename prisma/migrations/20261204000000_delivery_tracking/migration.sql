
ALTER TABLE "LaundryRequest"
  ADD COLUMN IF NOT EXISTS "collectedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "expectedDeliveryAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "recordedWeightKg" DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS "DeliveryUpdate" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "expectedDeliveryAt" TIMESTAMP(3) NOT NULL,
  "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DeliveryUpdate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DeliveryUpdate_requestId_changedAt_idx"
ON "DeliveryUpdate"("requestId", "changedAt");

CREATE INDEX IF NOT EXISTS "DeliveryUpdate_staffId_changedAt_idx"
ON "DeliveryUpdate"("staffId", "changedAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'DeliveryUpdate_requestId_fkey'
      AND conrelid = '"DeliveryUpdate"'::regclass
  ) THEN
    ALTER TABLE "DeliveryUpdate"
      ADD CONSTRAINT "DeliveryUpdate_requestId_fkey"
      FOREIGN KEY ("requestId")
      REFERENCES "LaundryRequest"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'DeliveryUpdate_staffId_fkey'
      AND conrelid = '"DeliveryUpdate"'::regclass
  ) THEN
    ALTER TABLE "DeliveryUpdate"
      ADD CONSTRAINT "DeliveryUpdate_staffId_fkey"
      FOREIGN KEY ("staffId")
      REFERENCES "User"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
