-- Predefine div tasks on Provider (not SubscriptionType)
ALTER TABLE "Provider" ADD COLUMN "divTasks" TEXT;
ALTER TABLE "SubscriptionType" DROP COLUMN "divTasks";
