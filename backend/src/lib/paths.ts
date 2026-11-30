import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Repo root: …/quotavault */
export const ROOT_DIR = path.resolve(__dirname, '../../..');

export const DATA_DIR = path.join(ROOT_DIR, 'data');

export const AVATARS_DIR = path.join(DATA_DIR, 'avatars');
