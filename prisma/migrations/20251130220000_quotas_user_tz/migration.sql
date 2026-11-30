-- User default timezone
ALTER TABLE "User" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'UTC';

-- Provider quota name/unit definitions (JSON)
ALTER TABLE "Provider" ADD COLUMN "quotaDefs" TEXT;

-- Account timezone becomes optional (null = inherit user); capacity slots
-- SQLite cannot easily drop NOT NULL; keep column and treat empty as inherit.
ALTER TABLE "VaultAccount" ADD COLUMN "quota1" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota2" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota3" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota4" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota5" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota6" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota7" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota8" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota9" REAL;
ALTER TABLE "VaultAccount" ADD COLUMN "quota10" REAL;

-- Usage consumed slots
ALTER TABLE "UsageMonth" ADD COLUMN "quota1" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota2" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota3" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota4" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota5" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota6" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota7" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota8" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota9" REAL NOT NULL DEFAULT 0;
ALTER TABLE "UsageMonth" ADD COLUMN "quota10" REAL NOT NULL DEFAULT 0;
