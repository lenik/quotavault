import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';

export type GroupMode = 'none' | 'category' | 'provider';

export function parseGroupMode(raw: string | null | undefined): GroupMode {
  if (raw === 'none' || raw === '0' || raw === 'false') return 'none';
  if (raw === 'provider') return 'provider';
  if (raw === 'category' || raw === '1' || raw === 'true') return 'category';
  // Default when unset
  return 'category';
}

export function GroupByToggle({
  locale,
  value,
  onChange,
}: {
  locale: Locale;
  value: GroupMode;
  onChange: (mode: GroupMode) => void;
}) {
  const options: { id: GroupMode; label: string }[] = [
    { id: 'none', label: t(locale, 'groupNone') },
    { id: 'category', label: t(locale, 'groupCategory') },
    { id: 'provider', label: t(locale, 'groupProvider') },
  ];

  return (
    <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <span>{t(locale, 'groupBy')}</span>
      <div className="flex rounded-lg border border-border bg-card p-0.5">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={cn(
              'rounded-md px-2 py-1 transition',
              value === opt.id
                ? 'bg-primary text-primary-foreground'
                : 'hover:bg-muted hover:text-foreground',
            )}
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function groupByField<T>(
  items: T[],
  field: (item: T) => string,
): { key: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = field(item) || '—';
    const list = map.get(key) || [];
    list.push(item);
    map.set(key, list);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, groupItems]) => ({ key, items: groupItems }));
}

/** @deprecated use groupByField */
export function groupByCategory<T extends { category: string }>(
  items: T[],
): { key: string; items: T[] }[] {
  return groupByField(items, (i) => i.category);
}

export function groupItems<T extends { category: string; provider: string }>(
  items: T[],
  mode: GroupMode,
): { key: string; items: T[] }[] {
  if (mode === 'none') return [{ key: '', items }];
  if (mode === 'provider') return groupByField(items, (i) => i.provider);
  return groupByField(items, (i) => i.category);
}
