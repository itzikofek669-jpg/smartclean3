import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { auth } from './firebase';
import { getOrderAddresses, type OrderAddress } from './savedAddresses';

/**
 * His saved addresses for the order forms, the one they open on first (lib/savedAddresses
 * getOrderAddresses). One list for all of them, kept by the home screen: read ahead for
 * a client, so that a form opens on it and does not fill in a moment later; again each
 * time one opens; and `reread` after an order was sent.
 */
export interface OrderAddresses { rows: OrderAddress[] | null; reread: () => void }

/**
 * `rows`: null until they are here. A form stands on the first of them only while he has
 * not touched its address (30.12.2026): filled into it, a late answer went over what he
 * had typed meanwhile. And only for the account they were read for: a phone may be shared.
 */
export function useOrderAddresses(open: boolean, client: boolean): OrderAddresses {
  const [read, setRead] = useState<{ uid: string; rows: OrderAddress[] } | null>(null);
  const turn = useRef(0);
  const reread = useCallback(() => {
    const uid = auth.currentUser?.uid;
    const mine = ++turn.current;
    if (!uid) return;
    getOrderAddresses()
      .then((rows) => { if (mine === turn.current && auth.currentUser?.uid === uid) setRead({ uid, rows }); })
      .catch(() => {});
  }, []);
  useEffect(() => { if (client) reread(); }, [client, reread]);
  useEffect(() => { if (open) reread(); }, [open, reread]);
  const rows = read && read.uid === auth.currentUser?.uid ? read.rows : null;
  return useMemo(() => ({ rows, reread }), [rows, reread]);
}
