export type UserRole = 'admin' | 'user';

export type AuthUser = {
  id: number;
  code: string;
  username: string;
  displayName: string;
  email: string | null;
  role: UserRole;
  locale: string;
  themeId: string;
  timezone: string;
  hasApiToken: boolean;
  avatarOriginal: string | null;
  avatarIcon: string | null;
  avatarUpdatedAt: string | null;
};
