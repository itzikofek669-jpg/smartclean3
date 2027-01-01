import { useEffect, useRef } from 'react';

/**
 * Is something typed and not saved on a screen under this one (1.1.2027)? A provider's
 * personal link comes from outside, over the form of the profile or the line of a chat, and
 * the way to the home screen closed them with all that was in them. Each says here what it
 * holds, and the link's route asks before it goes (lib/linkAsk leaveLink), as does a push
 * that leads to the home screen (app/_layout navForNotification).
 */
const held = new Set<() => boolean>();

export const anyUnsaved = (): boolean => [...held].some((has) => has());

export function useUnsaved(has: () => boolean): void {
  const now = useRef(has);
  useEffect(() => { now.current = has; });
  useEffect(() => {
    const ask = () => now.current();
    held.add(ask);
    return () => { held.delete(ask); };
  }, []);
}
