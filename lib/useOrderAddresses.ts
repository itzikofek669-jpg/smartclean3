import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { auth } from './firebase';
import { useKept } from './homeRooms';
import { orderRows, readAddresses, type AddressRead, type OrderAddress } from './savedAddresses';

/**
 * His saved addresses for the order forms, the one they open on first (lib/savedAddresses
 * orderRows). One list for all of them, kept by the home screen: read ahead for a client,
 * so that a form opens on it and does not fill in a moment later; again each time one
 * opens, or when he ordered to an address it does not have; and `reread` after one was
 * saved. Which of them is first goes by what is remembered now: right after an order the
 * next form stood on the address of the one before it (30.12.2026).
 */
export interface OrderAddresses { rows: OrderAddress[] | null; reread: () => void }

/**
 * `rows`: null until they are here. A form stands on the first of them only while he has
 * not touched its address (30.12.2026): filled into it, a late answer went over what he
 * had typed meanwhile. And only for the account they were read for: a phone may be shared.
 */
export function useOrderAddresses(open: boolean, client: boolean): OrderAddresses {
  const [read, setRead] = useState<{ uid: string; it: AddressRead } | null>(null);
  const turn = useRef(0);
  const reread = useCallback(() => {
    const uid = auth.currentUser?.uid;
    const mine = ++turn.current;
    if (!uid) return;
    readAddresses()
      .then((it) => { if (mine === turn.current && auth.currentUser?.uid === uid) setRead({ uid, it }); })
      .catch(() => {});
  }, []);
  useEffect(() => { if (client) reread(); }, [client, reread]);
  useEffect(() => { if (open) reread(); }, [open, reread]);
  const uid = auth.currentUser?.uid;
  const it = read && read.uid === uid ? read.it : null;
  const kept = useKept();
  const last = kept.uid && kept.uid === uid ? kept : undefined;
  const elsewhere = !!it && !!last?.orderAddress && it.last.orderAddress !== last.orderAddress && !it.all.some((a) => a.address === last.orderAddress);
  useEffect(() => { if (elsewhere) reread(); }, [elsewhere, reread]);
  const rows = useMemo(() => it && orderRows(it, last), [it, last]);
  return useMemo(() => ({ rows, reread }), [rows, reread]);
}
