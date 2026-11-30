import { PrismaClient } from '@prisma/client';
import { createCipheriv, randomBytes, scryptSync } from 'node:crypto';

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function encrypt(plaintext: string): string {
  const key = Buffer.from(
    process.env.ENCRYPTION_KEY ||
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    'hex',
  );
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
}

function ym(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

async function main() {
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin#changeme';
  let admin = await prisma.user.findUnique({ where: { username: 'admin' } });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        username: 'admin',
        displayName: 'Admin',
        passwordHash: hashPassword(adminPassword),
        role: 'admin',
        locale: 'en-US',
        themeId: 'light-moe-girl',
      },
    });
  }

  // ensureDefaultDicts tree via seed
  if ((await prisma.category.count({ where: { userId: admin.id } })) === 0) {
    const ai = await prisma.category.create({
      data: { userId: admin.id, name: 'AI', color: '#ec4899', sortOrder: 0 },
    });
    const cloud = await prisma.category.create({
      data: { userId: admin.id, name: 'Cloud', color: '#0ea5e9', sortOrder: 1 },
    });
    const proxy = await prisma.category.create({
      data: { userId: admin.id, name: 'Proxy', color: '#14b8a6', sortOrder: 2 },
    });
    await prisma.provider.createMany({
      data: [
        { userId: admin.id, categoryId: ai.id, name: 'Cursor', color: '#fce7f3', sortOrder: 0 },
        { userId: admin.id, categoryId: ai.id, name: 'Figma', color: '#ede9fe', sortOrder: 1 },
        { userId: admin.id, categoryId: ai.id, name: 'GPT', color: '#dcfce7', sortOrder: 2 },
        { userId: admin.id, categoryId: ai.id, name: 'Claude', color: '#ffedd5', sortOrder: 3 },
        { userId: admin.id, categoryId: cloud.id, name: 'AWS', color: '#e0f2fe', sortOrder: 0 },
        { userId: admin.id, categoryId: proxy.id, name: 'Custom', color: '#ccfbf1', sortOrder: 0 },
      ],
    });
  }

  const count = await prisma.vaultAccount.count({ where: { userId: admin.id } });
  if (count === 0) {
    const prov = async (name: string) =>
      (await prisma.provider.findFirst({ where: { userId: admin!.id, name } }))!;

    const cursor = await prov('Cursor');
    const figma = await prov('Figma');
    const custom = await prov('Custom');

    const a1 = await prisma.vaultAccount.create({
      data: {
        userId: admin.id,
        alias: '',
        categoryId: cursor.categoryId,
        providerId: cursor.id,
        loginEnc: encrypt('me@example.com'),
        passwordEnc: encrypt('demo-pass'),
        apiKeyEnc: encrypt('sk-demo89a2xxxx'),
        loginHint: 'com',
        apiKeyHint: 'xxxx',
        billDay: 15,
        billTime: '21:00',
        quotaTotal: 100,
      },
    });
    const a2 = await prisma.vaultAccount.create({
      data: {
        userId: admin.id,
        alias: 'figma-team',
        categoryId: figma.categoryId,
        providerId: figma.id,
        loginEnc: encrypt('design@example.com'),
        loginHint: 'com',
        billDay: 1,
        billTime: '00:00',
        quotaTotal: 100,
      },
    });
    const a3 = await prisma.vaultAccount.create({
      data: {
        userId: admin.id,
        alias: 'proxy-us',
        categoryId: custom.categoryId,
        providerId: custom.id,
        apiKeyEnc: encrypt('pv_live_abcd1234'),
        apiKeyHint: '1234',
        billDay: 31,
        billTime: '12:00',
        quotaTotal: 100,
      },
    });

    const month = ym();
    await prisma.usageMonth.createMany({
      data: [
        { userId: admin.id, accountId: a1.id, yearMonth: month, used: 24, quotaTotal: 100 },
        { userId: admin.id, accountId: a2.id, yearMonth: month, used: 85, quotaTotal: 100 },
        { userId: admin.id, accountId: a3.id, yearMonth: month, used: 40, quotaTotal: 100 },
      ],
    });
  }
  console.log('Seed OK — admin /', adminPassword);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
