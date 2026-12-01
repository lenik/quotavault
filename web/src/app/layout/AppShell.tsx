import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import {
  BookMarked,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  WalletCards,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { ThemeLocaleSwitchers } from '../components/ThemeLocaleSwitchers';
import type { Locale } from '../lib/i18n';
import { t } from '../lib/i18n';
import { cn } from '../lib/cn';
import type { User } from '../lib/api';

const NAV = [
  { to: '/', icon: LayoutDashboard, key: 'navBoard' as const, end: true },
  { to: '/accounts', icon: WalletCards, key: 'navAccounts' as const },
  { to: '/usage', icon: Gauge, key: 'navUsage' as const },
  { to: '/dicts', icon: BookMarked, key: 'navDicts' as const },
  { to: '/settings', icon: Settings, key: 'navSettings' as const },
];

export function AppShell({
  user,
  locale,
  themeId,
  onLocale,
  onTheme,
  onLogout,
}: {
  user: User;
  locale: Locale;
  themeId: string;
  onLocale: (l: Locale) => void;
  onTheme: (id: string) => void;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false);

  const nav = (
    <>
      <div className="mb-4 flex items-center gap-2 px-1.5">
        <Logo size={28} />
        <div className="min-w-0">
          <p className="truncate text-xs font-bold tracking-tight">{t(locale, 'brand')}</p>
          <p className="truncate text-[10px] text-muted-foreground">@{user.username}</p>
        </div>
        <button
          type="button"
          className="ml-auto rounded-lg p-1.5 text-muted-foreground hover:bg-muted lg:hidden"
          onClick={() => setOpen(false)}
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex flex-1 flex-col gap-0.5">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )
            }
          >
            <item.icon className="h-3.5 w-3.5 shrink-0" />
            {t(locale, item.key)}
          </NavLink>
        ))}
      </nav>

    <div className="flex items-center justify-end px-1">
        <ThemeLocaleSwitchers
          locale={locale}
          themeId={themeId}
          onLocale={onLocale}
          onTheme={onTheme}
        />
      </div>
      <div className="mt-auto space-y-1.5 border-t border-border pt-2">
        <div className="flex items-center gap-1.5 px-1">
          <img
            src={user.avatarIconUrl || user.avatarUrl || user.gravatarUrl || ''}
            alt=""
            className="h-7 w-7 shrink-0 rounded-md object-cover ring-1 ring-border"
            referrerPolicy="no-referrer"
          />
          <p className="min-w-0 flex-1 truncate text-xs font-medium">
            {user.displayName || user.username}
          </p>
          <button
            type="button"
            title={t(locale, 'logout')}
            aria-label={t(locale, 'logout')}
            onClick={onLogout}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex min-h-dvh bg-surface-page app-shell">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 z-30 hidden h-dvh w-[188px] shrink-0 flex-col overflow-visible border-r border-border bg-card/80 px-2 py-3 backdrop-blur lg:flex">
        {nav}
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[min(188px,80vw)] flex-col border-r border-border bg-card px-2 py-3 shadow-xl">
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-card/90 px-2.5 py-2 backdrop-blur lg:hidden">
          <button
            type="button"
            className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-muted"
            onClick={() => setOpen(true)}
            aria-label="Menu"
          >
            <Menu className="h-4 w-4" />
          </button>
          <Logo size={22} />
          <span className="truncate text-xs font-bold">{t(locale, 'brand')}</span>
        </header>
        <main className="min-w-0 flex-1 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
