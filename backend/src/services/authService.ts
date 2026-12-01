import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { hashPassword, verifyPassword } from '../lib/password.js';
import type { AuthUser, UserRole } from '../lib/authContext.js';
import { gravatarUrl } from '../lib/gravatar.js';

export { gravatarUrl };

const SESSION_DAYS = 30;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function normalizeRole(role: string | null | undefined): UserRole {
  return role === 'admin' ? 'admin' : 'user';
}

function serializeUser(row: {
  id: number;
  code: string;
  username: string;
  displayName: string;
  email: string | null;
  role: string;
  locale: string;
  themeId: string;
  timezone?: string | null;
  apiTokenHash: string | null;
  avatarOriginal?: string | null;
  avatarIcon?: string | null;
  updatedAt?: Date;
}): AuthUser {
  return {
    id: row.id,
    code: row.code,
    username: row.username,
    displayName: row.displayName,
    email: row.email,
    role: normalizeRole(row.role),
    locale: row.locale,
    themeId: row.themeId,
    timezone: (row.timezone || 'UTC').trim() || 'UTC',
    hasApiToken: Boolean(row.apiTokenHash),
    avatarOriginal: row.avatarOriginal ?? null,
    avatarIcon: row.avatarIcon ?? null,
    avatarUpdatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

export function toPublicUser(user: AuthUser) {
  const v = user.avatarUpdatedAt
    ? `?v=${new Date(user.avatarUpdatedAt).getTime()}`
    : '';
  const hasAvatar = Boolean(user.avatarIcon || user.avatarOriginal);
  const gravatar = gravatarUrl(user.email, user.username, 128, 'user');
  return {
    id: user.code,
    username: user.username,
    displayName: user.displayName,
    email: user.email,
    role: user.role,
    locale: user.locale,
    themeId: user.themeId,
    timezone: user.timezone || 'UTC',
    hasApiToken: user.hasApiToken,
    gravatarUrl: gravatar,
    avatarUrl: hasAvatar && user.avatarOriginal
      ? `/api/media/avatars/${user.code}/original${v}`
      : gravatar,
    avatarIconUrl: hasAvatar && user.avatarIcon
      ? `/api/media/avatars/${user.code}/icon${v}`
      : gravatar,
  };
}

export async function ensureDefaultAdmin() {
  const count = await prisma.user.count();
  if (count > 0) return;
  const password = process.env.ADMIN_PASSWORD || 'admin#changeme';
  await prisma.user.create({
    data: {
      username: 'admin',
      displayName: 'Admin',
      passwordHash: hashPassword(password),
      role: 'admin',
      locale: 'en-US',
      themeId: 'light-moe-girl',
    },
  });
}

function normalizeLocale(locale?: string | null): string {
  if (!locale) return 'en-US';
  const l = locale.trim().toLowerCase();
  if (l.startsWith('zh')) return 'zh-CN';
  if (l === 'en' || l.startsWith('en')) return 'en-US';
  return 'en-US';
}

export async function registerUser(input: {
  username: string;
  password: string;
  displayName?: string;
  email?: string;
  themeId?: string;
  locale?: string;
}) {
  const username = input.username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,32}$/.test(username)) {
    const err = new Error('用户名需 3–32 位：a-z、0-9、下划线');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (!input.password || input.password.length < 5) {
    const err = new Error('密码至少 5 位');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    const err = new Error('用户名已被占用');
    (err as Error & { statusCode?: number }).statusCode = 409;
    throw err;
  }
  const user = await prisma.user.create({
    data: {
      username,
      email: input.email?.trim() || null,
      displayName: (input.displayName?.trim() || username).slice(0, 120),
      passwordHash: hashPassword(input.password),
      role: 'user',
      themeId: input.themeId?.trim() || 'light-moe-girl',
      locale: normalizeLocale(input.locale),
    },
  });
  return createSessionForUser(user.id);
}

export async function loginUser(input: { username: string; password: string }) {
  const username = input.username.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || user.disabled || !verifyPassword(input.password, user.passwordHash)) {
    const err = new Error('用户名或密码错误');
    (err as Error & { statusCode?: number }).statusCode = 401;
    throw err;
  }
  return createSessionForUser(user.id);
}

async function createSessionForUser(userId: number) {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_DAYS);
  await prisma.authSession.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return { token, user: toPublicUser(serializeUser(user)), expiresAt };
}

export async function resolveSessionUser(token: string): Promise<AuthUser | null> {
  const session = await prisma.authSession.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!session || session.expiresAt < new Date() || session.user.disabled) return null;
  return serializeUser(session.user);
}

export async function resolveApiTokenUser(token: string): Promise<AuthUser | null> {
  const user = await prisma.user.findUnique({
    where: { apiTokenHash: hashToken(token) },
  });
  if (!user || user.disabled) return null;
  return serializeUser(user);
}

export async function logoutSession(token: string) {
  await prisma.authSession.deleteMany({ where: { tokenHash: hashToken(token) } });
}

export async function rotateApiToken(userId: number): Promise<string> {
  const token = `qv_${randomBytes(24).toString('hex')}`;
  await prisma.user.update({
    where: { id: userId },
    data: { apiTokenHash: hashToken(token) },
  });
  return token;
}

export async function clearApiToken(userId: number) {
  await prisma.user.update({
    where: { id: userId },
    data: { apiTokenHash: null },
  });
}

function normalizeUserTimezone(raw?: string | null): string {
  const v = (raw || 'UTC').trim() || 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: v });
    return v;
  } catch {
    return 'UTC';
  }
}

export async function updateProfile(
  userId: number,
  data: {
    displayName?: string;
    locale?: string;
    themeId?: string;
    timezone?: string;
    email?: string | null;
  },
) {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(data.displayName != null ? { displayName: data.displayName.trim().slice(0, 120) } : {}),
      ...(data.locale != null ? { locale: normalizeLocale(data.locale) } : {}),
      ...(data.themeId != null ? { themeId: data.themeId.trim().slice(0, 64) } : {}),
      ...(data.timezone != null ? { timezone: normalizeUserTimezone(data.timezone) } : {}),
      ...(data.email !== undefined ? { email: data.email?.trim() || null } : {}),
    },
  });
  return toPublicUser(serializeUser(user));
}

export async function changePassword(
  userId: number,
  input: { currentPassword: string; newPassword: string },
) {
  const current = input.currentPassword ?? '';
  const next = input.newPassword ?? '';
  if (!current) {
    const err = new Error('Current password is required');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (!next || next.length < 5) {
    const err = new Error('New password must be at least 5 characters');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!verifyPassword(current, user.passwordHash)) {
    const err = new Error('Current password is incorrect');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  if (current === next) {
    const err = new Error('New password must differ from the current one');
    (err as Error & { statusCode?: number }).statusCode = 400;
    throw err;
  }
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: hashPassword(next) },
  });
  // Invalidate other sessions so a stolen cookie cannot keep working after a reset.
  await prisma.authSession.deleteMany({ where: { userId } });
}

/** Admin: list users */
export async function listUsers() {
  const rows = await prisma.user.findMany({ orderBy: { id: 'asc' } });
  return rows.map((u) => ({
    ...toPublicUser(serializeUser(u)),
    disabled: u.disabled,
    createdAt: u.createdAt.toISOString(),
  }));
}

export async function setUserDisabled(code: string, disabled: boolean) {
  const user = await prisma.user.findUnique({ where: { code } });
  if (!user) {
    const err = new Error('用户不存在');
    (err as Error & { statusCode?: number }).statusCode = 404;
    throw err;
  }
  if (user.role === 'admin' && disabled) {
    const admins = await prisma.user.count({ where: { role: 'admin', disabled: false } });
    if (admins <= 1) {
      const err = new Error('不能禁用唯一管理员');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
  }
  await prisma.user.update({ where: { id: user.id }, data: { disabled } });
}
