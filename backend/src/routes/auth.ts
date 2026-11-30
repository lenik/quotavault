import type { FastifyInstance } from 'fastify';
import {
  loginUser,
  logoutSession,
  registerUser,
  resolveSessionUser,
  toPublicUser,
} from '../services/authService.js';

function bearer(req: { headers: { authorization?: string } }): string | null {
  const h = req.headers.authorization;
  if (!h) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m?.[1]?.trim() ?? null;
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/register', async (req, reply) => {
    const body = (req.body ?? {}) as {
      username?: string;
      password?: string;
      displayName?: string;
      email?: string;
      themeId?: string;
      locale?: string;
    };
    try {
      const result = await registerUser({
        username: body.username ?? '',
        password: body.password ?? '',
        displayName: body.displayName,
        email: body.email,
        themeId: body.themeId,
        locale: body.locale,
      });
      return result;
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post('/api/auth/login', async (req, reply) => {
    const body = (req.body ?? {}) as { username?: string; password?: string };
    try {
      return await loginUser({
        username: body.username ?? '',
        password: body.password ?? '',
      });
    } catch (e) {
      const err = e as Error & { statusCode?: number };
      return reply.status(err.statusCode ?? 500).send({ error: err.message });
    }
  });

  app.post('/api/auth/logout', async (req) => {
    const token = bearer(req);
    if (token) await logoutSession(token);
    return { ok: true };
  });

  app.get('/api/auth/me', async (req, reply) => {
    if (!req.authUser) return reply.status(401).send({ error: 'Unauthorized' });
    return { user: toPublicUser(req.authUser) };
  });

  app.get('/api/auth/session', async (req, reply) => {
    const token = bearer(req);
    if (!token) return reply.status(401).send({ error: 'Unauthorized' });
    const user = await resolveSessionUser(token);
    if (!user) return reply.status(401).send({ error: 'Unauthorized' });
    return { user: toPublicUser(user) };
  });
}
