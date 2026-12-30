import { useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { useBlocks } from './useBlocks';

const NOBODY: ReadonlySet<string> = new Set();

/** Is she a provider that clients are shown (as the list of the home screen)? Not known: no. */
async function stillBookable(id: string): Promise<boolean> {
  try {
    const d = (await getDoc(doc(db, 'users', id))).data();
    return d?.role === 'cleaner' && d.emailVerified !== false && d.blocked !== true;
  } catch {
    return false;
  }
}

/**
 * Of these providers, whom he can still book (30.12.2026): not one who left, is no longer
 * a provider or was blocked, by the management or between the two of them. Each is read
 * once while the screen is up; until the answer is here, and with no connection, she is
 * not among them. As the website's hooks/useStillBookable.
 */
export function useStillBookable(ids: readonly string[]): ReadonlySet<string> {
  const { hidden } = useBlocks();
  const [open, setOpen] = useState(NOBODY);
  const asked = useRef(new Set<string>());
  const key = [...new Set(ids)].sort().join(' ');
  useEffect(() => {
    for (const id of key.split(' ')) {
      if (!id || asked.current.has(id)) continue;
      asked.current.add(id);
      void stillBookable(id).then((yes) => { if (yes) setOpen((was) => new Set(was).add(id)); });
    }
  }, [key]);
  return hidden.size ? new Set([...open].filter((id) => !hidden.has(id))) : open;
}
