import { useState } from 'react';

/**
 * What an open form has shown him stays as it is for that opening (30.12.2026). What a
 * form opens on is followed live, and an order sent from another device, or a list read
 * once more, put another address, price or kind in a form he had read and was about to
 * send. What he says in the form is kept by the form, and is not this.
 *
 * `opening`: whose it is and which opening; '' while the form is shut. `whole`: is it an
 * answer yet? Until it is, what comes late still fills in.
 *
 * SHARED: byte-identical in the app (lib/useShown.ts) and on the website
 * (src/lib/useShown.ts).
 */
export function useShown<T>(opening: string, now: T, whole: boolean): T {
  const [held, hold] = useState<{ of: string; it: T } | null>(null);
  const keep = !opening ? null : held?.of === opening ? held : whole ? { of: opening, it: now } : null;
  if (keep !== held) hold(keep);
  return keep ? keep.it : now;
}
