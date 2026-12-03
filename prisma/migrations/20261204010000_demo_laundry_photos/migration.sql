CREATE TABLE "LaundryPhoto" (
  "id" TEXT NOT NULL,
  "sourceKey" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "studentId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "isDemo" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "LaundryPhoto_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LaundryPhoto_sourceKey_key" ON "LaundryPhoto"("sourceKey");
CREATE INDEX "LaundryPhoto_userId_createdAt_idx" ON "LaundryPhoto"("userId", "createdAt");
CREATE INDEX "LaundryPhoto_studentId_requestId_idx" ON "LaundryPhoto"("studentId", "requestId");

ALTER TABLE "LaundryPhoto"
  ADD CONSTRAINT "LaundryPhoto_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LaundryPhoto"
  ADD CONSTRAINT "LaundryPhoto_requestId_fkey"
  FOREIGN KEY ("requestId") REFERENCES "LaundryRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
