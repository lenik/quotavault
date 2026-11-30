import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type Account, type QuotaKey } from '../lib/api';
import {
  activeQuotaSlots,
  normalizeQuotaDefs,
  quotaKey,
  type QuotaSlot,
} from '../lib/quotas';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { useEscClose } from '../hooks/useEscClose';

export function CheckinDialog({
  open,
  account,
  locale,
  onClose,
  onSaved,
}: {
  open: boolean;
  account: Account | null;
  locale: Locale;
  onClose: () => void;
  onSaved: () => void;
}) {
  useEscClose(open, onClose);
  const defs = useMemo(
    () => normalizeQuotaDefs(account?.quotaDefs),
    [account?.quotaDefs],
  );
  const slots = useMemo(() => activeQuotaSlots(defs), [defs]);
  const [values, setValues] = useState<Partial<Record<QuotaKey, string>>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !account) return;
    const next: Partial<Record<QuotaKey, string>> = {};
    for (const n of slots) {
      const k = quotaKey(n);
      const v = account.quotaConsumed?.[k];
      next[k] = v != null && v !== 0 ? String(v) : '';
    }
    setValues(next);
  }, [open, account, slots]);

  if (!open || !account) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const quotas: Partial<Record<QuotaKey, number>> = {};
      for (const n of slots) {
        const k = quotaKey(n);
        const raw = values[k];
        quotas[k] = raw == null || raw === '' ? 0 : Math.max(0, Number(raw) || 0);
      }
      await api(`/api/accounts/${account!.id}/checkin`, {
        method: 'POST',
        json: { quotas },
      });
      toast.success(t(locale, 'checkinOk'));
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <form
        onSubmit={(e) => void submit(e)}
        className="relative z-10 flex max-h-[92vh] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-xl sm:rounded-xl"
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold">{t(locale, 'checkin')}</h2>
            <p className="truncate text-size-caption text-muted-foreground">
              {account.displayName}
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="panel-scroll space-y-2 px-3 py-3">
          {slots.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t(locale, 'quotaSlots')}: —
            </p>
          ) : (
            slots.map((n: QuotaSlot) => {
              const def = defs[n - 1]!;
              const k = quotaKey(n);
              return (
                <label key={k} className="block space-y-1">
                  <span className="text-size-meta font-medium text-muted-foreground">
                    {def.name}
                    {def.unit ? (
                      <span className="ml-1 font-normal opacity-70">({def.unit})</span>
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
            })
          )}
        </div>

        <footer className="flex justify-end gap-2 border-t border-border px-4 py-3">
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t(locale, 'cancel')}
          </button>
          <button type="submit" className="btn-primary" disabled={saving || slots.length === 0}>
            {saving ? t(locale, 'saving') : t(locale, 'checkinSubmit')}
          </button>
        </footer>
      </form>
    </div>
  );
}
