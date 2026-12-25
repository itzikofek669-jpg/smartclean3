/**
 * A picture in a chat, before and after it is deleted (Ofek, 24.12.2026).
 *
 * SHARED: byte-identical in the app (lib/chatPhoto.ts) and on the website
 * (src/lib/chatPhoto.ts). Pure.
 */
import { photosGo } from './afterJob';
import { israelWall } from './bookingSlot';

/** Is the small line under this picture drawn? Only of one that will be deleted (lib/afterJob PHOTOS_FROM). */
export function pictureGoes(createdAt: unknown): boolean {
  return typeof createdAt === 'string' && photosGo(israelWall(new Date(createdAt)).date);
}

/**
 * What a text message says. A picture the server deleted is one now, with the sign
 * that builds up to 261 draw ("📷") and `photoGone`, which only the server may
 * write (firestore.rules, messages): `gone` is said in its place.
 */
export function chatText(m: { text?: unknown; photoGone?: unknown }, gone: string): string {
  return m.photoGone === true ? gone : typeof m.text === 'string' ? m.text : '';
}
