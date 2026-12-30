/**
 * What a push about a job for another date asks the home screen to show
 * (30.12.2026, worker/notify.js):
 *
 *   'job'  a provider: a job near her went up (open_job). The board, on that job.
 *   'own'  a client: nobody has taken his job yet, or its hour came with nobody on
 *          it (open_job_wait, open_job_end). What opens is worked out from the job
 *          as it is by then (lib/jobNews).
 *
 * The same way as lib/urgentNews: the ask waits here for the home screen to take
 * it, through a sign-in too, and `onJobAsk` tells one that is already in front,
 * which gets no focus event. Pure: no Firebase, no React.
 */
export interface JobAsk { kind: 'job' | 'own'; id: string }

/** Long enough for a sign-in on the way. */
export const JOB_ASK_MS = 30 * 60000;

let told: (JobAsk & { at: number }) | null = null;
const listeners = new Set<() => void>();

/** With no job named there is nothing to show but the home screen itself. */
export function askJob(kind: JobAsk['kind'], id: unknown, nowMs: number): void {
  told = typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? { kind, id, at: nowMs } : null;
  if (told) listeners.forEach((fn) => fn());
}

/** Handed over once; null when there is none or it is too old. */
export function takeJobAsk(nowMs: number): JobAsk | null {
  const a = told;
  told = null;
  return a && nowMs >= a.at && nowMs - a.at < JOB_ASK_MS ? { kind: a.kind, id: a.id } : null;
}

/** Hear of it while already in front. Returns the way to stop. */
export function onJobAsk(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
