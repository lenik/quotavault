import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  api,
  type DictItem,
  type DivTask,
  type QuotaDef,
  type SubscriptionItem,
} from '../lib/api';
import { blobToBase64, makeAvatarIcon } from '../lib/avatar';
import { ColorDerivedSwatch } from './ColorDerivedSwatch';
import { DivTaskList } from './DivTasksEditor';
import { ProviderIcon } from './ProviderIcon';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { useEscClose } from '../hooks/useEscClose';
import { colorFromProviderName } from '../lib/colorFromName';
import { QUOTA_SLOTS, normalizeQuotaDefs } from '../lib/quotas';
import { parseDivTasks } from '../lib/divTasks';

export function ProviderDetailDialog({
  open,
  provider,
  locale,
  onClose,
  onChanged,
}: {
  open: boolean;
  provider: DictItem | null;
  locale: Locale;
  onClose: () => void;
  onChanged: () => void;
}) {
  useEscClose(open, onClose);
  const [subs, setSubs] = useState<SubscriptionItem[]>([]);
  const [name, setName] = useState('');
  const [fee, setFee] = useState('0');
  const [currency, setCurrency] = useState('USD');
  const [period, setPeriod] = useState('month');
  const [color, setColor] = useState('#fdf2f8');
  const [live, setLive] = useState<DictItem | null>(provider);
  const [quotaDefs, setQuotaDefs] = useState<QuotaDef[]>(
    Array.from({ length: 10 }, () => null),
  );
  const [quotaBusy, setQuotaBusy] = useState(false);
  const [divTasks, setDivTasks] = useState<DivTask[]>([]);
  const [divBusy, setDivBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open || !provider) return;
    setLive(provider);
    setColor(provider.color || '#fdf2f8');
    setQuotaDefs(normalizeQuotaDefs(provider.quotaDefs));
    setDivTasks(parseDivTasks(provider.divTasks));
    void api<{ subscriptions: SubscriptionItem[] }>(
      `/api/dicts/subscriptions?providerId=${encodeURIComponent(provider.id)}&all=1`,
    )
      .then((d) => setSubs(d.subscriptions))
      .catch((err) =>
        toast.error(err instanceof Error ? err.message : t(locale, 'loadFail')),
      );
  }, [open, provider, locale]);

  async function saveQuotaDefs(next: QuotaDef[]) {
    setQuotaBusy(true);
    try {
      const res = await api<{ provider: DictItem }>(`/api/dicts/providers/${provider!.id}`, {
        method: 'PATCH',
        json: { quotaDefs: next },
      });
      setLive(res.provider);
      setQuotaDefs(normalizeQuotaDefs(res.provider.quotaDefs));
      onChanged();
      toast.success(t(locale, 'saved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setQuotaBusy(false);
    }
  }

  async function saveDivTasks(next: DivTask[]) {
    setDivBusy(true);
    try {
      const tasks = next.filter((d) => d.name.trim());
      const res = await api<{ provider: DictItem }>(`/api/dicts/providers/${provider!.id}`, {
        method: 'PATCH',
        json: { divTasks: tasks },
      });
      setLive(res.provider);
      setDivTasks(parseDivTasks(res.provider.divTasks));
      onChanged();
      toast.success(t(locale, 'saved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setDivBusy(false);
    }
  }

  if (!open || !provider || !live) return null;

  async function reloadSubs() {
    const d = await api<{ subscriptions: SubscriptionItem[] }>(
      `/api/dicts/subscriptions?providerId=${encodeURIComponent(provider!.id)}&all=1`,
    );
    setSubs(d.subscriptions);
  }

  async function saveColor(next: string) {
    setColor(next);
    const res = await api<{ provider: DictItem }>(`/api/dicts/providers/${provider!.id}`, {
      method: 'PATCH',
      json: { color: next, colorDerived: false },
    });
    setLive(res.provider);
    onChanged();
  }

  async function useDerived() {
    const res = await api<{ provider: DictItem }>(`/api/dicts/providers/${provider!.id}`, {
      method: 'PATCH',
      json: { colorDerived: true },
    });
    setLive(res.provider);
    setColor(res.provider.color || colorFromProviderName(res.provider.name));
    onChanged();
  }

  async function addSub() {
    const n = name.trim();
    if (!n) return;
    try {
      await api('/api/dicts/subscriptions', {
        method: 'POST',
        json: {
          name: n,
          fee: Number(fee) || 0,
          currency,
          billingPeriod: period,
          providerId: provider!.id,
        },
      });
      setName('');
      setFee('0');
      toast.success(t(locale, 'created'));
      await reloadSubs();
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    }
  }

  async function onIcon(file: File | null) {
    if (!file) return;
    try {
      const icon = await makeAvatarIcon(file, 128);
      const data = await blobToBase64(icon);
      const res = await api<{ provider: DictItem }>(
        `/api/dicts/providers/${provider!.id}/icon`,
        { method: 'POST', json: { mime: 'image/png', data } },
      );
      setLive(res.provider);
      onChanged();
      toast.success(t(locale, 'saved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-xl sm:rounded-xl">
        <header className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <ProviderIcon
              name={live.name}
              color={live.color}
              iconUrl={live.iconUrl}
              size={28}
            />
            <h2 className="truncate text-sm font-semibold">{live.name}</h2>
          </div>
          <button type="button" className="rounded-lg p-1.5 hover:bg-muted" onClick={onClose}>
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="panel-scroll space-y-3 px-3 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-outline gap-1 text-[11px]"
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              {t(locale, 'uploadIcon')}
            </button>
            <ColorDerivedSwatch
              locale={locale}
              name={live.name}
              color={color}
              colorDerived={live.colorDerived}
              onPick={(hex) => void saveColor(hex)}
              onUseDerived={() => void useDerived()}
              size={28}
            />
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void onIcon(e.target.files?.[0] ?? null)}
            />
          </div>

          <div>
            <h3 className="text-section-label mb-2">{t(locale, 'quotaSlots')}</h3>
            <div className="mb-3 space-y-1.5 rounded-lg border border-border p-2">
              {QUOTA_SLOTS.map((n) => {
                const def = quotaDefs[n - 1];
                return (
                  <div key={n} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-10 shrink-0 text-[10px] text-muted-foreground">
                      Q{n}
                    </span>
                    <input
                      className="input h-8 min-w-[7rem] flex-1 py-1 text-xs"
                      placeholder={t(locale, 'quotaName')}
                      value={def?.name || ''}
                      onChange={(e) => {
                        const name = e.target.value;
                        setQuotaDefs((prev) => {
                          const next = [...prev];
                          const unit = next[n - 1]?.unit || '';
                          next[n - 1] = name.trim() ? { name, unit } : null;
                          return next;
                        });
                      }}
                    />
                    <input
                      className="input h-8 w-28 py-1 text-xs"
                      placeholder={t(locale, 'quotaUnit')}
                      value={def?.unit || ''}
                      onChange={(e) => {
                        const unit = e.target.value;
                        setQuotaDefs((prev) => {
                          const next = [...prev];
                          const name = next[n - 1]?.name || '';
                          next[n - 1] = name.trim() ? { name, unit } : null;
                          return next;
                        });
                      }}
                    />
                  </div>
                );
              })}
              <button
                type="button"
                className="btn-outline mt-1 text-[11px]"
                disabled={quotaBusy}
                onClick={() => void saveQuotaDefs(quotaDefs)}
              >
                {t(locale, 'save')}
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-section-label mb-2">{t(locale, 'divTasks')}</h3>
            <p className="mb-2 text-[10px] text-muted-foreground">{t(locale, 'divTasksHint')}</p>
            <div className="mb-3 space-y-1.5 rounded-lg border border-border p-2">
              <DivTaskList
                locale={locale}
                compact
                tasks={divTasks}
                onChange={setDivTasks}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  className="btn-outline text-[11px]"
                  disabled={divBusy}
                  onClick={() => void saveDivTasks(divTasks)}
                >
                  {divBusy ? t(locale, 'saving') : t(locale, 'save')}
                </button>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-section-label mb-2">{t(locale, 'subscriptions')}</h3>
            <div className="mb-2 flex flex-wrap gap-1.5">
              <input
                className="input min-w-[7rem] flex-1"
                placeholder={t(locale, 'name')}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void addSub();
                }}
              />
              <input
                className="input w-16"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                inputMode="decimal"
              />
              <select
                className="input w-auto"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                <option value="USD">USD</option>
                <option value="CNY">CNY</option>
                <option value="EUR">EUR</option>
              </select>
              <select
                className="input w-auto"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
              >
                <option value="month">{t(locale, 'periodMonth')}</option>
                <option value="year">{t(locale, 'periodYear')}</option>
                <option value="once">{t(locale, 'periodOnce')}</option>
              </select>
              <button type="button" className="btn-primary gap-1" onClick={() => void addSub()}>
                <Plus className="h-3.5 w-3.5" />
                {t(locale, 'add')}
              </button>
            </div>

            <ul className="overflow-hidden rounded-lg border border-border">
              {subs.length === 0 ? (
                <li className="px-3 py-6 text-center text-muted-foreground">
                  {t(locale, 'noData')}
                </li>
              ) : (
                subs.map((s) => (
                  <li
                    key={s.id}
                    className={`flex items-center gap-2 border-b border-border/70 px-2.5 py-1.5 last:border-0 ${
                      s.archived ? 'opacity-60' : ''
                    }`}
                  >
                    <span className="min-w-0 flex-1 truncate text-xs font-medium">
                      {s.label}
                      {s.archived ? (
                        <span className="ml-1.5 rounded bg-muted px-1 py-0.5 text-[10px] font-normal text-muted-foreground">
                          {t(locale, 'retired')}
                        </span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-red-600"
                      onClick={async () => {
                        if (!confirm(`${t(locale, 'delete')}「${s.name}」?`)) return;
                        await api(`/api/dicts/subscriptions/${s.id}`, {
                          method: 'DELETE',
                        });
                        await reloadSubs();
                        onChanged();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
