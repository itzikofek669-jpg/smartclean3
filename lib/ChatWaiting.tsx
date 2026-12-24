import React, { useEffect, useState } from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { T } from './LanguageContext';
import { nextWaitIn, waitsToSend } from './chatPending';
import { trNow } from './trNow';

/**
 * "Waiting to be sent" under one's own message that has not left the phone yet
 * (24.12.2026, rules in lib/chatPending), in every chat of the app. As on the
 * website.
 *
 *   <ChatWaiting pending={isMe && m.pending} createdAt={m.createdAt} />
 *
 * right after the bubble. The listener is asked with
 * `{ includeMetadataChanges: true }` and each row carries
 * `pending: d.metadata.hasPendingWrites`. That listener also answers when only
 * this changed: mark as read, scroll and ring only when `hasNewFromThem(snap)`
 * or the number of messages says so, never on every answer.
 */

/** Is this message still waiting? Redraws by itself when the time to say so comes. */
export function useWaitsToSend(pending: boolean, createdAt?: string): boolean {
  const [due, setDue] = useState(() => waitsToSend({ pending, createdAt }));
  useEffect(() => {
    if (!pending) return;
    const id = setTimeout(() => setDue(true), nextWaitIn([{ pending, createdAt }]) ?? 0);
    return () => { clearTimeout(id); setDue(false); };
  }, [pending, createdAt]);
  return pending && due;
}

export function ChatWaiting({ pending, createdAt, style }: { pending: boolean; createdAt?: string; style?: StyleProp<TextStyle> }) {
  'use no memo'; // texts follow a language switch — test/langCache.test.mjs
  const waits = useWaitsToSend(pending === true, typeof createdAt === 'string' ? createdAt : undefined);
  if (!waits) return null;
  return <T style={[{ fontSize: 11, lineHeight: 16, fontWeight: '700', color: '#64748B', marginTop: 2 }, style]}>{trNow('chatWaiting')}</T>;
}

type ChatSnap = { docChanges: () => { type: string; doc: { data: () => any } }[] };

/** Did this answer of the chat's listener bring a message of the other side's? Without `includeMetadataChanges` in the call: only what was added counts. */
export function hasNewFromThem(snap: ChatSnap, myUid: string): boolean {
  return snap.docChanges().some((c) => c.type === 'added' && c.doc.data()?.fromUid !== myUid);
}
