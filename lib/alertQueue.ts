/**
 * Windows of the phone's own (Alert), one after the other (24.12.2026).
 *
 * Android has room for one: another that is opened takes away the one on screen.
 * A provider with three cleanings called off while the app was closed read of one,
 * and could set out for the other two. So the next one opens when this one was
 * closed, and only then is this one counted as read (`read`).
 *
 * `show` puts one on screen and says how it went: `closed`, the button was pressed;
 * `lost`, it was taken away unread by a window of somebody else's — it comes back
 * in a moment, a few times at most, and stays unread after that.
 *
 * A beat between two (2.1.2027): the second tap of a double one must not close the next,
 * unread, and tell the server that it was read.
 *
 * `seen` of a window: it was open before her, whether she closed it or not. `watch` says when
 * (lib/inFront), and what it returns stops it: the window is not on screen any more.
 */
export type Notice = { title: string; body: string; read?: () => void; seen?: () => void };

const BACK_MS = 6000;
const TIMES = 4;
const BEAT_MS = 500;

export function alertQueue(show: (n: Notice, closed: () => void, lost: () => void) => void, backMs: number = BACK_MS, beatMs: number = BEAT_MS,
  watch?: (fn: () => void) => () => void) {
  let waiting: { n: Notice; times: number }[] = [];
  let open: object | null = null;
  let resting = false;
  let unwatch: (() => void) | undefined;
  const next = () => {
    if (open || resting || !waiting.length) return;
    const it = waiting.shift()!;
    const mine = {};
    open = mine;
    it.times += 1;
    // Only its own first answer counts: Android reports a press and then a close.
    const done = (then: () => void) => () => { if (open === mine) { open = null; unwatch?.(); unwatch = undefined; then(); } };
    show(it.n, done(() => {
      it.n.read?.();
      if (!beatMs) { next(); return; }
      resting = true;
      setTimeout(() => { resting = false; next(); }, beatMs);
    }), done(() => {
      if (it.times < TIMES) waiting.unshift(it);
      setTimeout(next, backMs);
    }));
    if (open === mine && it.n.seen) unwatch = watch?.(it.n.seen);
  };
  return {
    add(n: Notice) { waiting.push({ n, times: 0 }); next(); },
    /** Another account signed in: what waited was not for it. */
    clear() { waiting = []; open = null; unwatch?.(); unwatch = undefined; },
  };
}
