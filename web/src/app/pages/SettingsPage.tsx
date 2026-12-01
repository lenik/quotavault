import { useEffect, useRef, useState } from 'react';
import { Camera, Copy, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, setToken, type User, type VersionInfo } from '../lib/api';
import { fileToBase64, makeAvatarIcon, blobToBase64 } from '../lib/avatar';
import {
  THEME_GROUPS,
  applyTheme,
  themesByGroup,
  themeLabel,
} from '../lib/themes';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { TIMEZONES } from '../lib/quotas';
import { cn } from '../lib/cn';

type SettingsTab = 'profile' | 'security' | 'api' | 'about';

export function SettingsPage({
  user,
  locale,
  themeId,
  onLocale,
  onTheme,
  onUserUpdate,
}: {
  user: User;
  locale: Locale;
  themeId: string;
  onLocale: (l: Locale) => void;
  onTheme: (id: string) => void;
  onUserUpdate: (u: User) => void;
}) {
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [displayName, setDisplayName] = useState(user.displayName);
  const [email, setEmail] = useState(user.email || '');
  const [localTimezone, setLocalTimezone] = useState(user.timezone || 'UTC');
  const [localTheme, setLocalTheme] = useState(themeId);
  const [apiToken, setApiToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [version, setVersion] = useState<VersionInfo | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const grouped = themesByGroup();

  useEffect(() => {
    setDisplayName(user.displayName);
    setEmail(user.email || '');
    setLocalTimezone(user.timezone || 'UTC');
  }, [user.displayName, user.email, user.timezone]);

  useEffect(() => {
    const lang = locale === 'zh-CN' ? 'zh_CN' : 'en';
    void api<VersionInfo>(`/api/version?lang=${lang}`)
      .then(setVersion)
      .catch(() => setVersion(null));
  }, [locale]);

  useEffect(() => {
    setLocalTheme(themeId);
  }, [themeId]);

  async function saveProfile() {
    setBusy(true);
    try {
      const data = await api<{ user: User }>('/api/settings/profile', {
        method: 'PATCH',
        json: {
          displayName,
          email: email.trim() || null,
          themeId: localTheme,
          timezone: localTimezone,
          locale,
        },
      });
      applyTheme(data.user.themeId);
      onTheme(data.user.themeId);
      onLocale(data.user.locale?.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-US');
      onUserUpdate(data.user);
      toast.success(t(locale, 'saved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setBusy(false);
    }
  }

  async function onAvatarFile(file: File | null) {
    if (!file) return;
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
      const data = await api<{ user: User }>('/api/settings/avatar', {
        method: 'POST',
        json: {
          original: { mime: file.type || 'image/jpeg', data: originalData },
          icon: { mime: 'image/png', data: iconData },
        },
      });
      onUserUpdate(data.user);
      toast.success(t(locale, 'avatarSaved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeAvatar() {
    const custom =
      user.avatarIconUrl?.startsWith('/api/media/') ||
      user.avatarUrl?.startsWith('/api/media/');
    if (!custom) return;
    if (!confirm(t(locale, 'avatarRemoveConfirm'))) return;
    setAvatarBusy(true);
    try {
      const data = await api<{ user: User }>('/api/settings/avatar', { method: 'DELETE' });
      onUserUpdate(data.user);
      toast.success(t(locale, 'avatarRemoved'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function rotateToken() {
    if (user.hasApiToken && !confirm(t(locale, 'resetConfirm'))) return;
    try {
      const data = await api<{ token: string }>('/api/settings/api-token', { method: 'POST' });
      setApiToken(data.token);
      onUserUpdate({ ...user, hasApiToken: true });
      toast.success(t(locale, 'tokenCreated'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    }
  }

  async function savePassword() {
    if (newPassword !== confirmPassword) {
      toast.error(t(locale, 'passwordMismatch'));
      return;
    }
    setPwBusy(true);
    try {
      await api('/api/settings/password', {
        method: 'POST',
        json: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success(t(locale, 'passwordChanged'));
      setToken(null);
      window.location.href = '/';
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t(locale, 'fail'));
    } finally {
      setPwBusy(false);
    }
  }

  const hasCustomAvatar = Boolean(
    user.avatarIconUrl &&
      !user.avatarIconUrl.includes('gravatar.com') &&
      user.avatarIconUrl.startsWith('/api/media/'),
  );
  const preview = user.avatarIconUrl || user.avatarUrl || user.gravatarUrl || '';

  const tabs: { id: SettingsTab; key: 'tabProfile' | 'tabSecurity' | 'tabApi' | 'tabAbout' }[] = [
    { id: 'profile', key: 'tabProfile' },
    { id: 'security', key: 'tabSecurity' },
    { id: 'api', key: 'tabApi' },
    { id: 'about', key: 'tabAbout' },
  ];

  return (
    <div className="px-2.5 py-1.5 sm:px-4">
      <h1 className="mb-3 text-base font-semibold tracking-tight">{t(locale, 'settings')}</h1>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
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

        <div className="panel-scroll min-h-[22rem] space-y-3 px-3 py-3 sm:min-h-[26rem]">
          {tab === 'profile' && (
            <>
              <p className="text-sm text-muted-foreground">
                @{user.username} · {user.role}
              </p>

              <div className="flex items-center gap-4">
                <button
                  type="button"
                  className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-border bg-muted"
                  onClick={() => fileRef.current?.click()}
                  disabled={avatarBusy}
                  title={t(locale, 'changeAvatar')}
                >
                  <img
                    src={preview}
                    alt=""
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/45 py-1 text-[10px] text-white">
                    <Camera className="h-3 w-3" />
                    {avatarBusy ? '…' : t(locale, 'avatar')}
                  </span>
                </button>
                <div className="min-w-0 space-y-2">
                  <p className="text-size-meta text-muted-foreground">{t(locale, 'avatarHint')}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-outline px-3 py-1.5 text-sm"
                      disabled={avatarBusy}
                      onClick={() => fileRef.current?.click()}
                    >
                      {hasCustomAvatar ? t(locale, 'changeAvatar') : t(locale, 'uploadAvatar')}
                    </button>
                    {hasCustomAvatar && (
                      <button
                        type="button"
                        className="btn-ghost gap-1 px-2 py-1.5 text-sm text-red-600"
                        disabled={avatarBusy}
                        onClick={() => void removeAvatar()}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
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

              <label className="block space-y-1">
                <span className="text-size-meta text-muted-foreground">
                  {t(locale, 'displayName')}
                </span>
                <input
                  className="input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-size-meta text-muted-foreground">{t(locale, 'email')}</span>
                <input
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
                <p className="text-[11px] text-muted-foreground">{t(locale, 'emailHint')}</p>
              </label>
              <label className="block space-y-1">
                <span className="text-size-meta text-muted-foreground">{t(locale, 'locale')}</span>
                <select
                  className="input"
                  value={locale}
                  onChange={(e) => onLocale(e.target.value === 'zh-CN' ? 'zh-CN' : 'en-US')}
                >
                  <option value="en-US">English (en-US)</option>
                  <option value="zh-CN">中文 (zh-CN)</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-size-meta text-muted-foreground">
                  {t(locale, 'defaultTimezone')}
                </span>
                <select
                  className="input"
                  value={localTimezone}
                  onChange={(e) => setLocalTimezone(e.target.value)}
                >
                  {localTimezone && !TIMEZONES.includes(localTimezone) ? (
                    <option value={localTimezone}>{localTimezone}</option>
                  ) : null}
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  {t(locale, 'defaultTimezoneHint')}
                </p>
              </label>
              <div className="block space-y-1">
                <span className="text-size-meta text-muted-foreground">{t(locale, 'theme')}</span>
                <div
                  className="input max-h-48 overflow-y-auto panel-scroll !h-auto space-y-2 p-2"
                  onMouseLeave={() => applyTheme(localTheme)}
                >
                  {THEME_GROUPS.map((g) => (
                    <div key={g.id}>
                      <p className="px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {g.label}
                      </p>
                      <div className="flex flex-col gap-0.5">
                        {grouped[g.id].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={cn(
                              'rounded-lg px-2 py-1 text-left text-sm hover:bg-muted',
                              localTheme === opt.id && 'bg-muted font-medium',
                            )}
                            onMouseEnter={() => applyTheme(opt.id)}
                            onClick={() => {
                              setLocalTheme(opt.id);
                              applyTheme(opt.id);
                              onTheme(opt.id);
                            }}
                          >
                            {themeLabel(opt.id)}
                            <span className="ml-1 text-[10px] text-muted-foreground">
                              ({opt.tone})
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={() => void saveProfile()}
              >
                {t(locale, 'save')}
              </button>
            </>
          )}

          {tab === 'security' && (
            <>
              <label className="block space-y-1">
                <span className="text-size-meta text-muted-foreground">
                  {t(locale, 'currentPassword')}
                </span>
                <input
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-size-meta text-muted-foreground">
                  {t(locale, 'newPassword')}
                </span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-size-meta text-muted-foreground">
                  {t(locale, 'confirmPassword')}
                </span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="btn-primary"
                disabled={pwBusy || !currentPassword || !newPassword}
                onClick={() => void savePassword()}
              >
                {t(locale, 'changePassword')}
              </button>
            </>
          )}

          {tab === 'api' && (
            <>
              <p className="text-size-meta text-muted-foreground">{t(locale, 'apiTokenHelp')}</p>
              <p className="text-sm">
                {t(locale, 'tokenStatus')}:{' '}
                {user.hasApiToken ? t(locale, 'tokenReady') : t(locale, 'tokenNone')}
              </p>
              {apiToken && (
                <div className="flex items-center gap-2 rounded-xl bg-muted p-3">
                  <code className="flex-1 break-all font-mono text-xs">{apiToken}</code>
                  <button
                    type="button"
                    className="btn-outline shrink-0 gap-1 px-2 py-1"
                    onClick={async () => {
                      await navigator.clipboard.writeText(apiToken);
                      toast.success(t(locale, 'tokenCopied'));
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {t(locale, 'copy')}
                  </button>
                </div>
              )}
              <button type="button" className="btn-outline" onClick={() => void rotateToken()}>
                {user.hasApiToken ? t(locale, 'resetToken') : t(locale, 'genToken')}
              </button>
            </>
          )}

          {tab === 'about' && (
            <>
              <p className="text-sm">
                {t(locale, 'appVersion')}{' '}
                <span className="font-medium tabular-nums">
                  {version?.appVersion ?? '…'}
                </span>
              </p>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setShowHistory(true)}
              >
                {t(locale, 'versionHistory')}
              </button>
              {(version?.changelog ?? []).slice(0, 1).map((entry) => (
                <div key={entry.version} className="text-xs text-muted-foreground">
                  <div className="font-medium text-foreground">
                    {entry.version}
                    {entry.date ? (
                      <span className="ml-2 font-normal text-muted-foreground">
                        {entry.date}
                      </span>
                    ) : null}
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4">
                    {entry.changes.slice(0, 5).map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {showHistory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setShowHistory(false)}
        >
          <div
            className="max-h-[80vh] w-full max-w-lg overflow-auto rounded-2xl border border-border bg-card p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{t(locale, 'versionHistory')}</h2>
              <button
                type="button"
                className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                onClick={() => setShowHistory(false)}
                aria-label={t(locale, 'close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4">
              {(version?.changelog ?? []).map((entry) => (
                <div
                  key={`${entry.version}-${entry.date ?? ''}`}
                  className="border-t border-border pt-3 first:border-0 first:pt-0"
                >
                  <div className="font-medium">
                    {entry.version}
                    {entry.date ? (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {entry.date}
                      </span>
                    ) : null}
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                    {entry.changes.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
