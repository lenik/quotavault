-- Replace expiresDate with startYearMonth (YYYY-MM).
-- Best-effort: keep YYYY-MM from old expire date when present.
ALTER TABLE "VaultAccount" ADD COLUMN "startYearMonth" TEXT;
UPDATE "VaultAccount" SET "startYearMonth" = substr("expiresDate", 1, 7)
  WHERE "expiresDate" IS NOT NULL AND length("expiresDate") >= 7;
