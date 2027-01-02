import { AppState } from 'react-native';

/**
 * Calls `fn`, once, when the app has been in front for `ms` (Ofek, 2.1.2027: who came in and
 * the window of a cancellation opened before him knows of it, and is not rung about it in the
 * morning). A phone that was put down locks by itself, and the app is in front no more.
 * What it returns stops the wait. The website's own: src/lib/looking.ts.
 */
export function whenInFront(fn: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const look = (state: string | null) => {
    if (timer) clearTimeout(timer);
    timer = state === 'active' ? setTimeout(() => { stop(); fn(); }, ms) : undefined;
  };
  const sub = AppState.addEventListener('change', look);
  const stop = () => { if (timer) clearTimeout(timer); timer = undefined; sub.remove(); };
  look(AppState.currentState);
  return stop;
}
