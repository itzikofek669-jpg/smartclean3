/**
 * Has a live list been answered at all? (24.12.2026)
 *
 * SHARED: byte-identical in the app (lib/listLoad.ts) and on the website
 * (src/lib/listLoad.ts). Pure, and imports nothing.
 *
 * With no reception the first answer is the device's own copy, which is empty,
 * and after an error there is no answer at all. Both were drawn as "no messages
 * yet", "no bookings", "no jobs", to people who had them. Empty is said only on
 * the word of the server; until then the screen shows that it is loading, and
 * after LIST_WAIT_MS, or an error, that it did not load, with "try again".
 *
 *   const watch = listWatch(setLoad);
 *   const unsub = onSnapshot(q, { includeMetadataChanges: true },
 *     (snap) => { setRows(…); watch.heard(snap); }, () => watch.lost());
 *   return () => { watch.stop(); unsub(); };
 *
 * The listener has to be asked with `{ includeMetadataChanges: true }`: a server
 * answer equal to the device's empty copy never comes otherwise. "Try again" has
 * to listen anew: after an error the old listener is dead. What is already on
 * screen stays, whatever is said here: it is for an empty list only.
 */
export type ListLoad = 'wait' | 'ready' | 'failed';

/** How long an empty screen may say "loading". A later answer still replaces it. */
export const LIST_WAIT_MS = 4000;

export interface ListSnap { empty: boolean; metadata: { fromCache: boolean } }

/** Is this an answer? The device's own copy is one only when there is something in it. */
export const isAnswer = (snap: ListSnap): boolean => !snap.metadata.fromCache || !snap.empty;

export interface ListWatch {
  heard: (snap: ListSnap) => void;
  /** The listener ended with an error. */
  lost: () => void;
  stop: () => void;
}

/** One listener's own watch. `say` hears each change, and never the starting 'wait'. */
export function listWatch(say: (state: ListLoad) => void, ms: number = LIST_WAIT_MS): ListWatch {
  let state: ListLoad = 'wait';
  let stopped = false;
  const to = (next: ListLoad) => {
    if (stopped || next === state) return;
    state = next;
    say(next);
  };
  const id = setTimeout(() => { if (state === 'wait') to('failed'); }, ms);
  return {
    heard: (snap) => { if (isAnswer(snap)) { clearTimeout(id); to('ready'); } },
    lost: () => { clearTimeout(id); to('failed'); },
    stop: () => { stopped = true; clearTimeout(id); },
  };
}
