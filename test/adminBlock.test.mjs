// An admin's block reaches the visitors' list at once (23.12.2026).
//
// Blocking a provider hid her from signed-in clients at once, but the
// visitors' list is a snapshot the notification server rebuilds on a schedule,
// and it kept showing her for hours. The admin screen now reports a block that
// was written (lib/adminActions setUserBlocked → the server's `admin_block`),
// as the website's lib/adminActions does. The server's side — admins only, and
// she leaves what /public/providers serves — is tested in the website's
// test/notify.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const crossRepo = { skip: fs.existsSync(path.join(SITE, 'package.json')) ? false : `website repo not found at ${SITE}` };
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
const mod = (code) => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`;

/**
 * The app's own lib/adminActions.ts, run as it is with its three imports stood
 * in for: what it writes, what it reports, and in what order. `key` keeps two
 * loads apart.
 */
async function loadAdminActions(key) {
  const firestore = mod(`
    const t = globalThis.${key};
    export const doc = (db, ...p) => p.join('/');
    export const updateDoc = async (ref, data) => {
      await null;
      if (t.refuse) throw new Error('permission-denied');
      t.log.push(['write', ref, data]);
    };`);
  const server = mod(`
    const t = globalThis.${key};
    export const notify = (e) => { t.log.push(['notify', e]); return t.notifyFails ? Promise.reject(new Error('offline')) : Promise.resolve({ sent: 0, skipped: 0 }); };`);
  const none = mod('export const db = {};');
  const js = ts.transpileModule(read('lib/adminActions.ts'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText
    .replace("'firebase/firestore'", `'${firestore}'`)
    .replace("'./firebase'", `'${none}'`)
    .replace("'./notify'", `'${server}'`);
  assert.ok(!/from '(?!data:)/.test(js), 'every import of lib/adminActions is stood in for here');
  return import(mod(js));
}

test('a block is reported to the server once it is written; an unblock and a refused block are not', async () => {
  const seen = { log: [], refuse: false, notifyFails: false };
  globalThis.__adminBlockA = seen;
  try {
    const { setUserBlocked } = await loadAdminActions('__adminBlockA');
    await setUserBlocked('hours', true);
    assert.deepEqual(seen.log, [['write', 'users/hours', { blocked: true }], ['notify', { event: 'admin_block', uid: 'hours' }]],
      'the block first, then the report');
    // Unblocking reports nothing: she is back at the server's next build.
    seen.log.length = 0;
    await setUserBlocked('hours', false);
    assert.deepEqual(seen.log, [['write', 'users/hours', { blocked: false }]]);
    // A block the rules refused, or made offline, is not reported — and the
    // screen hears of it, to say so.
    seen.log.length = 0;
    seen.refuse = true;
    await assert.rejects(() => setUserBlocked('hours', true), /permission-denied/);
    assert.deepEqual(seen.log, []);
  } finally { delete globalThis.__adminBlockA; }
});

test('the report is best effort: a server that cannot be reached does not undo or fail the block', async () => {
  const seen = { log: [], refuse: false, notifyFails: true };
  globalThis.__adminBlockB = seen;
  const unhandled = [];
  const onUnhandled = (err) => unhandled.push(err);
  process.on('unhandledRejection', onUnhandled);
  try {
    const { setUserBlocked } = await loadAdminActions('__adminBlockB');
    await setUserBlocked('hours', true);
    assert.deepEqual(seen.log.map((l) => l[0]), ['write', 'notify']);
    // The failed report is swallowed, not left as a rejection nobody handles.
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(unhandled, []);
  } finally {
    process.off('unhandledRejection', onUnhandled);
    delete globalThis.__adminBlockB;
  }
});

test('the admin screen blocks through it, and names the event the server knows', () => {
  const admin = read('app/admin.tsx');
  assert.match(admin, /import \{ setUserBlocked \} from '\.\.\/lib\/adminActions';/);
  // "לחסום" and "לשחרר" both go through it, with the new state.
  const from = admin.indexOf('const handleBlock = ');
  const block = admin.slice(from, admin.indexOf('const handleDeleteUser', from));
  assert.match(block, /const action = currentlyBlocked \? 'לשחרר' : 'לחסום';/);
  assert.match(block, /try \{ await setUserBlocked\(uid, !currentlyBlocked\); \}\s*catch \(e\) \{ logError\('admin:block', e\); Alert\.alert\('שגיאה', /);
  // Nothing on the screen writes the flag past it.
  assert.doesNotMatch(admin, /blocked: !currentlyBlocked/);
  assert.doesNotMatch(admin, /updateDoc\([^)]*\), \{ blocked:/);
  // The event is one the app's notify() may send.
  assert.match(read('lib/notify.ts'), /\| \{ event: 'admin_block'; uid: string \}/);
  // An unblock never reports: only `if (blocked)`.
  assert.match(read('lib/adminActions.ts'), /await updateDoc\(doc\(db, 'users', uid\), \{ blocked \}\);\s*if \(blocked\) void notify\(\{ event: 'admin_block', uid \}\)\.catch\(\(\) => \{\}\);/);
});

test('the website sends the same event, and its server answers it for admins only', crossRepo, () => {
  const site = (p) => fs.readFileSync(path.join(SITE, p), 'utf8');
  assert.match(site('src/lib/notify.ts'), /\| \{ event: 'admin_block'; uid: string \}/);
  assert.match(site('src/lib/adminActions.ts'), /await updateDoc\(doc\(db, 'users', uid\), \{ blocked \}\);\s*if \(blocked\) void notify\(\{ event: 'admin_block', uid \}\)\.catch\(\(\) => \{\}\);/);
  const worker = site('worker/notify.js');
  const from = worker.indexOf('async admin_block(env, caller, p) {');
  assert.ok(from > 0, 'the server has the event');
  const handler = worker.slice(from, from + 900);
  // The caller's admin status, checked on the server exactly as for a broadcast.
  const adminCheck = "need(caller.emailVerified && ADMIN_EMAILS.includes(caller.email), 'admins only');";
  assert.ok(handler.includes(adminCheck));
  const broadcast = worker.slice(worker.indexOf('async admin_broadcast(env, caller, p) {'));
  assert.ok(broadcast.slice(0, 600).includes(adminCheck), 'the same line as admin_broadcast');
  assert.match(handler, /await dropFromPublic\(env, p\.uid, true\)/);
});
