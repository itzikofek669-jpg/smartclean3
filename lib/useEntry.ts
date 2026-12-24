import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { ENTRY_AFTER_MS, entryId, fixPlace, movePlace, newEntry, orderPlace } from './displayOrder';

/**
 * The entry the list of providers is ordered in (lib/displayOrder, decision 17):
 * the app started, or come back to after half an hour in the background. Heard
 * here and not on the home screen: a push can bring him back into a chat.
 */
let leftAt = 0;
const heard = new Set<() => void>();
AppState.addEventListener('change', (state) => {
  // A permission window passes through 'inactive' and back: that is not leaving.
  if (state === 'background') { leftAt = Date.now(); return; }
  if (state !== 'active' || !leftAt) return;
  const away = Date.now() - leftAt;
  leftAt = 0;
  if (away < ENTRY_AFTER_MS) return;
  newEntry();
  heard.forEach((tell) => tell());
});

type Point = { lat: number; lng: number };
const look = () => ({ entry: entryId(), place: orderPlace() });

/** `onNew`: another entry began while the screen was up. */
export function useEntry(onNew: () => void) {
  const [now, setNow] = useState(look);
  useEffect(() => {
    const tell = () => { onNew(); setNow(look()); };
    heard.add(tell);
    return () => { heard.delete(tell); };
  }, [onNew]);
  /** Where the client is, once known; null: no answer, or nothing that places him. */
  const found = useCallback((p: Point | null) => { fixPlace(p); setNow(look()); }, []);
  /** …and by his own press on the location button. */
  const moved = useCallback((p: Point) => { movePlace(p); setNow(look()); }, []);
  return { ...now, found, moved };
}
