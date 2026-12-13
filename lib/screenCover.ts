import { useEffect, useSyncExternalStore } from 'react';

/**
 * Which full-screen gates are covering the screens right now.
 *
 * EmailVerifyGate, LocationGate and VersionGate are drawn over the Stack, not
 * instead of it, so the home screen stays mounted underneath and keeps running.
 * A React Native Modal opens in a native window of its own, above them: a newly
 * registered cleaner met the board help on top of "verify your email" — and it
 * was marked as read, so she never saw it once she was in. Home holds its own
 * windows (the help, the calendar offer, the urgent request, the location
 * prompt) while any gate is up.
 */
const up = new Set<string>();
const listeners = new Set<() => void>();
let covered = false;

function setCover(name: string, on: boolean) {
  if (up.has(name) === on) return;
  if (on) up.add(name); else up.delete(name);
  covered = up.size > 0;
  listeners.forEach(l => l());
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const snapshot = () => covered;

/** A gate says whether it is up. Call it before the gate's early `return null`. */
export function useCoverScreen(name: string, on: boolean): void {
  useEffect(() => {
    setCover(name, on);
    return () => setCover(name, false);
  }, [name, on]);
}

/** True while any gate covers the screens. */
export function useScreenCovered(): boolean {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
