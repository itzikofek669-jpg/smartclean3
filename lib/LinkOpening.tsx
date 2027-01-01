import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { doc, getDocFromServer, type DocumentSnapshot } from 'firebase/firestore';
import { auth, db } from './firebase';
import { ListNotLoaded } from './ListNotLoaded';
import { pairId } from './chatBlock';
import { linkShows, onLinkAsk, takeLinkAsk, type LinkAsk } from './linkAsk';
import { logError } from './logError';
import { trNow } from './trNow';
import { within } from './within';

/** A personal link that was pressed (lib/linkAsk, 1.1.2027), for the screen in front while it may be taken (`on`), until `done`. */
export function useLinkAsk(on: boolean): [LinkAsk | null, () => void] {
  const [link, setLink] = useState<LinkAsk | null>(null);
  useFocusEffect(useCallback(() => {
    if (!on) return;
    const take = () => { const ask = takeLinkAsk(Date.now()); if (ask) setLink(ask); };
    take();
    return onLinkAsk(take);
  }, [on]));
  const done = useCallback(() => setLink(null), []);
  return [link, done];
}

/** No answer by then, and the read did not come: it is said, with "try again". */
const READ_MS = 10_000;

/**
 * Whose link it is, for whoever is signed in: her own document, and the thread of the two for
 * a block, both from the server. null: not one that he is shown.
 */
export async function readLinked(id: string): Promise<DocumentSnapshot | null> {
  const me = auth.currentUser?.uid ?? '';
  const [her, pair] = await within(READ_MS, Promise.all([
    getDocFromServer(doc(db, 'users', id)),
    id === me ? null : getDocFromServer(doc(db, 'chats', pairId(id, me))),
  ]));
  return linkShows(her.data(), pair?.data()) ? her : null;
}

/**
 * Inside her profile's own frame, until she is read (`find`): then `onHere`, and the profile
 * itself. Not there for this reader, or no id in the link: said, and the home. A read that
 * failed is not that: "try again", and the link is still here. The website's twin is
 * components/LinkOpening.
 */
export default function LinkOpening({ id, find, onHere, onClose }: {
  id: string; find: (id: string, still: () => boolean) => Promise<any>; onHere: (her: any) => void; onClose: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const now = useRef({ find, onHere, onClose });
  useEffect(() => { now.current = { find, onHere, onClose }; });
  useEffect(() => {
    let on = true;
    (id ? now.current.find(id, () => on) : Promise.resolve(null)).then((her) => {
      if (!on) return;
      if (her) now.current.onHere(her);
      else Alert.alert('', trNow('cleanerNotFound'), [{ text: trNow('closeBtn'), onPress: () => now.current.onClose() }]);
    }).catch((err) => { if (on) { logError('link:read', err); setFailed(true); } });
    return () => { on = false; };
  }, [id, attempt]);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      {failed
        ? <ListNotLoaded onAgain={() => { setFailed(false); setAttempt((n) => n + 1); }} />
        : <ActivityIndicator size="large" color="#10B981" />}
    </View>
  );
}
