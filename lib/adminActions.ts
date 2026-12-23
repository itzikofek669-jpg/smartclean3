import { doc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { notify } from './notify';

/**
 * Block or unblock a user (toggles `users/{uid}.blocked`) — the admin screen's
 * "לחסום" and "לשחרר". The same as the website's lib/adminActions setUserBlocked.
 *
 * A block is also reported to the server (23.12.2026): signed-in clients read
 * her profile and lose her at once, but the visitors' list is a snapshot the
 * server rebuilds on a schedule, and it kept showing a blocked provider for
 * hours (the website's worker/notify.js admin_block). After the write, never
 * instead of it, and best effort — at worst she is gone at the next build, as
 * before. An unblock reports nothing: she is back at the next build.
 *
 * Throws when the write is refused or the phone is offline, so the screen can
 * say so; nothing is reported then.
 */
export async function setUserBlocked(uid: string, blocked: boolean): Promise<void> {
  await updateDoc(doc(db, 'users', uid), { blocked });
  if (blocked) void notify({ event: 'admin_block', uid }).catch(() => {});
}
