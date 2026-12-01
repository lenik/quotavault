import { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, type Account, type DictItem, type SubscriptionItem } from '../lib/api';
import { blobToBase64, fileToBase64, makeAvatarIcon } from '../lib/avatar';
import { resolveAccountAvatarSrc } from '../lib/gravatar';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { toTimeInputValue } from '../lib/time';
import {
  currentPeriodFromStart,
  nowYearMonth,
  previewSubscription,
  startFromCurrentPeriod,
} from '../lib/subscriptionPeriod';
import {
  TIMEZONES,
  activeQuotaSlots,
  emptyQuotaValues,
  normalizeQuotaDefs,
  quotaKey,
  type QuotaKey,
} from '../lib/quotas';
import { parseDivTasks, type DivTask } from '../lib/divTasks';
import { DivTasksEditor } from './DivTasksEditor';
import { useEscClose } from '../hooks/useEscClose';

type FormState = {
  alias: string;
  categoryId: string;
  providerId: string;
  subscriptionTypeId: string;
  login: string;
  password: string;
  apiKey: string;
  billDay: number;
  billTime: string;
  /** Empty = inherit user default */
  timezone: string;
  startYearMonth: string;
  currentPeriod: number;
  autoRenew: boolean;
  quotaTotal: number;
  quotas: Record<QuotaKey, string>;
  notes: string;
  /** When false, account inherits subscription div tasks. */
  divOverride: boolean;
  divTasks: DivTask[];
};

function emptyQuotaStrings(): Record<QuotaKey, string> {
  const out = {} as Record<QuotaKey, string>;
  for (const k of Object.keys(emptyQuotaValues()) as QuotaKey[]) out[k] = '';
  return out;
}

const empty: FormState = {
  alias: '',
  categoryId: '',
  providerId: '',
  subscriptionTypeId: '',
  login: '',
  password: '',
  apiKey: '',
  billDay: 1,
  billTime: '00:00',
  timezone: '',
  startYearMonth: '',
  currentPeriod: 1,
  autoRenew: true,
  quotaTotal: 100,
  quotas: emptyQuotaStrings(),
  notes: '',
  divOverride: false,
  divTasks: [],
};

export function AccountModal({
  open,
  account,
  locale,
  categories,
  providers,
  subscriptions,
  userTimezone = 'UTC',
  onClose,
  onSaved,
}: {
  open: boolean;
  account: Account | null;
  locale: Locale;
  categories: DictItem[];
  providers: DictItem[];
  subscriptions: SubscriptionItem[];
  userTimezone?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<FormState>(empty);
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [tab, setTab] = useState<'account' | 'billing' | 'quotas' | 'tasks'>('account');
  const [liveAccount, setLiveAccount] = useState<Account | null>(account);
  const fileRef = useRef<HTMLInputElement>(null);
  const editing = Boolean(account);
  /** Only (re)hydrate when the modal opens for a given account — not when dict arrays refresh. */
  const hydratedKey = useRef<string | null>(null);
  useEscClose(open, onClose);

  useEffect(() => {
    if (!open) {
      hydratedKey.current = null;
      return;
    }
    const key = account?.id ?? '__new__';
    if (hydratedKey.current === key) return;
    hydratedKey.current = key;

    setLiveAccount(account);
    setTab('account');
    if (account) {
      setForm({
        alias: account.alias || '',
        categoryId: account.categoryId || '',
        providerId: account.providerId || '',
        subscriptionTypeId: account.subscriptionTypeId || '',
        login: account.login || '',
        password: '',
        apiKey: '',
        billDay: account.billDay,
        billTime: toTimeInputValue(account.billTime),
        timezone: account.timezoneOverride || '',
        startYearMonth: account.startYearMonth || '',
        currentPeriod: account.currentPeriod ?? 1,
        autoRenew: account.autoRenew !== false,
        quotaTotal: account.quotaTotal,
        quotas: (() => {
          const q = emptyQuotaStrings();
          if (account.quotas) {
            for (const k of Object.keys(q) as QuotaKey[]) {
              const v = account.quotas[k];
              q[k] = v == null ? '' : String(v);
            }
          }
          return q;
        })(),
        notes: account.notes || '',
        divOverride: account.divTasksInherited === false,
        divTasks:
          account.divTasksInherited === false
            ? parseDivTasks(account.divTasks)
            : [],
      });
    } else {
      const firstCat = categories[0]?.id || '';
      const firstProv =
        providers.find((p) => p.categoryId === firstCat)?.id || providers[0]?.id || '';
      const tz = userTimezone || 'UTC';
      setForm({
        ...empty,
        categoryId: firstCat,
        providerId: firstProv,
        billTime: '00:00',
        timezone: '',
        startYearMonth: nowYearMonth(tz),
        currentPeriod: 1,
        autoRenew: true,
        quotaTotal: 100,
        quotas: emptyQuotaStrings(),
        divOverride: false,
        divTasks: [],
      });
    }
  }, [open, account, categories, providers, userTimezone]);

  const filteredProviders = useMemo(
    () =>
      form.categoryId
        ? providers.filter((p) => p.categoryId === form.categoryId)
        : providers,
    [providers, form.categoryId],
  );

  const filteredSubscriptions = useMemo(
    () =>
      subscriptions.filter(
        (s) =>
          (!s.providerId || s.providerId === form.providerId) &&
          (!s.archived || s.id === form.subscriptionTypeId),
      ),
    [subscriptions, form.providerId, form.subscriptionTypeId],
  );

  const selectedSub = useMemo(
    () => subscriptions.find((s) => s.id === form.subscriptionTypeId) || null,
    [subscriptions, form.subscriptionTypeId],
  );

  const selectedProvider = useMemo(
    () => providers.find((p) => p.id === form.providerId) || null,
    [providers, form.providerId],
  );

  const providerQuotaDefs = useMemo(
    () => normalizeQuotaDefs(selectedProvider?.quotaDefs ?? account?.quotaDefs),
    [selectedProvider?.quotaDefs, account?.quotaDefs],
  );

  const activeSlots = useMemo(
    () => activeQuotaSlots(providerQuotaDefs),
    [providerQuotaDefs],
  );

  const effectiveTz = form.timezone || userTimezone || 'UTC';

  const subPreview = useMemo(
    () =>
      previewSubscription({
        startYearMonth: form.startYearMonth,
        billingPeriod: selectedSub?.billingPeriod,
        autoRenew: form.autoRenew,
        timezone: effectiveTz,
      }),
    [form.startYearMonth, form.autoRenew, effectiveTz, selectedSub?.billingPeriod],
  );

  if (!open) return null;

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'categoryId') {
        const list = providers.filter((p) => p.categoryId === value);
        if (!list.some((p) => p.id === f.providerId)) {
          next.providerId = list[0]?.id || '';
        }
      }
      if (key === 'providerId' && value) {
        const prov = providers.find((p) => p.id === value);
        if (prov?.categoryId) next.categoryId = prov.categoryId;
      }
      const billingPeriod =
        (key === 'subscriptionTypeId'
          ? subscriptions.find((s) => s.id === value)?.billingPeriod
          : subscriptions.find((s) => s.id === next.subscriptionTypeId)?.billingPeriod) ||
        'month';
      const nowYm = nowYearMonth(next.timezone || userTimezone || 'UTC');

      if (key === 'currentPeriod') {
        const start = startFromCurrentPeriod(Number(value), billingPeriod, nowYm);
        if (start) next.startYearMonth = start;
      } else if (
        key === 'startYearMonth' ||
        key === 'timezone' ||
        key === 'subscriptionTypeId' ||
        key === 'autoRenew'
      ) {
        const period = currentPeriodFromStart(
          String(next.startYearMonth),
          billingPeriod,
          nowYm,
          next.autoRenew,
        );
        if (period != null) next.currentPeriod = period;
      }
      return next;
    });
  }

  function setQuota(key: QuotaKey, value: string) {
    setForm((f) => ({ ...f, quotas: { ...f.quotas, [key]: value } }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        alias: form.alias.trim(),
        categoryId: form.categoryId || null,
        providerId: form.providerId || null,
        subscriptionTypeId: form.subscriptionTypeId || null,
        login: form.login.trim() || null,
        billDay: Number(form.billDay),
        billTime: form.billTime || '00:00',
        timezone: form.timezone.trim() || null,
        startYearMonth: form.startYearMonth.trim() || null,
        currentPeriod: Number(form.currentPeriod) || 1,
        autoRenew: form.autoRenew,
        quotaTotal: Number(form.quotaTotal),
        quotas: Object.fromEntries(
          activeSlots.map((n) => {
            const k = quotaKey(n);
            const raw = form.quotas[k];
            return [k, raw === '' || raw == null ? null : Math.max(0, Number(raw) || 0)];
          }),
        ),
        notes: form.notes || null,
        // null → inherit subscription; array → account override
        divTasks: form.divOverride
          ? form.divTasks.filter((d) => d.name.trim())
          : null,
      };
      // Password / API key: blank means keep existing when editing
      if (!editing || form.password) payload.password = form.password || null;
      if (!editing || form.apiKey) payload.apiKey = form.apiKey || null;

      if (editing && account) {
        await api(`/api/accounts/${account.id}`, { method: 'PATCH', json: payload });
        toast.success(t(locale, 'updated'));
      } else {
        await api('/api/accounts', { method: 'POST', json: payload });
        toast.success(t(locale, 'created'));
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!account) return;
    if (!confirm(`${t(locale, 'delete')}「${account.displayName}」?`)) return;
    await api(`/api/accounts/${account.id}`, { method: 'DELETE' });
    toast.success(t(locale, 'deleted'));
    onSaved();
    onClose();
  }

  const secretKeep = editing ? ` (${t(locale, 'keepBlank')})` : '';
  const avatarSrc = liveAccount ? resolveAccountAvatarSrc(liveAccount) : '';
  const hasCustomAvatar = Boolean(liveAccount?.hasCustomAvatar);

  async function onAvatarFile(file: File | null) {
    if (!file || !account) return;
    if (!file.type.startsWith('image/')) {
      toast.error(t(locale, 'avatarInvalid'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t(locale, 'avatarTooLarge'));
      return;
    }
    setAvatarBusy(true);
    try {
      const [originalData, iconBlob] = await Promise.all([
        fileToBase64(file),
        makeAvatarIcon(file, 128),
      ]);
      const iconData = await blobToBase64(iconBlob);
      const data = await api<{ account: Account }>(`/api/accounts/${account.id}/avatar`, {
        method: 'POST',
        json: {
          original: { mime: file.type || 'image/jpeg', data: originalData },
          icon: { mime: 'image/png', data: iconData },
        },
      });
      setLiveAccount(data.account);
      onSaved();
      toast.success(t(locale, 'avatarSaved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeAvatar() {
    if (!account || !hasCustomAvatar) return;
    if (!confirm(t(locale, 'avatarRemoveConfirm'))) return;
    setAvatarBusy(true);
    try {
      const data = await api<{ account: Account }>(`/api/accounts/${account.id}/avatar`, {
        method: 'DELETE',
      });
      setLiveAccount(data.account);
      onSaved();
      toast.success(t(locale, 'avatarRemoved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setAvatarBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <form
        onSubmit={submit}
        className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-xl sm:rounded-xl"
        lang="en-GB"
      >
        <header className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-lg font-semibold">
            {editing ? t(locale, 'editAccount') : t(locale, 'newAccount')}
          </h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-muted">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex gap-1 border-b border-border px-3 pt-2">
          {(
            [
              ['account', 'tabAccount'],
              ['billing', 'tabBilling'],
              ['quotas', 'tabQuotas'],
              ['tasks', 'tabTasks'],
            ] as const
          ).map(([id, key]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-t-lg px-2.5 py-1.5 text-xs font-medium transition ${
                tab === id
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {t(locale, key)}
            </button>
          ))}
        </div>

        <div className="panel-scroll min-h-[22rem] space-y-2 px-3 py-3 sm:min-h-[26rem]">
          {tab === 'account' && (
            <>
              {editing && liveAccount && (
                <div className="flex items-center gap-3 pb-1">
                  <button
                    type="button"
                    className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-border bg-muted"
                    onClick={() => fileRef.current?.click()}
                    disabled={avatarBusy}
                    title={t(locale, 'changeAvatar')}
                  >
                    {avatarSrc ? (
                      <img
                        src={avatarSrc}
                        alt=""
                        className="h-full w-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-sm font-semibold text-muted-foreground">
                        {(liveAccount.displayName || '?').slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/45 py-0.5 text-[9px] text-white">
                      <Camera className="h-2.5 w-2.5" />
                    </span>
                  </button>
                  <div className="min-w-0 space-y-1">
                    <p className="text-size-caption text-muted-foreground">
                      {t(locale, 'avatarHint')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        className="btn-outline px-2 py-1 text-[11px]"
                        disabled={avatarBusy}
                        onClick={() => fileRef.current?.click()}
                      >
                        {hasCustomAvatar ? t(locale, 'changeAvatar') : t(locale, 'uploadAvatar')}
                      </button>
                      {hasCustomAvatar && (
                        <button
                          type="button"
                          className="btn-ghost gap-1 px-1.5 py-1 text-[11px] text-red-600"
                          disabled={avatarBusy}
                          onClick={() => void removeAvatar()}
                        >
                          <Trash2 className="h-3 w-3" />
                          {t(locale, 'removeAvatar')}
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => void onAvatarFile(e.target.files?.[0] ?? null)}
                  />
                </div>
              )}

              <Field label={t(locale, 'alias')} hint={t(locale, 'nameOptional')}>
                <input
                  className="input"
                  value={form.alias}
                  onChange={(e) => set('alias', e.target.value)}
                  placeholder={form.login || undefined}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t(locale, 'category')}>
                  <select
                    className="input"
                    value={form.categoryId}
                    onChange={(e) => set('categoryId', e.target.value)}
                  >
                    <option value="">{t(locale, 'select')}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={t(locale, 'provider')}>
                  <select
                    className="input"
                    value={form.providerId}
                    onChange={(e) => set('providerId', e.target.value)}
                  >
                    <option value="">{t(locale, 'select')}</option>
                    {filteredProviders.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label={t(locale, 'subscriptionType')}>
                <select
                  className="input"
                  value={form.subscriptionTypeId}
                  onChange={(e) => set('subscriptionTypeId', e.target.value)}
                >
                  <option value="">{t(locale, 'select')}</option>
                  {filteredSubscriptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.archived ? `${s.label} (${t(locale, 'retired')})` : s.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t(locale, 'loginAccount')}>
                <input
                  className="input font-mono"
                  value={form.login}
                  onChange={(e) => set('login', e.target.value)}
                  autoComplete="off"
                />
              </Field>
              <Field label={`${t(locale, 'password')}${secretKeep}`}>
                <input
                  type="password"
                  className="input font-mono"
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  autoComplete="new-password"
                />
              </Field>
              <Field label={`${t(locale, 'apiKey')}${secretKeep}`}>
                <input
                  className="input font-mono"
                  value={form.apiKey}
                  onChange={(e) => set('apiKey', e.target.value)}
                  autoComplete="off"
                />
              </Field>
              <Field label={t(locale, 'notes')}>
                <textarea
                  className="input min-h-[72px] resize-y"
                  value={form.notes}
                  onChange={(e) => set('notes', e.target.value)}
                />
              </Field>
            </>
          )}

          {tab === 'billing' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label={`${t(locale, 'billDay')} (1-31)`}>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    className="input"
                    value={form.billDay}
                    onChange={(e) => set('billDay', Number(e.target.value))}
                  />
                </Field>
                <Field label={`${t(locale, 'resetTime')} (24h)`}>
                  <input
                    type="time"
                    className="input"
                    step={60}
                    lang="en-GB"
                    value={form.billTime}
                    onChange={(e) => set('billTime', e.target.value || '00:00')}
                  />
                </Field>
              </div>
              <Field
                label={t(locale, 'timezone')}
                hint={`${t(locale, 'timezoneInherit')}: ${userTimezone}`}
              >
                <select
                  className="input"
                  value={form.timezone}
                  onChange={(e) => set('timezone', e.target.value)}
                >
                  <option value="">{t(locale, 'timezoneInherit')}</option>
                  {form.timezone && !TIMEZONES.includes(form.timezone) ? (
                    <option value={form.timezone}>{form.timezone}</option>
                  ) : null}
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t(locale, 'startYearMonth')} hint={t(locale, 'startYearMonthHint')}>
                  <input
                    type="month"
                    className="input"
                    value={form.startYearMonth}
                    onChange={(e) => set('startYearMonth', e.target.value)}
                  />
                </Field>
                <Field label={t(locale, 'currentPeriod')}>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, subPreview.totalPeriods)}
                    className="input"
                    value={form.currentPeriod}
                    onChange={(e) =>
                      set(
                        'currentPeriod',
                        Math.min(
                          Math.max(1, subPreview.totalPeriods),
                          Math.max(1, Number(e.target.value) || 1),
                        ),
                      )
                    }
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label={t(locale, 'totalPeriods')}>
                  <input
                    className="input bg-muted"
                    readOnly
                    value={String(subPreview.totalPeriods)}
                  />
                </Field>
                <Field label={t(locale, 'expiresAt')}>
                  <input
                    className="input bg-muted"
                    readOnly
                    value={subPreview.expiresYearMonth || '—'}
                  />
                </Field>
              </div>
              <Field label={t(locale, 'autoRenew')}>
                <label className="flex h-9 items-center gap-2 rounded-lg border border-border px-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={form.autoRenew}
                    onChange={(e) => set('autoRenew', e.target.checked)}
                  />
                  <span className="text-sm">{t(locale, 'autoRenewOn')}</span>
                </label>
              </Field>
            </>
          )}

          {tab === 'quotas' && (
            <>
              <Field label={t(locale, 'quotaTotal')}>
                <input
                  type="number"
                  min={0}
                  step="any"
                  className="input"
                  value={form.quotaTotal}
                  onChange={(e) => set('quotaTotal', Number(e.target.value))}
                />
              </Field>
              {activeSlots.length > 0 ? (
                <div className="space-y-2 rounded-xl border border-border p-2.5">
                  <p className="text-size-meta font-medium text-muted-foreground">
                    {t(locale, 'quotaCapacity')}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {activeSlots.map((n) => {
                      const def = providerQuotaDefs[n - 1]!;
                      const k = quotaKey(n);
                      return (
                        <Field
                          key={k}
                          label={`${def.name}${def.unit ? ` (${def.unit})` : ''}`}
                        >
                          <input
                            type="number"
                            min={0}
                            step="any"
                            className="input"
                            value={form.quotas[k]}
                            onChange={(e) => setQuota(k, e.target.value)}
                          />
                        </Field>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <p className="py-6 text-center text-sm text-muted-foreground">—</p>
              )}
            </>
          )}

          {tab === 'tasks' && (
            <DivTasksEditor
              locale={locale}
              override={form.divOverride}
              tasks={form.divTasks}
              inherited={
                selectedProvider?.divTasks ?? account?.providerDivTasks ?? []
              }
              onOverrideChange={(override, seed) =>
                setForm((f) => ({
                  ...f,
                  divOverride: override,
                  divTasks: override ? seed : [],
                }))
              }
              onChange={(tasks) => setForm((f) => ({ ...f, divTasks: tasks }))}
            />
          )}
        </div>

        <footer className="flex items-center gap-2 border-t border-border px-4 py-3">
          {editing && (
            <button
              type="button"
              onClick={() => void remove()}
              className="rounded-xl px-3 py-2 text-sm text-red-600 hover:bg-red-50"
            >
              {t(locale, 'delete')}
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} className="btn-ghost">
              {t(locale, 'cancel')}
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? t(locale, 'saving') : t(locale, 'save')}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-size-meta font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="block text-size-caption text-muted-foreground">{hint}</span>}
    </label>
  );
}
