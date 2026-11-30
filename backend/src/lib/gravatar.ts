import { createHash } from 'node:crypto';

type GravatarKind = 'user' | 'account';

/**
 * Gravatar avatar URL.
 * Hash is MD5 of trimmed lowercase email (Gravatar's canonical lookup).
 * SHA-256 is accepted by some endpoints but MD5 remains the reliable match
 * for existing profiles — e.g. lenik@bodz.net.
 */
export function gravatarUrl(
  emailOrLogin: string | null | undefined,
  fallbackId: string,
  size = 128,
  kind: GravatarKind = 'account',
): string {
  const trimmed = (emailOrLogin || '').trim().toLowerCase();
  const domain =
    kind === 'user' ? 'users.noreply.quotavault' : 'accounts.noreply.quotavault';
  const raw = trimmed.includes('@')
    ? trimmed
    : `${(trimmed || fallbackId.trim().toLowerCase() || 'id')}@${domain}`;
  const hash = createHash('md5').update(raw).digest('hex');
  return `https://www.gravatar.com/avatar/${hash}?s=${size}&d=identicon&r=g`;
}
