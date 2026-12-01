import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AuthUser } from '../lib/authContext.js';
import {
  ensureDefaultAdmin,
  resolveApiTokenUser,
  resolveSessionUser,
} from '../services/authService.js';

const PUBLIC_EXACT = new Set([
  '/health',
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/logout',
  '/api/version',
  '/api/v1/version',
]);

function isPublic(url: string): boolean {
  const path = (url.split('?')[0] ?? url).replace(/\/$/, '') || '/';
  if (PUBLIC_EXACT.has(path)) return true;
  if (path.startsWith('/api/v1/')) return true;
  if (path.startsWith('/api/import/templates/')) return true;
  if (path.startsWith('/api/media/avatars/')) return true;
  if (path.startsWith('/api/media/account-avatars/')) return true;
  if (path.startsWith('/api/media/provider-icons/')) return true;
  // SPA assets served in production
  if (!path.startsWith('/api/')) return true;
  return false;
}

function extractToken(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (typeof h === 'string') {
    const m = /^Bearer\s+(.+)$/i.exec(h.trim());
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser | null;
  }
}

export async function registerAuth(fastify: FastifyInstance) {
  await ensureDefaultAdmin();
  fastify.decorateRequest('authUser', null);

  fastify.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
    const token = extractToken(req);
    let user: AuthUser | null = null;

    if (token) {
      if (req.url.startsWith('/api/v1/')) {
        user = await resolveApiTokenUser(token);
      } else {
        user = await resolveSessionUser(token);
      }
    }

    req.authUser = user;

    if (isPublic(req.url)) {
      const pathOnly = (req.url.split('?')[0] ?? req.url).replace(/\/$/, '') || '/';
      const versionPublic =
        pathOnly === '/api/version' || pathOnly === '/api/v1/version';
      if (req.url.startsWith('/api/v1/') && !user && !versionPublic) {
        return reply.status(401).send({ error: 'Unauthorized — use Authorization: Bearer <API_TOKEN>' });
      }
      return;
    }

    if (!user) {
      return reply.status(401).send({ error: 'Unauthorized' });
    }
  });
}
