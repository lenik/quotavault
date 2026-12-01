import { ensureDefaultDicts, listCategories, listProviders } from '../backend/src/services/dictService.js';
import { prisma } from '../backend/src/lib/prisma.js';

async function main() {
  await ensureDefaultDicts();
  const cats = await listCategories(0);
  const provs = await listProviders(0);
  const byUser = await prisma.category.groupBy({ by: ['userId'], _count: { _all: true } });
  console.log('categories', cats.map((c) => c.name).join(', '));
  console.log('providers', provs.length);
  console.log('category owners', byUser);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
