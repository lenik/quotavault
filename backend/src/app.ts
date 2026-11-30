import Fastify from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { registerAuth } from './plugins/auth.js';
import { authRoutes } from './routes/auth.js';
import { accountRoutes } from './routes/accounts.js';
import { settingsRoutes } from './routes/settings.js';
import { dictRoutes } from './routes/dicts.js';
import { usageRoutes } from './routes/usage.js';
import { importRoutes } from './routes/import.js';
import { v1Routes } from './routes/v1.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function buildApp() {
  const app = Fastify({
    logger: true,
    bodyLimit: 8 * 1024 * 1024,
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  await registerAuth(app);

  app.get('/health', async () => ({ ok: true, service: 'quotavault' }));

  await authRoutes(app);
  await accountRoutes(app);
  await dictRoutes(app);
  await usageRoutes(app);
  await importRoutes(app);
  await settingsRoutes(app);
  await v1Routes(app);

  const webDist = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      prefix: '/',
      wildcard: false,
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) {
        return reply.status(404).send({ error: 'Not found' });
      }
      return reply.sendFile('index.html');
    });
  }

  return app;
}
