import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type ChangelogEntry = {
  version: string;
  date?: string;
  changes: string[];
};

const ENTRY_HEAD = /^(\S+)\s+\(([^)]+)\)\s+(\S+);\s+urgency=(\S+)\s*$/;
const TRAILER = /^ --\s+.+?\s{2,}(.+)\s*$/;

/** Parse a Debian-style changelog into release entries (newest first). */
export function parseChangelog(text: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let current: ChangelogEntry | null = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/\s+$/, '');
    const head = ENTRY_HEAD.exec(line);
    if (head) {
      current = { version: head[2]!, changes: [] };
      entries.push(current);
      continue;
    }
    if (!current) continue;
    const trailer = TRAILER.exec(line);
    if (trailer) {
      current.date = formatChangelogDate(trailer[1]!.trim());
      current = null;
      continue;
    }
    const bullet = /^\s+\*\s+(.*)$/.exec(line);
    if (bullet) {
      current.changes.push(bullet[1]!.trim());
      continue;
    }
    const cont = /^\s{2,}(\S.*)$/.exec(line);
    if (cont && current.changes.length > 0 && !line.startsWith(' --')) {
      const last = current.changes.length - 1;
      current.changes[last] = `${current.changes[last]} ${cont[1]!.trim()}`;
    }
  }
  return entries;
}

const MONTHS: Record<string, string> = {
  Jan: '01',
  Feb: '02',
  Mar: '03',
  Apr: '04',
  May: '05',
  Jun: '06',
  Jul: '07',
  Aug: '08',
  Sep: '09',
  Oct: '10',
  Nov: '11',
  Dec: '12',
};

function formatChangelogDate(rfc2822: string): string {
  const m = /^\w{3},\s+(\d{1,2})\s+(\w{3})\s+(\d{4})\b/.exec(rfc2822.trim());
  if (m) {
    const day = m[1]!.padStart(2, '0');
    const month = MONTHS[m[2]!];
    if (month) return `${m[3]}-${month}-${day}`;
  }
  const d = new Date(rfc2822);
  if (Number.isNaN(d.getTime())) return rfc2822;
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

function changelogCandidates(lang: 'zh_CN' | 'en'): string[] {
  const here = path.dirname(fileURLToPath(import.meta.url));
  // Monorepo: debian/ at repo root. Image: /app/backend/changelog/{en,zh_CN}.
  const debianName = lang === 'en' ? 'changelog' : 'changelog-zh_CN';
  const packagedName = lang === 'en' ? 'en' : 'zh_CN';
  return [
    path.resolve(here, '../../../debian', debianName),
    path.resolve(here, '../../changelog', packagedName),
  ];
}

async function readFirstExisting(paths: string[]): Promise<string> {
  for (const p of paths) {
    try {
      return await fs.readFile(p, 'utf8');
    } catch {
      /* try next */
    }
  }
  return '';
}

export async function loadVersionInfo(langHint?: string, acceptLanguage?: string) {
  const accept = String(acceptLanguage ?? '');
  const preferEn = /\ben\b/i.test(accept) && !/\bzh\b/i.test(accept);
  const lang: 'zh_CN' | 'en' =
    langHint === 'en' || (langHint !== 'zh_CN' && preferEn) ? 'en' : 'zh_CN';
  let changelogText = await readFirstExisting(changelogCandidates(lang));
  if (!changelogText) {
    changelogText = await readFirstExisting(
      changelogCandidates(lang === 'en' ? 'zh_CN' : 'en'),
    );
  }
  const changelog = changelogText ? parseChangelog(changelogText) : [];
  return {
    appVersion: changelog[0]?.version ?? '0.0.0',
    changelog,
  };
}
