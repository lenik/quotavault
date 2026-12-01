import type { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import {
  changePassword,
  clearApiToken,
  listUsers,
  rotateApiToken,
  setUserDisabled,
  toPublicUser,
  updateProfile,
} from '../services/authService.js';
import { prisma } from '../lib/prisma.js';
import {
  clearUserAvatar,
  resolveAccountAvatarFile,
  resolveAvatarFile,
  saveUserAvatar,
} from '../services/avatarService.js';

export async function settingsRoutes(app: FastifyInstance) {
  app.patch('/api/settings/profile', async (req, reply) => {
    const body = (req.body ?? {}) as {
      displayName?: string;
      locale?: string;
      themeId?: string;
      timezone?: string;
      email?: string | null;
    };
    try {
      const user = await updateProfile(req.authUser!.id, body);
      return { user };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post('/api/settings/avatar', async (req, reply) => {
    const body = (req.body ?? {}) as {
      original?: { mime?: string; data?: string };
      icon?: { mime?: string; data?: string };
    };
    if (!body.original?.data || !body.icon?.data) {
      return reply.status(400).send({ error: 'original and icon image data required' });
    }
    try {
      await saveUserAvatar(req.authUser!.id, {
        original: { mime: body.original.mime || 'image/jpeg', data: body.original.data },
        icon: { mime: body.icon.mime || 'image/png', data: body.icon.data },
      });
      const row = await prisma.user.findUniqueOrThrow({ where: { id: req.authUser!.id } });
      return {
        user: toPublicUser({
          id: row.id,
          code: row.code,
          username: row.username,
          displayName: row.displayName,
          email: row.email,
          role: row.role === 'admin' ? 'admin' : 'user',
          locale: row.locale,
          themeId: row.themeId,
          timezone: row.timezone || 'UTC',
          hasApiToken: Boolean(row.apiTokenHash),
          avatarOriginal: row.avatarOriginal,
          avatarIcon: row.avatarIcon,
          avatarUpdatedAt: row.updatedAt.toISOString(),
        }),
      };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.delete('/api/settings/avatar', async (req) => {
    await clearUserAvatar(req.authUser!.id);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: req.authUser!.id } });
    return {
      user: toPublicUser({
        id: row.id,
        code: row.code,
        username: row.username,
        displayName: row.displayName,
        email: row.email,
        role: row.role === 'admin' ? 'admin' : 'user',
        locale: row.locale,
        themeId: row.themeId,
        timezone: row.timezone || 'UTC',
        hasApiToken: Boolean(row.apiTokenHash),
        avatarOriginal: null,
        avatarIcon: null,
        avatarUpdatedAt: row.updatedAt.toISOString(),
      }),
    };
  });

  app.get<{ Params: { code: string; kind: string } }>(
    '/api/media/avatars/:code/:kind',
    async (req, reply) => {
      const kind = req.params.kind === 'original' ? 'original' : 'icon';
      const file = await resolveAvatarFile(req.params.code, kind);
      if (!file) return reply.status(404).send({ error: 'Not found' });
      reply.header('Cache-Control', 'public, max-age=86400');
      reply.type(file.contentType);
      return reply.send(fs.createReadStream(file.absPath));
    },
  );

  app.get<{ Params: { code: string; kind: string } }>(
    '/api/media/account-avatars/:code/:kind',
    async (req, reply) => {
      const kind = req.params.kind === 'original' ? 'original' : 'icon';
      const file = await resolveAccountAvatarFile(req.params.code, kind);
      if (!file) return reply.status(404).send({ error: 'Not found' });
      reply.header('Cache-Control', 'public, max-age=86400');
      reply.type(file.contentType);
      return reply.send(fs.createReadStream(file.absPath));
    },
  );

  app.post('/api/settings/password', async (req, reply) => {
    const body = (req.body ?? {}) as {
      currentPassword?: string;
      newPassword?: string;
    };
    try {
      await changePassword(req.authUser!.id, {
        currentPassword: body.currentPassword ?? '',
        newPassword: body.newPassword ?? '',
      });
      return { ok: true };
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post('/api/settings/api-token', async (req) => {
    const token = await rotateApiToken(req.authUser!.id);
    return { token, message: '请立即保存，此后无法再次查看完整 Token' };
  });

  app.delete('/api/settings/api-token', async (req) => {
    await clearApiToken(req.authUser!.id);
    return { ok: true };
  });

  app.get('/api/admin/users', async (req, reply) => {
    if (req.authUser!.role !== 'admin') {
      return reply.status(403).send({ error: 'Forbidden' });
    }
    return { users: await listUsers() };
  });

  app.post<{ Params: { code: string } }>(
    '/api/admin/users/:code/disable',
    async (req, reply) => {
      if (req.authUser!.role !== 'admin') {
        return reply.status(403).send({ error: 'Forbidden' });
      }
      const body = (req.body ?? {}) as { disabled?: boolean };
      try {
        await setUserDisabled(req.params.code, body.disabled !== false);
        return { ok: true };
      } catch (e) {
        const err = e as Error & { statusCode?: number };
        return reply.status(err.statusCode ?? 500).send({ error: err.message });
      }
    },
  );
}
