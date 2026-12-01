-- Account named div tasks (daily/weekly/monthly) + per-period completion
ALTER TABLE "VaultAccount" ADD COLUMN "divTasks" TEXT;
ALTER TABLE "UsageMonth" ADD COLUMN "divDone" TEXT;
