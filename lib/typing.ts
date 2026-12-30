/**
 * "מקליד…" in a chat (Ofek, 30.12.2026: "כשמישהו כותב הודעה בצ'אט שהצד השני
 * יופיע לו מקליד"). The same in the app and on the website.
 *
 * Whoever types writes one time stamp of their own, chats/{chatId}/typing/{uid},
 * and the other side, while the conversation is open, reads it. Nothing of the
 * text leaves the phone before it is sent. The stamp is the server's.
 *
 * Few writes, for the free plan counts them: one when the typing starts and one
 * more every TYPING_AGAIN_MS while it goes on. Nobody writes "stopped": what is
 * shown goes by itself after TYPING_SHOWN_MS, or at once when the message comes.
 */
export const TYPING_AGAIN_MS = 6_000;
/** Longer than TYPING_AGAIN_MS by what a slow line takes, or it blinks. */
export const TYPING_SHOWN_MS = 10_000;
/** The message and the last stamp before it come by two listeners, in any order. */
export const TYPING_AFTER_MESSAGE_MS = 1_500;

const WORDS: Record<string, string> = {
  he: 'מקליד…', en: 'typing…', ru: 'печатает…', uk: 'друкує…', ar: 'يكتب…', fr: 'écrit…', hi: 'लिख रहे हैं…',
};
export function typingWord(lang: string): string {
  return WORDS[lang] ?? WORDS.he;
}

/**
 * The side that types. `typed` is told of every change of the box; `write` puts
 * the stamp down. Never two on their way: with no line the first one waits, and a
 * queue of them would all arrive later, as if somebody were typing then.
 */
export function typingWriter(write: () => Promise<unknown>, clock: () => number = Date.now) {
  let last = -Infinity;
  let busy = false;
  return {
    typed(text: string): void {
      const now = clock();
      if (!text.trim() || busy || now - last < TYPING_AGAIN_MS) return;
      last = now;
      busy = true;
      // Refused or lost: nobody is told, and the next key a little later tries again.
      const free = () => { busy = false; };
      try { write().then(free, free); } catch { free(); }
    },
    /** Sent: the next stamp goes once the other side no longer takes it for this message's. */
    sent(): void { last = clock() - TYPING_AGAIN_MS + TYPING_AFTER_MESSAGE_MS + 500; },
  };
}

/**
 * The side that looks: until when "typing" stands, by this phone's own clock.
 * `at` is the stamp (ms) or null; `first` is what was there when the conversation
 * was opened, which may be yesterday's.
 */
export function typingUntil(at: number | null, now: number, first: boolean, lastMessageSeenAt = -Infinity): number {
  if (at === null || !Number.isFinite(at)) return 0;
  if (now - lastMessageSeenAt < TYPING_AFTER_MESSAGE_MS) return 0;
  // Arrived just now, so it was written just now, whatever the two clocks say.
  if (!first) return now + TYPING_SHOWN_MS;
  const age = Math.abs(now - at);
  return age < TYPING_SHOWN_MS ? now + TYPING_SHOWN_MS - age : 0;
}

/**
 * The stamp that was there when the conversation was opened is mostly the last one of a
 * message that has come: opened from its push, the chat said "typing" for seconds with
 * nobody there. It counts only when it is later than what they last sent. `theirs`: the
 * other side's messages, the last one last; null until they are loaded.
 */
export function typedSince(at: number, theirs: readonly { createdAt?: unknown }[] | null): boolean {
  if (!theirs) return false;
  // Their phone's clock against the server's: by as much as `sent` keeps between the two.
  return !(Date.parse(String(theirs[theirs.length - 1]?.createdAt)) > at - TYPING_AFTER_MESSAGE_MS);
}
