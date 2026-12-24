/**
 * What an answer of a live list is, for everything that announces something:
 * a window, a banner, a phone's calendar event taken out (24.12.2026). Pure.
 *
 * With no reception the first answer is the phone's own copy, which is empty.
 * It was taken as the history, so when the connection came back months of
 * cancellations opened one after another, and the calendar was swept for each
 * of them. Now the history is the first answer of the SERVER. The listener has
 * to be asked with `{ includeMetadataChanges: true }`, or a server answer equal
 * to the phone's copy never comes at all.
 *
 *   'cache'  the phone's own copy, before the server ever answered: draw it,
 *            announce nothing, remember nothing.
 *   'first'  the server's first answer: what is already so. History.
 *   'news'   something changed since.
 *   'same'   nothing changed but where the list came from, or a write that has
 *            been received: nothing to do.
 */
export type ListAnswer = 'cache' | 'first' | 'news' | 'same';

export function listAnswer(
  started: boolean,
  snap: { metadata: { fromCache: boolean }; docChanges: () => readonly unknown[] },
): ListAnswer {
  if (!started) return snap.metadata.fromCache ? 'cache' : 'first';
  return snap.docChanges().length ? 'news' : 'same';
}
