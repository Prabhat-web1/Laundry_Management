CREATE TABLE "WeeklyRequestQuota" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "weekStart" TIMESTAMP(3) NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,

  CONSTRAINT "WeeklyRequestQuota_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WeeklyRequestQuota_userId_weekStart_key" ON "WeeklyRequestQuota"("userId", "weekStart");
CREATE INDEX "WeeklyRequestQuota_weekStart_idx" ON "WeeklyRequestQuota"("weekStart");

ALTER TABLE "WeeklyRequestQuota"
  ADD CONSTRAINT "WeeklyRequestQuota_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
