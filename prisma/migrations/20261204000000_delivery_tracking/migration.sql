ALTER TABLE "LaundryRequest"
  ADD COLUMN "collectedAt" TIMESTAMP(3),
  ADD COLUMN "expectedDeliveryAt" TIMESTAMP(3),
  ADD COLUMN "recordedWeightKg" DOUBLE PRECISION;

CREATE TABLE "DeliveryUpdate" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "expectedDeliveryAt" TIMESTAMP(3) NOT NULL,
  "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DeliveryUpdate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DeliveryUpdate_requestId_changedAt_idx" ON "DeliveryUpdate"("requestId", "changedAt");
CREATE INDEX "DeliveryUpdate_staffId_changedAt_idx" ON "DeliveryUpdate"("staffId", "changedAt");

ALTER TABLE "DeliveryUpdate"
  ADD CONSTRAINT "DeliveryUpdate_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "LaundryRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "DeliveryUpdate"
  ADD CONSTRAINT "DeliveryUpdate_staffId_fkey"
  FOREIGN KEY ("staffId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
