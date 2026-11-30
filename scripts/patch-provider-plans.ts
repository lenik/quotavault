/**
 * Patch subscription plans for existing providers without resetting the DB.
 * Usage: cd backend && npx tsx ../scripts/patch-provider-plans.ts
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { ensureAllProviderPlans } from '../backend/src/services/dictService.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:../')) {
  process.env.DATABASE_URL = `file:${path.join(root, 'data', 'quotavault.db')}`;
}

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({ select: { id: true, username: true } });
  for (const u of users) {
    await ensureAllProviderPlans(u.id);
    const count = await prisma.subscriptionType.count({ where: { userId: u.id } });
    console.log(`patched plans for ${u.username}: ${count} subscription rows`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
