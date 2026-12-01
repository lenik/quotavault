import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type QuotaKey, type UsageItem } from '../lib/api';
import {
  normalizeQuotaDefs,
  quotaKey,
  visibleUsageQuotaSlots,
  type QuotaSlot,
} from '../lib/quotas';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { useEscClose } from '../hooks/useEscClose';
import { cn } from '../lib/cn';

type Tab = 'progress' | 'quotas' | 'notes';

export function UsageEditDialog({
  open,
  row,
  locale,
  yearMonth,
  onClose,
  onSaved,
}: {
  open: boolean;
  row: UsageItem | null;
  locale: Locale;
  yearMonth: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  useEscClose(open, onClose);
  const defs = useMemo(() => normalizeQuotaDefs(row?.quotaDefs), [row?.quotaDefs]);
  /** Capacity-defined, already-filled, or named provider slots (so check-in style fill works). */
  const editSlots = useMemo(() => {
    const fromVisible = visibleUsageQuotaSlots({
      capacity: row?.capacity,
      quotas: row?.quotas,
    });
    const named = ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as QuotaSlot[]).filter(
      (n) => defs[n - 1] != null,
    );
    return Array.from(new Set([...fromVisible, ...named])).sort((a, b) => a - b);
  }, [row?.capacity, row?.quotas, defs]);

  const [tab, setTab] = useState<Tab>('progress');
  const [used, setUsed] = useState('');
  const [values, setValues] = useState<Partial<Record<QuotaKey, string>>>({});
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !row) return;
    setTab('progress');
    setUsed(String(row.used ?? 0));
    setNote(row.note || '');
    const next: Partial<Record<QuotaKey, string>> = {};
    for (const n of editSlots) {
      const k = quotaKey(n);
      const v = row.quotas?.[k];
      next[k] = v != null && v !== 0 ? String(v) : '';
    }
    setValues(next);
  }, [open, row, editSlots]);

  if (!open || !row) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const quotas: Partial<Record<QuotaKey, number>> = {};
      for (const n of editSlots) {
        const k = quotaKey(n);
        const raw = values[k];
        if (raw == null || raw === '') continue;
        quotas[k] = Math.max(0, Number(raw) || 0);
      }
      await api('/api/usage/detail', {
        method: 'PATCH',
        json: {
          accountId: row!.account.id,
          yearMonth,
          used: Math.max(0, Number(used) || 0),
          quotas,
          note: note.trim() || null,
        },
      });
      toast.success(t(locale, 'editUsageOk'));
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: Tab; key: 'tabProgress' | 'tabQuotas' | 'tabNotes' }[] = [
    { id: 'progress', key: 'tabProgress' },
    { id: 'quotas', key: 'tabQuotas' },
    { id: 'notes', key: 'tabNotes' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <form
        onSubmit={(e) => void submit(e)}
        className="relative z-10 flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-xl sm:rounded-xl"
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{t(locale, 'editUsage')}</h2>
            <p className="truncate text-size-caption text-muted-foreground">
              {row.account.alias}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex gap-1 border-b border-border px-3 pt-2">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'rounded-t-lg px-2.5 py-1.5 text-xs font-medium transition',
                tab === item.id
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t(locale, item.key)}
            </button>
          ))}
        </div>

        <div className="panel-scroll min-h-[14rem] space-y-3 px-3 py-3 sm:min-h-[16rem]">
          {tab === 'progress' && (
            <label className="block space-y-1">
              <span className="text-size-meta font-medium text-muted-foreground">
                {t(locale, 'quotaUsed')}
                <span className="ml-1 font-normal opacity-70">/ {row.quotaTotal}</span>
              </span>
              <input
                type="number"
                min={0}
                step="any"
                className="input"
                value={used}
                onChange={(e) => setUsed(e.target.value)}
              />
            </label>
          )}

          {tab === 'quotas' &&
            (editSlots.length > 0 ? (
              <div className="space-y-2">
                {editSlots.map((n: QuotaSlot) => {
                  const def = defs[n - 1];
                  const k = quotaKey(n);
                  const cap = row.capacity?.[k];
                  const label = def?.name || k;
                  return (
                    <label key={k} className="block space-y-1">
                      <span className="text-size-meta font-medium text-muted-foreground">
                        {label}
                        {def?.unit ? (
                          <span className="ml-1 font-normal opacity-70">({def.unit})</span>
                        ) : null}
                        {cap != null ? (
                          <span className="ml-1 font-normal opacity-70">/ {cap}</span>
                        ) : null}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        className="input"
                        value={values[k] ?? ''}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [k]: e.target.value }))
                        }
                        placeholder={t(locale, 'quotaConsumed')}
                      />
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">—</p>
            ))}

          {tab === 'notes' && (
            <label className="block space-y-1">
              <span className="text-size-meta font-medium text-muted-foreground">
                {t(locale, 'notes')}
              </span>
              <textarea
                className="input min-h-[96px] resize-y"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          )}
        </div>

        <footer className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t(locale, 'cancel')}
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? t(locale, 'saving') : t(locale, 'save')}
          </button>
        </footer>
      </form>
    </div>
  );
}
