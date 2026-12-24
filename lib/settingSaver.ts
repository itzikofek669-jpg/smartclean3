import { within } from './within';

/** How long a switch in the profile waits for the server before it goes back. */
export const SETTING_WAIT_MS = 8000;

interface Press<T> {
  /** One name for what is changed: 'showPhone', 'day:sun'. */
  key: string;
  /** What it was, for this field alone. */
  prev: T;
  next: T;
  show: (v: T) => void;
  write: (v: T) => Promise<unknown>;
  /** An hour's + and −: presses follow one another, and the last one counts. A switch ignores a second press while the first waits. */
  again?: boolean;
}

/**
 * A setting that saves itself on a press (24.12.2026): a day, its hours, "show
 * my phone". It moved on the screen and stayed there whether or not it was
 * saved, so a provider who closed Friday with no reception was still booked on
 * Friday. Now what was not saved goes back to what it was, and it is said.
 *
 * Only the field that failed goes back. A write that lands after that — the
 * phone keeps it until there is a connection — is shown when it does, unless
 * the same field was pressed again meanwhile.
 */
export function settingSaver(notSaved: (err: unknown) => void, ms: number = SETTING_WAIT_MS) {
  const fields = new Map<string, { turn: number; waiting: number; saved: unknown }>();
  return async function save<T>({ key, prev, next, show, write, again }: Press<T>): Promise<boolean> {
    const f = fields.get(key) ?? { turn: 0, waiting: 0, saved: prev };
    if (f.waiting > 0 && !again) return false;
    if (f.waiting === 0) f.saved = prev;
    fields.set(key, f);
    f.waiting++;
    const mine = ++f.turn;
    show(next);
    const work = write(next);
    const landed = () => { f.saved = next; if (f.turn === mine) show(next); };
    try {
      await within(ms, work);
      f.saved = next;
      return true;
    } catch (err) {
      work.then(landed, () => { /* said below */ });
      if (f.turn === mine) { show(f.saved as T); notSaved(err); }
      return false;
    } finally {
      f.waiting--;
    }
  };
}
