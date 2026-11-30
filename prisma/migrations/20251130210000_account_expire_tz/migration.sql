-- AlterTable
ALTER TABLE "VaultAccount" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'UTC';
ALTER TABLE "VaultAccount" ADD COLUMN "expiresDate" TEXT;
ALTER TABLE "VaultAccount" ADD COLUMN "autoRenew" BOOLEAN NOT NULL DEFAULT true;
