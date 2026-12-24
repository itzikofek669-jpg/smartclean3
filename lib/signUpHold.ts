import { useSyncExternalStore } from 'react';

/**
 * A sign-up on its way (24.12.2026). The account is made first and signed in with
 * it, and the profile is written after: the layout took the form away to the home
 * screen at once, and the "confirm your email" gate covered it. A line that dropped
 * between the two left an account with no profile and nobody to say so. While this
 * is on, the form stays until the profile is saved, and can be sent again.
 */
let held = false;
const heard = new Set<() => void>();

export function holdForSignUp(on: boolean): void {
  if (held === on) return;
  held = on;
  heard.forEach(f => f());
}
export const signUpHeld = (): boolean => held;
export const onSignUpHold = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
export const useSignUpHeld = (): boolean => useSyncExternalStore(onSignUpHold, signUpHeld, signUpHeld);
