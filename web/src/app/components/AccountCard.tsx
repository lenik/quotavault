import {
  Calendar,
  CalendarClock,
  Check,
  Copy,
  FileKey,
  Gauge,
  KeyRound,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Account } from '../lib/api';
import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { formatTime24 } from '../lib/time';
import { progressFillColor, resolveProviderBg } from '../lib/colorFromName';
import { ProviderIcon } from './ProviderIcon';
import { UsageSlider } from './UsageSlider';
import { useRowContextMenu, type ContextMenuItem } from './RowContextMenu';
import type { GroupMode } from './GroupByToggle';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';

async function copyField(
  locale: Locale,
  accountId: string,
  field: 'login' | 'password' | 'apiKey',
  label: string,
) {
  const { value } = await api<{ value: string | null }>(
    `/api/accounts/${accountId}/reveal/${field}`,
    { method: 'POST' },
  );
  if (!value) {
    toast.error(`${label} ${t(locale, 'emptySecret')}`);
    return;
  }
  await navigator.clipboard.writeText(value);
  toast.success(`${t(locale, 'copied')} ${label}`);
}

function BareIcon({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}

export function AccountCard({
  account,
  locale,
  groupMode = 'none',
  onEdit,
  onUsageChanged,
  onOpenUsage,
  onCheckin,
}: {
  account: Account;
  locale: Locale;
  groupMode?: GroupMode;
  onEdit: () => void;
  onUsageChanged: () => void;
  onOpenUsage?: () => void;
  onCheckin?: () => void;
}) {
  const { cycle } = account;
  const showLoginTip = Boolean(account.alias && account.login && account.alias !== account.login);

  async function bump(delta: number) {
    await api(`/api/accounts/${account.id}/usage`, {
      method: 'POST',
      json: { mode: 'add', amount: delta },
    });
    onUsageChanged();
  }

  async function setUsed(amount: number) {
    await api(`/api/accounts/${account.id}/usage`, {
      method: 'POST',
      json: { mode: 'set', amount },
    });
    onUsageChanged();
  }

  async function deleteAccount() {
    if (!confirm(`${t(locale, 'delete')}「${account.displayName}」?`)) return;
    await api(`/api/accounts/${account.id}`, { method: 'DELETE' });
    toast.success(t(locale, 'deleted'));
    onUsageChanged();
  }

  const menuItems: ContextMenuItem[] = [
    { type: 'item', label: t(locale, 'edit'), onSelect: onEdit },
    ...(onOpenUsage
      ? [{ type: 'item' as const, label: t(locale, 'navUsage'), onSelect: onOpenUsage }]
      : []),
    ...(onCheckin
      ? [{ type: 'item' as const, label: t(locale, 'checkin'), onSelect: onCheckin }]
      : []),
    { type: 'sep' },
    {
      type: 'item',
      label: t(locale, 'markUseUp'),
      onSelect: () => void setUsed(account.quotaTotal),
    },
    { type: 'item', label: t(locale, 'resetUsage'), onSelect: () => void setUsed(0) },
    { type: 'sep' },
    {
      type: 'item',
      label: t(locale, 'delete'),
      danger: true,
      onSelect: () => void deleteAccount(),
    },
  ];
  const { onContextMenu, menu } = useRowContextMenu(menuItems);

  return (
    <>
      <article
        className={cn(
          'group relative flex flex-col gap-2 rounded-xl border bg-card p-3 shadow-sm transition-shadow hover:shadow-md',
          cycle.preferUse ? 'border-orange-500/80 ring-2 ring-orange-500/25' : 'border-border',
        )}
        onContextMenu={onContextMenu}
        onDoubleClick={onEdit}
      >
        {cycle.preferUse && (
          <span className="absolute -top-2.5 right-3 rounded-md bg-orange-500 px-2 py-0.5 text-[11px] font-semibold text-white shadow-sm">
            {t(locale, 'preferBadge')}
          </span>
        )}

        <header className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <img
              src={account.avatarIconUrl || account.avatarUrl || account.gravatarUrl || ''}
              alt=""
              className="mt-0.5 h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-border/60"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-0.5">
                <h3 className="truncate text-sm font-semibold tracking-tight text-color-heading">
                  {account.displayName}
                </h3>
                {(account.login || account.loginMasked) && (
                  <BareIcon
                    title={account.login || account.loginMasked || t(locale, 'loginAccount')}
                    onClick={() =>
                      void copyField(
                        locale,
                        account.id,
                        'login',
                        t(locale, 'loginAccount'),
                      )
                    }
                  >
                    <Copy className="h-3 w-3" />
                  </BareIcon>
                )}
                {account.hasPassword && (
                  <BareIcon
                    title={t(locale, 'password')}
                    onClick={() =>
                      void copyField(locale, account.id, 'password', t(locale, 'password'))
                    }
                  >
                    <KeyRound className="h-3 w-3" />
                  </BareIcon>
                )}
                {account.hasApiKey && (
                  <BareIcon
                    title={t(locale, 'apiKey')}
                    onClick={() =>
                      void copyField(locale, account.id, 'apiKey', t(locale, 'apiKey'))
                    }
                  >
                    <FileKey className="h-3 w-3" />
                  </BareIcon>
                )}
              </div>
              {showLoginTip && (
                <p className="truncate text-[11px] text-muted-foreground">{account.login}</p>
              )}
              {groupMode !== 'provider' && (
                <p
                  className="mt-0.5 inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-size-meta text-foreground/80"
                  style={{
                    background: resolveProviderBg(
                      account.provider,
                      account.providerColor,
                      account.providerColorDerived,
                    ),
                  }}
                >
                  <ProviderIcon
                    name={account.provider}
                    color={account.providerColor}
                    iconUrl={account.providerIconUrl}
                    size={14}
                  />
                  <span className="truncate">
                    {[
                      account.provider,
                      groupMode === 'category' ? null : account.category,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </span>
                </p>
              )}
              {account.subscriptionLabel && (
                <p className="truncate text-size-caption text-muted-foreground">
                  {account.subscriptionLabel}
                </p>
              )}
            </div>
          </div>
          <div>
            {onOpenUsage && (
              <BareIcon title={t(locale, 'navUsage')} onClick={onOpenUsage}>
                <Gauge className="h-4 w-4" />
              </BareIcon>
            )}
            {onCheckin && (
              <BareIcon title={t(locale, 'checkin')} onClick={onCheckin}>
                <Check className="h-4 w-4" />
              </BareIcon>
            )}
          </div>
        </header>

        <UsageSlider
          used={account.quotaUsed}
          quota={account.quotaTotal}
          color={progressFillColor(
            account.category,
            account.categoryColor,
            account.categoryColorDerived,
          )}
          onCommit={(next) => void setUsed(next)}
          onBump={(delta) => void bump(delta)}
        />

        <div className="flex items-center justify-between gap-2 text-size-meta">
          <span className="text-muted-foreground">
            {t(locale, 'billDay')} {account.billDay} · {formatTime24(account.billTime)}
            {account.timezone && account.timezone !== 'UTC' ? ` · ${account.timezone}` : ''}
          </span>
          <span
            className={cn(
              'ml-auto text-right font-medium tabular-nums',
              cycle.preferUse ? 'text-orange-600' : 'text-foreground',
            )}
          >
            {account.countdown}
          </span>
        </div>
        {(account.startYearMonth ||
          account.currentPeriod != null ||
          account.expiresDate ||
          account.expiresAt) && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-size-caption text-muted-foreground">
            <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
              {account.startYearMonth ? (
                <span
                  className="inline-flex items-center gap-1"
                  title={t(locale, 'startYearMonth')}
                >
                  <Calendar className="h-3 w-3 opacity-70" aria-hidden />
                  {account.startYearMonth}
                </span>
              ) : null}
              {account.currentPeriod != null ? (
                <span
                  className="inline-flex items-center gap-1"
                  title={t(locale, 'currentPeriod')}
                >
                  <Layers className="h-3 w-3 opacity-70" aria-hidden />
                  {account.currentPeriod}
                  {account.totalPeriods != null ? `/${account.totalPeriods}` : ''}
                </span>
              ) : null}
            </span>
            {account.expiresDate || account.expiresAt ? (
              <span
                className="inline-flex items-center gap-1 tabular-nums"
                title={t(locale, 'expiresAt')}
              >
                <CalendarClock className="h-3 w-3 opacity-70" aria-hidden />
                {account.expiresDate || account.expiresAt?.slice(0, 10)}
              </span>
            ) : null}
          </div>
        )}
      </article>
      {menu}
    </>
  );
}
