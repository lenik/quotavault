/**
 * Reconcile AI Coder / AI Design provider placement for all users.
 * Usage: cd backend && npx tsx ../scripts/reconcile-ai-categories.ts
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import { ensureDefaultDicts } from '../backend/src/services/dictService.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:../')) {
  process.env.DATABASE_URL = `file:${path.join(root, 'data', 'quotavault.db')}`;
}

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({ select: { id: true, username: true } });
  for (const u of users) {
    await ensureDefaultDicts(u.id);
    console.log(`reconciled ${u.username}`);
  }
  for (const u of users) {
    console.log(`\n=== ${u.username} ===`);
    const cats = await prisma.category.findMany({
      where: { userId: u.id },
      orderBy: { name: 'asc' },
    });
    for (const c of cats) {
      const provs = await prisma.provider.findMany({
        where: { categoryId: c.id, archived: false },
        orderBy: { name: 'asc' },
      });
      console.log(`${c.name}: ${provs.map((x) => x.name).join(', ') || '(empty)'}`);
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
