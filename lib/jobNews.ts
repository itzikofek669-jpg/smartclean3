/**
 * What an alert about the client's own job on the board opens (30.12.2026,
 * worker/notify.js open_job_wait and open_job_end):
 *
 *   'edit'   nobody has taken it and its hour is ahead: the job, to change.
 *   'again'  its hour came and nobody took it: the same job as a new one, with
 *            everything filled in but the day (jobAgainForm).
 *   'taken'  a provider has it by now: said so.
 *   'none'   not his, called off, over, or gone: nothing opens but the home screen.
 *
 * By the job as it is when the alert is pressed, not by which of the two alerts it
 * was: the first may be pressed after the hour has passed.
 *
 * SHARED: byte-identical in the app (lib/jobNews.ts) and on the website
 * (src/lib/jobNews.ts). Pure: no Firebase, no React.
 */
import { startDateOf } from './bookingSlot';

export type JobNews = 'edit' | 'again' | 'taken' | 'none';

/** The job as it is stored: any of it may be missing, or of another kind. */
export interface OwnJob {
  clientUid?: unknown;
  cleanerId?: unknown;
  open?: unknown;
  status?: unknown;
  bookingDate?: string;
  startTime?: string;
  replacedBy?: unknown;
}

export function jobNewsOf(b: OwnJob | null | undefined, uid: string, now: Date = new Date()): JobNews {
  if (!b || !uid || b.clientUid !== uid) return 'none';
  const status = String(b.status ?? '');
  if (b.cleanerId) return ['pending', 'confirmed', 'onway', 'active'].includes(status) ? 'taken' : 'none';
  if (status === 'expired') return 'again';
  if (status !== 'pending' || b.open !== true) return 'none';
  const start = startDateOf(b);
  return start && start.getTime() <= now.getTime() ? 'again' : 'edit';
}

/** The job an edit of his has put in this one's place ('' when none has): the alert named the one before it. */
export function jobNow(b: OwnJob | null | undefined, uid: string): string {
  return b && !!uid && b.clientUid === uid && b.status === 'cancelled' && typeof b.replacedBy === 'string' ? b.replacedBy : '';
}

/** How many edits an alert is followed through. */
export const JOB_EDITS_MAX = 10;

/**
 * The job that stands now for the one an alert named, read by `read`; null when it is not there.
 *
 * `again`: what he put up again, on another day, of a job nobody took (its id, '' when he
 * did not). Pressed a second time, the alert opened the filled form as if nothing had been
 * posted, and a second job went out from it (31.12.2026).
 */
export async function jobStanding<T extends OwnJob>(
  id: string, uid: string, read: (id: string) => Promise<T | null>, again?: (id: string) => Promise<string>,
): Promise<{ id: string; job: T } | null> {
  const seen = new Set<string>();
  for (let at = id; at && !seen.has(at) && seen.size <= JOB_EDITS_MAX;) {
    seen.add(at);
    const job = await read(at);
    if (!job) return null;
    const next = jobNow(job, uid) || (again && jobNewsOf(job, uid) === 'again' ? await again(at) : '');
    if (!next) return { id: at, job };
    at = next;
  }
  return null;
}

/** The notes of a job of his as its form holds them: what it shows, and its private half's. */
export interface JobNotes { notes: string; privateNotes: string }

/**
 * The form of a job of his opens on the notes that are on the board, for that is where
 * the form says they go; on the private half's only when there are none there. It
 * opened on the private ones over those of the board, and any save — of another
 * price — put them on the board for every provider (30.12.2026).
 */
export function jobNotes(job: object, details: { notes?: unknown } | null | undefined): JobNotes {
  const b = job as { notes?: unknown; publicNotes?: unknown };
  const own = String(details?.notes ?? b.notes ?? '');
  const board = String(b.publicNotes ?? '');
  return { notes: board.trim() ? board : own, privateNotes: own };
}

/**
 * What the form of a job of his saves of `typed`: for the private half, and for the
 * board. The same on both, as of a new job (no `form`), but for private notes the board
 * never had: with none on the board and nothing changed they stay private, and beside
 * others on the board they stay as they are.
 */
export function jobNotesSaved(typed: string, form: ({ publicNotes?: string } & Partial<JobNotes>) | null | undefined): { notes: string; publicNotes: string } {
  const now = typed.trim();
  const own = String(form?.privateNotes ?? form?.notes ?? '').trim();
  const board = String(form?.publicNotes ?? '').trim();
  if (form && !board && now === own) return { notes: now, publicNotes: '' };
  return { notes: board && own && own !== board ? own : now, publicNotes: now };
}

/**
 * The form of the same job on another day: a new job (no id of its own), with
 * the day left to choose. `again` is the one it is a copy of; the street and the
 * notes are in its private half, as for an edit. The new one is saved with that id
 * (`againOf`, lib/retention putUpAgain), so that both know of it on every device.
 */
export function jobAgainForm<T extends object>(id: string, job: T, details: { address?: unknown; notes?: unknown } | null | undefined): T & JobNotes & { id: string; again: string; bookingDate: string; address: string } {
  const b = job as { address?: unknown; addrCity?: unknown };
  return {
    ...job, ...jobNotes(job, details), id: '', again: id, bookingDate: '',
    address: String(details?.address || b.address || b.addrCity || ''),
  };
}
