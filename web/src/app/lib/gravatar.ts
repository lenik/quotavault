/** Prefer server avatar URLs; fall back to Gravatar field. */
export function resolveAccountAvatarSrc(account: {
  avatarIconUrl?: string | null;
  avatarUrl?: string | null;
  gravatarUrl?: string | null;
}): string {
  return account.avatarIconUrl || account.avatarUrl || account.gravatarUrl || '';
}
