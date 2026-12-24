/**
 * Home while the role is not known (24.12.2026). It turned a circle with no
 * end, no word and no way out for one who opened the app with no reception, or
 * whose sign-up was cut in the middle. After four seconds it says which of the
 * two it is, with a way on. Never a guessed role (lib/resolveRole).
 *
 *   'wait'       the answer may still be on its way: the circle.
 *   'noNet'      nothing from the server: the phone's own copy, or a refusal.
 *   'noProfile'  the server answered: this account has no profile.
 *   'closed'     …and that the management closed it (`bans`, 24.12.2026).
 */
export const ROLE_WAIT_MS = 4000;
export type NoRole = 'wait' | 'noNet' | 'noProfile' | 'closed';

export function noRoleState(waited: boolean, answer: { exists: boolean; fromCache: boolean; banned?: boolean } | null): NoRole {
  if (!waited) return 'wait';
  if (!answer || answer.exists || answer.fromCache) return 'noNet';
  return answer.banned === true ? 'closed' : 'noProfile';
}
