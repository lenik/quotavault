-- Record previous used value for progress change log entries.
ALTER TABLE "UsageEvent" ADD COLUMN "usedBefore" REAL;
