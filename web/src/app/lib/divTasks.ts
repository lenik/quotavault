/** Client mirror of account div-task helpers. */

export type DivCadence = 'daily' | 'weekly' | 'monthly';

export type DivTask = {
  id: string;
  name: string;
  cadence: DivCadence;
  /** Font Awesome solid icon name, e.g. "check" → fa-solid fa-check */
  icon: string;
};

export type DivDoneMap = Record<string, boolean[]>;

export type DivSlotInfo = {
  count: number;
  active: number | null;
};

export type DivSlotsByCadence = Record<DivCadence, DivSlotInfo>;

const DEFAULT_ICON = 'circle-check';

export function newDivTaskId(): string {
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function defaultDivIcon(): string {
  return DEFAULT_ICON;
}

export function normalizeDivCadence(raw: unknown): DivCadence {
  const v = String(raw || '')
    .trim()
    .toLowerCase();
  if (v === 'daily' || v === 'day' || v === 'd') return 'daily';
  if (v === 'weekly' || v === 'week' || v === 'w') return 'weekly';
  return 'monthly';
}

export function normalizeDivIcon(raw: unknown): string {
  const v = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^fa[srb]?\s+/, '')
    .replace(/^fa-/, '')
    .replace(/\s+/g, '-');
  if (!v || !/^[a-z0-9-]+$/.test(v)) return DEFAULT_ICON;
  return v.slice(0, 48);
}

export function faIconClass(icon?: string | null): string {
  return `fa-solid fa-${normalizeDivIcon(icon)}`;
}

export function parseDivTasks(raw?: string | null | unknown): DivTask[] {
  if (raw == null || raw === '') return [];
  let arr: unknown[] = [];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      arr = Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  } else if (Array.isArray(raw)) {
    arr = raw;
  } else {
    return [];
  }
  const out: DivTask[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const name = String(o.name || '').trim();
    if (!name) continue;
    const id = String(o.id || '').trim() || newDivTaskId();
    out.push({
      id,
      name: name.slice(0, 40),
      cadence: normalizeDivCadence(o.cadence),
      icon: normalizeDivIcon(o.icon),
    });
  }
  return out;
}

/** Account null → inherit provider; otherwise use account override (incl. []). */
export function resolveDivTasks(
  accountRaw?: string | null | DivTask[] | unknown,
  providerRaw?: string | null | DivTask[] | unknown,
): { tasks: DivTask[]; inherited: boolean } {
  if (accountRaw != null && !(typeof accountRaw === 'string' && accountRaw.trim() === '')) {
    if (Array.isArray(accountRaw) || typeof accountRaw === 'string') {
      return { tasks: parseDivTasks(accountRaw), inherited: false };
    }
  }
  return { tasks: parseDivTasks(providerRaw), inherited: true };
}

function toBoolArray(v: unknown): boolean[] | null {
  if (Array.isArray(v)) return v.map((x) => Boolean(x));
  if (typeof v === 'boolean') return [v];
  return null;
}

export function parseDivDone(raw?: string | null | unknown): DivDoneMap {
  if (raw == null || raw === '') return {};
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: DivDoneMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!k) continue;
      const arr = toBoolArray(v);
      if (arr) out[k] = arr;
    }
    return out;
  } catch {
    return {};
  }
}

export function divDoneSlots(
  map: DivDoneMap | Record<string, boolean | boolean[]> | null | undefined,
  taskId: string,
  count: number,
): boolean[] {
  const n = Math.max(1, count);
  const raw = map?.[taskId];
  const arr = toBoolArray(raw);
  if (!arr || arr.length === 0) return Array.from({ length: n }, () => false);
  if (arr.length === 1 && n > 1) {
    return Array.from({ length: n }, () => Boolean(arr[0]));
  }
  return Array.from({ length: n }, (_, i) => Boolean(arr[i]));
}

export function cadenceShort(c: DivCadence): string {
  if (c === 'daily') return 'D';
  if (c === 'weekly') return 'W';
  return 'M';
}
