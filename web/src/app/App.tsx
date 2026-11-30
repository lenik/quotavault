import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { api, getToken, setToken, type User } from './lib/api';
import { applyTheme, DEFAULT_THEME } from './lib/themes';
import { normalizeLocale, type Locale, t } from './lib/i18n';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AccountsPage } from './pages/AccountsPage';
import { UsagePage } from './pages/UsagePage';
import { DictsPage } from './pages/DictsPage';
import { SettingsPage } from './pages/SettingsPage';
import { AppShell } from './layout/AppShell';

const LOCALE_KEY = 'qv_locale';
const THEME_KEY = 'qv_theme';

function readGuestLocale(): Locale {
  const saved = localStorage.getItem(LOCALE_KEY);
  if (saved) return normalizeLocale(saved);
  return 'en-US';
}

function readGuestTheme(): string {
  return localStorage.getItem(THEME_KEY) || DEFAULT_THEME;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [locale, setLocale] = useState<Locale>(readGuestLocale);
  const [themeId, setThemeId] = useState(readGuestTheme);

  useEffect(() => {
    applyTheme(themeId);
  }, [themeId]);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    void api<{ user: User }>('/api/auth/me')
      .then((data) => {
        setUser(data.user);
        const nextTheme = data.user.themeId || DEFAULT_THEME;
        const nextLocale = normalizeLocale(data.user.locale);
        setThemeId(nextTheme);
        setLocale(nextLocale);
        localStorage.setItem(THEME_KEY, nextTheme);
        localStorage.setItem(LOCALE_KEY, nextLocale);
      })
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  async function persistPrefs(next: { locale?: Locale; themeId?: string }) {
    if (next.locale) {
      setLocale(next.locale);
      localStorage.setItem(LOCALE_KEY, next.locale);
    }
    if (next.themeId) {
      setThemeId(next.themeId);
      applyTheme(next.themeId);
      localStorage.setItem(THEME_KEY, next.themeId);
    }
    if (!user) return;
    try {
      const data = await api<{ user: User }>('/api/settings/profile', {
        method: 'PATCH',
        json: {
          ...(next.locale ? { locale: next.locale } : {}),
          ...(next.themeId ? { themeId: next.themeId } : {}),
        },
      });
      setUser(data.user);
    } catch {
      /* local only */
    }
  }

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      /* ignore */
    }
    setToken(null);
    setUser(null);
  }

  if (booting) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-muted-foreground">
        {t(locale, 'boot')}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-dvh bg-background">
        <LoginPage
          locale={locale}
          themeId={themeId}
          onLocale={(l) => void persistPrefs({ locale: l })}
          onTheme={(id) => void persistPrefs({ themeId: id })}
          onAuthed={(u) => {
            setUser(u);
            const nextTheme = u.themeId || themeId || DEFAULT_THEME;
            const nextLocale = normalizeLocale(u.locale);
            setThemeId(nextTheme);
            setLocale(nextLocale);
            applyTheme(nextTheme);
            localStorage.setItem(LOCALE_KEY, nextLocale);
            localStorage.setItem(THEME_KEY, nextTheme);
          }}
        />
      </div>
    );
  }

  return (
    <Routes>
      <Route
        element={
          <AppShell
            user={user}
            locale={locale}
            themeId={themeId}
            onLocale={(l) => void persistPrefs({ locale: l })}
            onTheme={(id) => void persistPrefs({ themeId: id })}
            onLogout={() => void logout()}
          />
        }
      >
        <Route
          path="/"
          element={<DashboardPage locale={locale} userTimezone={user.timezone || 'UTC'} />}
        />
        <Route
          path="/accounts"
          element={<AccountsPage locale={locale} userTimezone={user.timezone || 'UTC'} />}
        />
        <Route path="/usage" element={<UsagePage locale={locale} />} />
        <Route path="/dicts" element={<DictsPage locale={locale} />} />
        <Route
          path="/settings"
          element={
            <SettingsPage
              user={user}
              locale={locale}
              themeId={themeId}
              onLocale={(l) => void persistPrefs({ locale: l })}
              onTheme={(id) => void persistPrefs({ themeId: id })}
              onUserUpdate={setUser}
            />
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
