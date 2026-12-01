/** Named recurring checklist tasks on an account (daily / weekly / monthly). */

export type DivCadence = 'daily' | 'weekly' | 'monthly';

export type DivTask = {
  id: string;
  name: string;
  cadence: DivCadence;
  /** Font Awesome solid icon name, e.g. "check" → fa-solid fa-check */
  icon: string;
};

/** Per-task done flags; arrays are per-slot (day/week/month divisions). */
export type DivDoneMap = Record<string, boolean[]>;

export type DivSlotInfo = {
  count: number;
  /** 0-based active slot when now is inside the period; else null */
  active: number | null;
};

export type DivSlotsByCadence = Record<DivCadence, DivSlotInfo>;

const CADENCES: DivCadence[] = ['daily', 'weekly', 'monthly'];
const DEFAULT_ICON = 'circle-check';

function newId(): string {
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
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
    const id = String(o.id || '').trim() || newId();
    out.push({
      id,
      name: name.slice(0, 40),
      cadence: normalizeDivCadence(o.cadence),
      icon: normalizeDivIcon(o.icon),
    });
  }
  return out;
}

/**
 * Serialize for storage.
 * - null/undefined input with no tasks → null (inherit / unset)
 * - empty array with `explicitEmpty` → "[]" (account override: no tasks)
 */
export function serializeDivTasks(
  tasks: DivTask[] | null | undefined,
  opts?: { explicitEmpty?: boolean },
): string | null {
  if (tasks === null) return null;
  const list = parseDivTasks(tasks ?? []);
  if (list.length === 0) return opts?.explicitEmpty ? '[]' : null;
  return JSON.stringify(list);
}

/** Account null/empty string → inherit provider; otherwise use account override (incl. []). */
export function resolveDivTasks(
  accountRaw?: string | null,
  providerRaw?: string | null,
): { tasks: DivTask[]; inherited: boolean } {
  if (accountRaw != null && String(accountRaw).trim() !== '') {
    return { tasks: parseDivTasks(accountRaw), inherited: false };
  }
  return { tasks: parseDivTasks(providerRaw), inherited: true };
}

function toBoolArray(v: unknown): boolean[] | null {
  if (Array.isArray(v)) return v.map((x) => Boolean(x));
  if (typeof v === 'boolean') return [v];
  return null;
}

export function parseDivDone(raw?: string | null): DivDoneMap {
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

export function serializeDivDone(map: DivDoneMap | null | undefined): string | null {
  if (!map || Object.keys(map).length === 0) return null;
  return JSON.stringify(map);
}

/** Expand stored done flags to a fixed slot count (legacy bool → all/none). */
export function divDoneSlots(
  map: DivDoneMap | null | undefined,
  taskId: string,
  count: number,
): boolean[] {
  const n = Math.max(1, count);
  const raw = map?.[taskId];
  if (!raw || raw.length === 0) return Array.from({ length: n }, () => false);
  if (raw.length === 1 && n > 1) {
    // Legacy single toggle: treat true as all slots done
    return Array.from({ length: n }, () => Boolean(raw[0]));
  }
  return Array.from({ length: n }, (_, i) => Boolean(raw[i]));
}

export function setDivDoneSlot(
  map: DivDoneMap,
  taskId: string,
  slot: number,
  done: boolean,
  count: number,
): DivDoneMap {
  const slots = divDoneSlots(map, taskId, count);
  const idx = Math.max(0, Math.min(count - 1, Math.floor(slot)));
  slots[idx] = Boolean(done);
  return { ...map, [taskId]: slots };
}

export function isDivCadence(v: string): v is DivCadence {
  return (CADENCES as string[]).includes(v);
}

export function defaultDivIcon(): string {
  return DEFAULT_ICON;
}

/**
 * Slot counts for a bill period.
 * weekly → ceil(days/7) (typically 4–5); daily → calendar days; monthly → 1.
 */
export function computeDivSlots(
  periodStart: Date,
  periodEnd: Date,
  now: Date,
  timeZone: string,
): DivSlotsByCadence {
  const days = Math.max(1, calendarDaysInPeriod(periodStart, periodEnd, timeZone));
  const inPeriod = now >= periodStart && now < periodEnd;
  const dayIndex = inPeriod
    ? Math.min(days - 1, Math.max(0, calendarDayIndex(periodStart, now, timeZone)))
    : null;

  const weekCount = Math.max(1, Math.ceil(days / 7));
  const weekActive =
    dayIndex == null ? null : Math.min(weekCount - 1, Math.floor(dayIndex / 7));

  return {
    daily: { count: days, active: dayIndex },
    weekly: { count: weekCount, active: weekActive },
    monthly: { count: 1, active: inPeriod ? 0 : null },
  };
}

function calendarDaysInPeriod(periodStart: Date, periodEnd: Date, timeZone: string): number {
  const a = ymdOrdinal(periodStart, timeZone);
  const b = ymdOrdinal(periodEnd, timeZone);
  return Math.max(1, b - a);
}

function calendarDayIndex(periodStart: Date, now: Date, timeZone: string): number {
  return ymdOrdinal(now, timeZone) - ymdOrdinal(periodStart, timeZone);
}

function ymdOrdinal(date: Date, timeZone: string): number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: timeZone || 'UTC',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const y = Number(map.year);
  const m = Number(map.month);
  const d = Number(map.day);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}
