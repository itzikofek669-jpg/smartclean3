/**
 * Home while the role is not known (24.12.2026). It turned a circle with no
 * end, no word and no way out for one who opened the app with no reception, or
 * whose sign-up was cut in the middle. After four seconds it says which of the
 * two it is, with a way on. Never a guessed role (lib/resolveRole).
 *
 *   'wait'       the answer may still be on its way: the circle.
 *   'noNet'      nothing from the server: the phone's own copy, or a refusal.
 *   'noProfile'  the server answered: this account has no profile.
 */
export const ROLE_WAIT_MS = 4000;
export type NoRole = 'wait' | 'noNet' | 'noProfile';

export function noRoleState(waited: boolean, answer: { exists: boolean; fromCache: boolean } | null): NoRole {
  if (!waited) return 'wait';
  return answer && !answer.exists && !answer.fromCache ? 'noProfile' : 'noNet';
}
