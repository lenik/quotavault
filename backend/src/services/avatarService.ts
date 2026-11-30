import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { AVATARS_DIR, DATA_DIR } from '../lib/paths.js';

const MAX_ORIGINAL_BYTES = 5 * 1024 * 1024;
const MAX_ICON_BYTES = 512 * 1024;

const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function avatarUrls(userCode: string, updatedAt: Date | null) {
  const v = updatedAt ? `?v=${updatedAt.getTime()}` : '';
  return {
    avatarUrl: `/api/media/avatars/${userCode}/original${v}`,
    avatarIconUrl: `/api/media/avatars/${userCode}/icon${v}`,
  };
}

export function mediaPathsForUser(user: {
  code: string;
  avatarOriginal: string | null;
  avatarIcon: string | null;
  updatedAt?: Date | null;
}) {
  if (!user.avatarIcon && !user.avatarOriginal) {
    return { avatarUrl: null as string | null, avatarIconUrl: null as string | null };
  }
  return avatarUrls(user.code, user.updatedAt ?? null);
}

function decodeDataUrlOrBase64(raw: string): Buffer {
  const trimmed = raw.trim();
  const m = /^data:[^;]+;base64,(.+)$/i.exec(trimmed);
  return Buffer.from(m?.[1] ?? trimmed, 'base64');
}

export async function saveUserAvatar(
  userId: number,
  input: {
    original: { mime: string; data: string };
    icon: { mime: string; data: string };
  },
) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const origMime = (input.original.mime || '').toLowerCase().split(';')[0]!.trim();
  const iconMime = (input.icon.mime || 'image/png').toLowerCase().split(';')[0]!.trim();
  const origExt = MIME_EXT[origMime];
  if (!origExt) {
    const err = new Error('Unsupported image type (use jpeg, png, webp, or gif)');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (!MIME_EXT[iconMime]) {
    const err = new Error('Unsupported icon type');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const originalBuf = decodeDataUrlOrBase64(input.original.data);
  const iconBuf = decodeDataUrlOrBase64(input.icon.data);
  if (originalBuf.length === 0 || iconBuf.length === 0) {
    const err = new Error('Empty image data');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (originalBuf.length > MAX_ORIGINAL_BYTES) {
    const err = new Error('Original image too large (max 5MB)');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (iconBuf.length > MAX_ICON_BYTES) {
    const err = new Error('Icon image too large');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const dir = path.join(AVATARS_DIR, user.code);
  await fs.mkdir(dir, { recursive: true });

  // Remove previous originals with other extensions
  try {
    const existing = await fs.readdir(dir);
    await Promise.all(
      existing.map((f) => fs.unlink(path.join(dir, f)).catch(() => undefined)),
    );
  } catch {
    /* ignore */
  }

  const originalRel = `avatars/${user.code}/original.${origExt}`;
  const iconRel = `avatars/${user.code}/icon.png`;
  await fs.writeFile(path.join(DATA_DIR, originalRel), originalBuf);
  await fs.writeFile(path.join(DATA_DIR, iconRel), iconBuf);

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      avatarOriginal: originalRel,
      avatarIcon: iconRel,
    },
  });

  return {
    ...mediaPathsForUser(updated),
    updatedAt: updated.updatedAt.toISOString(),
  };
}

export async function clearUserAvatar(userId: number) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const dir = path.join(AVATARS_DIR, user.code);
  await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  await prisma.user.update({
    where: { id: userId },
    data: { avatarOriginal: null, avatarIcon: null },
  });
}

async function resolveStoredAvatar(
  rel: string | null,
): Promise<{ absPath: string; contentType: string } | null> {
  if (!rel) return null;
  const absPath = path.join(DATA_DIR, rel);
  if (!absPath.startsWith(path.join(DATA_DIR, 'avatars') + path.sep)) return null;
  try {
    await fs.access(absPath);
  } catch {
    return null;
  }
  const ext = path.extname(absPath).toLowerCase().replace('.', '');
  const contentType =
    ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'webp'
        ? 'image/webp'
        : ext === 'gif'
          ? 'image/gif'
          : 'image/png';
  return { absPath, contentType };
}

export async function resolveAvatarFile(
  userCode: string,
  kind: 'original' | 'icon',
): Promise<{ absPath: string; contentType: string } | null> {
  const user = await prisma.user.findUnique({
    where: { code: userCode },
    select: { avatarOriginal: true, avatarIcon: true },
  });
  if (!user) return null;
  return resolveStoredAvatar(kind === 'icon' ? user.avatarIcon : user.avatarOriginal);
}

export async function resolveAccountAvatarFile(
  accountCode: string,
  kind: 'original' | 'icon',
): Promise<{ absPath: string; contentType: string } | null> {
  const account = await prisma.vaultAccount.findUnique({
    where: { code: accountCode },
    select: { avatarOriginal: true, avatarIcon: true },
  });
  if (!account) return null;
  return resolveStoredAvatar(kind === 'icon' ? account.avatarIcon : account.avatarOriginal);
}

async function writeAvatarPair(
  dirRel: string,
  input: {
    original: { mime: string; data: string };
    icon: { mime: string; data: string };
  },
): Promise<{ originalRel: string; iconRel: string }> {
  const origMime = (input.original.mime || '').toLowerCase().split(';')[0]!.trim();
  const iconMime = (input.icon.mime || 'image/png').toLowerCase().split(';')[0]!.trim();
  const origExt = MIME_EXT[origMime];
  if (!origExt) {
    const err = new Error('Unsupported image type (use jpeg, png, webp, or gif)');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (!MIME_EXT[iconMime]) {
    const err = new Error('Unsupported icon type');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const originalBuf = decodeDataUrlOrBase64(input.original.data);
  const iconBuf = decodeDataUrlOrBase64(input.icon.data);
  if (originalBuf.length === 0 || iconBuf.length === 0) {
    const err = new Error('Empty image data');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (originalBuf.length > MAX_ORIGINAL_BYTES) {
    const err = new Error('Original image too large (max 5MB)');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (iconBuf.length > MAX_ICON_BYTES) {
    const err = new Error('Icon image too large');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const dir = path.join(DATA_DIR, dirRel);
  await fs.mkdir(dir, { recursive: true });
  try {
    const existing = await fs.readdir(dir);
    await Promise.all(
      existing.map((f) => fs.unlink(path.join(dir, f)).catch(() => undefined)),
    );
  } catch {
    /* ignore */
  }

  const originalRel = `${dirRel}/original.${origExt}`;
  const iconRel = `${dirRel}/icon.png`;
  await fs.writeFile(path.join(DATA_DIR, originalRel), originalBuf);
  await fs.writeFile(path.join(DATA_DIR, iconRel), iconBuf);
  return { originalRel, iconRel };
}

export async function saveAccountAvatar(
  userId: number,
  accountCode: string,
  input: {
    original: { mime: string; data: string };
    icon: { mime: string; data: string };
  },
) {
  const account = await prisma.vaultAccount.findFirst({
    where: { code: accountCode, userId },
  });
  if (!account) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const { originalRel, iconRel } = await writeAvatarPair(
    `avatars/accounts/${account.code}`,
    input,
  );
  const updated = await prisma.vaultAccount.update({
    where: { id: account.id },
    data: { avatarOriginal: originalRel, avatarIcon: iconRel },
    include: { category: true, provider: true },
  });
  return updated;
}

export async function saveProviderIcon(
  userId: number,
  providerCode: string,
  input: { mime: string; data: string },
) {
  const provider = await prisma.provider.findFirst({
    where: { code: providerCode, userId },
  });
  if (!provider) {
    const err = new Error('Provider not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const mime = (input.mime || 'image/png').toLowerCase().split(';')[0]!.trim();
  const ext = MIME_EXT[mime];
  if (!ext) {
    const err = new Error('Unsupported image type');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const buf = decodeDataUrlOrBase64(input.data);
  if (buf.length === 0 || buf.length > MAX_ICON_BYTES) {
    const err = new Error('Invalid icon image');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const dirRel = `avatars/providers/${provider.code}`;
  const dir = path.join(DATA_DIR, dirRel);
  await fs.mkdir(dir, { recursive: true });
  try {
    const existing = await fs.readdir(dir);
    await Promise.all(
      existing.map((f) => fs.unlink(path.join(dir, f)).catch(() => undefined)),
    );
  } catch {
    /* ignore */
  }
  const iconRel = `${dirRel}/icon.png`;
  await fs.writeFile(path.join(DATA_DIR, iconRel), buf);
  return prisma.provider.update({
    where: { id: provider.id },
    data: { icon: iconRel },
    include: { category: true },
  });
}

export async function clearProviderIcon(userId: number, providerCode: string) {
  const provider = await prisma.provider.findFirst({
    where: { code: providerCode, userId },
  });
  if (!provider) {
    const err = new Error('Provider not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  await fs
    .rm(path.join(AVATARS_DIR, 'providers', provider.code), {
      recursive: true,
      force: true,
    })
    .catch(() => undefined);
  return prisma.provider.update({
    where: { id: provider.id },
    data: { icon: null },
    include: { category: true },
  });
}

export async function resolveProviderIconFile(
  providerCode: string,
): Promise<{ absPath: string; contentType: string } | null> {
  const provider = await prisma.provider.findUnique({
    where: { code: providerCode },
    select: { icon: true },
  });
  if (!provider) return null;
  return resolveStoredAvatar(provider.icon);
}

export async function clearAccountAvatar(userId: number, accountCode: string) {
  const account = await prisma.vaultAccount.findFirst({
    where: { code: accountCode, userId },
  });
  if (!account) {
    const err = new Error('Account not found');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  const dir = path.join(AVATARS_DIR, 'accounts', account.code);
  await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
  return prisma.vaultAccount.update({
    where: { id: account.id },
    data: { avatarOriginal: null, avatarIcon: null },
    include: { category: true, provider: true },
  });
}
