import React, { memo } from 'react';
import { useAppColors, useLanguage } from './LanguageContext';
import { chatNote, metBefore, type ChatReader } from './chatHours';
import type { ChatSide } from './chatNames';
import { Sentences } from './Sentences';
import { israelNow } from './urgentRequest';
import { useCleaningsWith } from './useCleaningsWith';
import { useNow } from './useNow';

/**
 * Until when a message rings the other side, and when it will again (Ofek, 2.1.2027: "תוסיף
 * הערה קטנה למטה בצאט עד מתי ניתן לשלוח הודעות"). Between a client and a provider and nobody
 * else, each about the other (lib/chatHours); nothing is blocked by it. `mine`: which of the
 * two this account is, `side`: the other's account. Nothing until both are read, nor while it
 * turns on the cleanings of the two, on the weekend and before it, or on whether she knows who
 * writes (`wrote`: the other side has written here; null until the messages are read), and these are not known; nor of an account
 * that the management blocked.
 *
 * Right over the writing line, in its white bar: it comes a moment after the chat opened, and
 * only the messages make room for it. What one writes in and presses stays where it is, and the
 * keyboard changes nothing in it. The bar's border is over the note, which covers the line's
 * own. `covered`: how long a recording takes stands over it, and its room stays. `shrinks`:
 * where the height is the screen's, a long one gives way before the writing line is pushed
 * under the keyboard.
 *
 * A part of its own: it is not worked out again with each letter. As the website's
 * components/ChatNote.
 */
export const ChatNote = memo(function ChatNote({ mine, side, otherUid, wrote, covered = false, shrinks = false }: {
  mine: 'client' | 'cleaner' | null; side: ChatSide | null; otherUid: string; wrote: boolean | null; covered?: boolean; shrinks?: boolean;
}) {
  const { t } = useLanguage();
  const C = useAppColors();
  const now = israelNow(new Date(useNow()));
  const who: ChatReader | null = side?.blocked === true ? null : mine === 'cleaner' && side?.role === 'client' ? 'client' : mine === 'client' && side?.role === 'cleaner' ? side : null;
  const cleanings = useCleaningsWith(otherUid);
  const note = chatNote(now, who, cleanings, t as any, metBefore(wrote, cleanings));
  return note && (
    <Sentences text={note} size={12} letters={{ color: C.textSub, fontWeight: '500' }} hidden={covered}
      style={{ paddingHorizontal: 8, paddingTop: 6, backgroundColor: C.white, borderTopWidth: 1, borderColor: C.blueBorder, marginBottom: -1, zIndex: 1, opacity: covered ? 0 : 1, flexShrink: shrinks ? 1 : 0, overflow: 'hidden' }} />
  );
});
