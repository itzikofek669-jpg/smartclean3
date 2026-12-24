/**
 * One window at a time. An iPhone presents no Modal while another is up or still
 * sliding away, and React Native does not ask again: the window is lost, its state
 * says that it is open, and the button that opens it does nothing until the screen
 * is left. The home screen has a queue for its many (useWindowQueue in app/home);
 * this is for one window that waits for the others of its screen.
 */
import { useEffect, useState } from 'react';

/** How long a Modal takes to slide away. */
export const MODAL_GONE_MS = 400;

/** False while something is up, and until it has been gone for MODAL_GONE_MS. */
export function useGone(up: boolean): boolean {
  const [gone, setGone] = useState(!up);
  if (up && gone) setGone(false);
  useEffect(() => {
    if (up) return;
    const id = setTimeout(() => setGone(true), MODAL_GONE_MS);
    return () => clearTimeout(id);
  }, [up]);
  return gone && !up;
}
