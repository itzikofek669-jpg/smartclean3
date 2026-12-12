/**
 * Hold-to-record: the parts that are plain arithmetic, kept apart from the
 * recorder so they can be tested (lib/useHoldToRecord.ts uses them).
 *
 * Ofek, 9.12.2026, from an Android phone: "שגיאה בשליחת ההודעה הקולית" in a
 * client's chat. The alert said only that it failed, and every chat screen had
 * its own copy of the start/stop code, each failing a little differently.
 */

/**
 * A press shorter than this is a tap, not a message. Android's recorder cannot
 * finish a file this short — its stop fails and leaves a file that is not audio
 * — and nobody has said a word yet. Nothing is sent; the screen says to hold.
 */
export const MIN_VOICE_MS = 700;

export function heldLongEnough(startedAt: number, now: number): boolean {
  return startedAt > 0 && now - startedAt >= MIN_VOICE_MS;
}

/**
 * Android's stop answers with the recorder's status and leaves the file out
 * when the stop itself failed (expo-audio AudioRecorder.kt stopRecording). The
 * file is then not a recording, and sending it gave a note that never played.
 * iOS answers nothing, which is not a failure.
 */
export function stopFailed(res: unknown): boolean {
  if (!res || typeof res !== 'object') return false;
  const r = res as { durationMillis?: unknown; url?: unknown };
  return 'durationMillis' in r && !r.url;
}

/**
 * Why a send failed, short, for the end of the alert: " (permission-denied)".
 * A screenshot of the alert then says which step it was.
 */
export function failureCode(err: unknown): string {
  const e = (err && typeof err === 'object' ? err : {}) as { code?: unknown; name?: unknown; message?: unknown };
  const name = typeof e.name === 'string' && e.name !== 'Error' ? e.name : '';
  const raw = String(e.code || name || e.message || (typeof err === 'string' ? err : '')).trim();
  return raw ? ` (${raw.slice(0, 40)})` : '';
}
