import { chatPreview } from './chatPreview';
import { trLang, trNow } from './trNow';

/**
 * A chat message as a screen reader says it (24.12.2026). On screen the side and
 * the colour tell who wrote; VoiceOver read the bare words, and a photo not at all.
 * The website says the same (pages/Messages.tsx).
 */
export interface SpokenLine { id?: string; fromUid?: unknown; type?: unknown; text?: unknown }

/** What the message says; a photo, a recording and a Bit payment by their names. */
const saidIn = (m: SpokenLine): string => (m.type === 'bit_payment' ? trNow('payBit')
  : chatPreview(m.type === 'image' ? '📷' : m.type === 'audio' ? '🎤' : String(m.text ?? ''), trLang()));

/**
 * "דנה: אני בדרך". `shown`: the text as it stands on screen, when it was translated.
 * Without the hour: every chat prints it under the message (lib/ChatTime), and it
 * would be said twice.
 */
export function chatLine(m: SpokenLine, mine: boolean, who: string, shown?: string): string {
  return `${mine ? trNow('a11yYou') : who}: ${shown ?? saidIn(m)}`;
}

/**
 * What to say aloud as the chat's listener answers: one of these for each opening
 * of a chat. The first answer is the thread as it stood, and is not read out; after
 * it, the newest message of the other side's, once. '' when there is nothing to say.
 */
export function chatNews(myUid: string): (list: readonly SpokenLine[], who: string) => string {
  let heard: Set<unknown> | null = null;
  return (list, who) => {
    // Not a Bit line: an older app sends one with the request itself, and it is on
    // screen only once its booking says so (lib/bitLine).
    const theirs = list.filter(m => m.fromUid !== myUid && m.type !== 'bit_payment');
    const last = theirs[theirs.length - 1];
    const before = heard;
    heard = new Set(theirs.map(m => m.id));
    return before && last && !before.has(last.id) ? chatLine(last, false, who) : '';
  };
}
