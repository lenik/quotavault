import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import dotenv from 'dotenv';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.join(root, '.env') });

const dataDir = path.join(root, 'data');
fs.mkdirSync(dataDir, { recursive: true });
if (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:../')) {
  process.env.DATABASE_URL = `file:${path.join(dataDir, 'quotavault.db')}`;
}

const { buildApp } = await import('./app.js');

const port = Number(process.env.PORT || 2745);
const host = process.env.HOST || '0.0.0.0';

const app = await buildApp();
await app.listen({ port, host });
console.log(`QuotaVault listening on http://${host}:${port}`);
