// An admin's block reaches the visitors' list at once (23.12.2026).
//
// Blocking a provider hid her from signed-in clients at once, but the
// visitors' list is a snapshot the notification server rebuilds on a schedule,
// and it kept showing her for hours. The admin screen now reports a block that
// was written (lib/adminActions tellBlocked or cancelComing → the server's
// `admin_block`), as the website's lib/adminActions does. The server's side — admins only, and
// she leaves what /public/providers serves — is tested in the website's
// test/notify.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';
import * as adminBlock from '../.tsbuild/adminBlock.mjs';
import * as reportKinds from '../.tsbuild/reportKinds.mjs';
import { within } from '../.tsbuild/within.mjs';
import { cut } from './miniReact.mjs';
import { mount, parts, screenPart } from './drawn.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const crossRepo = { skip: fs.existsSync(path.join(SITE, 'package.json')) ? false : `website repo not found at ${SITE}` };
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
/**
 * The app's own lib/adminActions.ts, run as it is with its database and its
 * server stood in for: what it writes, what it reports, and what it says back.
 */
function loadAdminActions({ refuse = false, hang = false, rows = {}, answer = { ok: true, cancelled: 0 } } = {}) {
  const log = [];
  const mods = {
    'firebase/firestore': {
      doc: (_db, ...p) => p.join('/'), collection: (_db, n) => n,
      where: (f, op, v) => [f, op, v], query: (c, ...w) => ({ c, w }),
      updateDoc: async (ref, data) => {
        if (hang) await new Promise(() => {});
        if (refuse) throw new Error('permission-denied');
        log.push(['write', ref, data]);
      },
      deleteField: () => 'gone', getDoc: async (ref) => ({ data: () => rows[ref] }),
      writeBatch: () => {
        const w = [];
        return {
          update: (ref, data) => { w.push(['write', ref, data]); }, delete: (ref) => { w.push(['delete', ref]); },
          commit: async () => { if (hang) await new Promise(() => {}); if (refuse) throw new Error('permission-denied'); log.push(...w); },
        };
      },
      getDocsFromServer: async (q) => {
        log.push(['read', q.c, q.w]);
        if (refuse) throw Object.assign(new Error('offline'), { code: 'unavailable' });
        return { docs: (rows[q.w[0][0]] ?? []).map((b) => ({ id: b.id, data: () => b })) };
      },
    },
    './firebase': { db: {} }, './privateProfile': { idPhotoRef: (uid) => `users/${uid}/private/idPhoto` },
    './notify': { notify: (e) => { log.push(['notify', e]); return answer === 'throws' ? Promise.reject(new Error('offline')) : Promise.resolve(answer); } },
    './adminBlock': adminBlock, './reportKinds': reportKinds, './bookingSlot': { israelWall: () => ({ date: '2026-12-24', time: '10:00' }) },
    './statusChange': { SAVE_WAIT_MS: 30 }, './within': { within },
  };
  const js = ts.transpileModule(read('lib/adminActions.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const out = {};
  new Function('require', 'exports', js)((n) => { assert.ok(n in mods, n); return mods[n]; }, out);
  return { ...out, log };
}

test('blocking writes the flag and nothing else; refused or unanswered, it is said and nothing is reported', async () => {
  const a = loadAdminActions();
  await a.setUserBlocked('hours', true);
  await a.setUserBlocked('hours', false);
  assert.deepEqual(a.log, [['write', 'users/hours', { blocked: true }], ['write', 'users/hours', { blocked: false }]]);
  const no = loadAdminActions({ refuse: true });
  await assert.rejects(() => no.setUserBlocked('hours', true), /permission-denied/);
  // No connection: the write neither succeeds nor fails, and the button said nothing.
  await assert.rejects(() => loadAdminActions({ hang: true }).setUserBlocked('hours', true), /no answer/);
  assert.deepEqual(no.log, []);
});

test('the report is best effort: a server that cannot be reached does not fail the block', async () => {
  const unhandled = [];
  const onUnhandled = (err) => unhandled.push(err);
  process.on('unhandledRejection', onUnhandled);
  try {
    const a = loadAdminActions({ answer: 'throws' });
    a.tellBlocked('hours');
    assert.deepEqual(a.log, [['notify', { event: 'admin_block', uid: 'hours', cancelBookings: false }]]);
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(unhandled, []);
  } finally { process.off('unhandledRejection', onUnhandled); }
});

test('an ID photo on the admin\'s phone: looked at, then approved or turned down as on the website, and the server is told', async () => {
  const AT = '2026-12-20T10:00:00.000Z'; const URL_ = 'data:image/jpeg;base64,AA'; const PHOTO = 'users/dana/private/idPhoto';
  const told = ['notify', { event: 'id_reviewed', cleanerId: 'dana', submittedAt: AT }];
  const yes = loadAdminActions(); await yes.reviewIdentity('dana', true, AT);
  assert.deepEqual(yes.log, [['write', 'users/dana', { identityVerified: true }], told]);
  const no = loadAdminActions(); await no.reviewIdentity('dana', false, AT);
  assert.deepEqual(no.log, [['write', 'users/dana', { identityVerified: false, idSubmittedAt: 'gone' }], ['delete', PHOTO], told]);
  const refused = loadAdminActions({ refuse: true });
  await assert.rejects(() => refused.reviewIdentity('dana', true, AT), /permission-denied/);
  await assert.rejects(() => loadAdminActions({ hang: true }).reviewIdentity('dana', true, AT), /no answer/);
  assert.deepEqual(refused.log, []);
  assert.equal(await loadAdminActions({ rows: { [PHOTO]: { dataUrl: URL_ } } }).fetchIdPhoto('dana'), URL_);
  for (const dataUrl of ['https://evil.example/a.jpg', { a: 1 }, undefined]) assert.equal(await loadAdminActions({ rows: { [PHOTO]: { dataUrl } } }).fetchIdPhoto('dana'), null);

  // Her card in the list.
  const admin = read('app/admin.tsx');
  const card = (user, photo, more = {}) => mount((hooks) => screenPart(cut(admin, 'function UserCard(', '\n}\n', 'the card'), 'UserCard', {
    ...hooks, ...parts({ useAdminColors: () => ({ C: {}, s: {} }), useLanguage: () => ({ isRTL: true }), BOOKINGS_LIMIT: 300, fetchIdPhoto: async () => photo }),
    View: 'View', T: 'T', TouchableOpacity: 'TouchableOpacity', Image: 'Image',
  }), { user: { uid: 'dana', name: 'דנה', ...user }, isCleaner: true, onReviewId: (ok) => answers.push(ok), ...more });
  const answers = [];
  const w = card({ idSubmittedAt: AT }, URL_).draw();
  assert.ok(w.says('ממתין לאימות')); assert.ok(w.button('אשר').props.disabled, 'not before it was looked at');
  w.press('הצג תעודה'); await new Promise((r) => setTimeout(r, 5)); w.draw();
  assert.equal(w.all().find((e) => e.type === 'Image').props.source.uri, URL_);
  w.press('אשר'); w.press('דחה'); assert.deepEqual(answers, [true, false]);
  const none = card({ idSubmittedAt: AT }, null).draw(); none.press('הצג תעודה'); await new Promise((r) => setTimeout(r, 5)); none.draw();
  assert.ok(none.says('לא נמצאה תמונה')); assert.ok(none.button('אשר').props.disabled);
  const done = card({ idSubmittedAt: AT, identityVerified: true }).draw();
  assert.ok(done.says('הוצגה תעודה')); assert.ok(!done.says('מאומת')); assert.ok(!done.button('אשר'));
  assert.ok(!card({}).draw().says('ממתין לאימות'));
  // Whom the server knew again, blocked before (decision 34): said on the card, to the admin alone.
  for (const cameBack of [true, false]) for (const isCleaner of [true, false]) assert.equal(card({}, null, { cameBack, isCleaner }).draw().says('נחסם בעבר'), cameBack);
  assert.match(admin, /query\(collection\(db, 'adminNotes'\), where\('cameBack', '>', ''\)\),\s*snap => setCameBack\(new Set\(snap\.docs\.map\(d => d\.id\)\)\)/);
  assert.equal(admin.split('cameBack={cameBack.has(c.uid)}').length, 3, 'providers and clients');
  // The provider's side: the server is told once the photo is saved, and a tap on the answer opens the profile.
  assert.match(read('app/profile.tsx'), /batch\.set\(idPhotoRef\(uid\)[\s\S]{0,260}await sendOrSay\(batch\.commit\(\)\);[^;]*void notify\(\{ event: 'id_submitted' \}\);/);
  assert.match(read('app/_layout.tsx'), /data\.type === 'id_reviewed'\) \{[^}]*router\.push\('\/profile'\);/);
});

test('before a block: the cleanings ahead, on both sides, each once, asked of the server', async () => {
  const b = (id, status, bookingDate) => ({ id, status, bookingDate });
  const a = loadAdminActions({ rows: {
    cleanerId: [b('1', 'pending', '2026-12-24'), b('2', 'confirmed', '2026-12-30'), b('3', 'confirmed', '2026-12-23')],
    clientUid: [b('2', 'confirmed', '2026-12-30'), b('4', 'onway', '2026-12-24')],
  } });
  assert.equal(await a.countComing('x'), 3);
  assert.deepEqual(a.log.map((l) => l[2][0]), [['cleanerId', '==', 'x'], ['clientUid', '==', 'x']]);
  // Not known is not "none": the screen says it could not check.
  await assert.rejects(() => loadAdminActions({ refuse: true }).countComing('x'));
});

test('calling them off: how many the server cancelled, or that it did not answer', async () => {
  const a = loadAdminActions({ answer: { ok: true, cancelled: 4 } });
  assert.equal(await a.cancelComing('x'), 4);
  assert.deepEqual(a.log, [['notify', { event: 'admin_block', uid: 'x', cancelBookings: true }]]);
  for (const answer of [{ ok: false }, { ok: true }, 'throws']) assert.equal(await loadAdminActions({ answer }).cancelComing('x'), null);
});

/** The window itself (lib/AdminBlockAsk), drawn and pressed. */
function askWindow(actions, name = 'AdminBlockAsk') {
  const cells = []; let i = 0; let effects = [];
  const cell = (init) => { if (!(i in cells)) cells[i] = init(); i += 1; return cells[i - 1]; };
  const react = {
    createElement: (type, props, ...kids) => ({ type, props: props ?? {}, kids: kids.flat(9) }), Fragment: 'Fragment',
    useState: (v) => { const c = cell(() => ({ v })); c.set ??= (n) => { c.v = n; }; return [c.v, c.set]; },
    useCallback: (f, deps) => { const c = cell(() => ({ f, deps })); if (deps.some((d, k) => d !== c.deps[k])) { c.f = f; c.deps = deps; } return c.f; },
    useEffect: (f, deps) => { const c = cell(() => ({})); if (!c.deps || deps.some((d, k) => d !== c.deps[k])) { c.deps = deps; effects.push(f); } },
  };
  react.default = react;
  const mods = {
    react, 'react-native': { ActivityIndicator: 'Busy', Modal: 'Modal', TouchableOpacity: 'Button', View: 'View' },
    './LanguageContext': { T: 'T' }, './buttonStyles': { BTN: {}, BTN_TEXT: {} },
    './adminActions': actions, './adminBlock': adminBlock, './logError': { logError: () => {} }, './trNow': { trNow: (k, v) => (v ? `${k}(${v.n})` : k) },
  };
  const js = ts.transpileModule(read(`lib/${name}.tsx`), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  const out = {};
  new Function('require', 'exports', js)((n) => { assert.ok(n in mods, n); return mods[n]; }, out);
  const w = { closed: 0, failed: [], buttons: [], text: '' };
  const C = { card: '', text: '', sub: '', blue: '', border: '', red: '' };
  const draw = () => {
    i = 0; effects = [];
    const tree = out[name]({ uid: 'x', name: 'דנה', C, onClose: () => { w.closed += 1; }, onFailed: (e) => w.failed.push(e.message) });
    w.buttons = []; w.text = '';
    const words = (n) => (typeof n === 'string' ? n : (n?.kids ?? []).map(words).join(''));
    const walk = (n) => { if (!n?.type) return; if (n.type === 'Button') { w.buttons.push([words(n), n.props.onPress]); return; } if (n.type === 'T') w.text = words(n); n.kids.forEach(walk); };
    walk(tree);
    effects.forEach((f) => f());
  };
  w.settle = async () => { for (let k = 0; k < 10; k += 1) { await null; draw(); } };
  w.press = async (label) => { const b = w.buttons.find((x) => x[0] === label); assert.ok(b, `${label} in ${w.buttons.map((x) => x[0])}`); b[1](); await w.settle(); };
  w.labels = () => w.buttons.map((x) => x[0]);
  draw();
  return w;
}

test('the question: how many are ahead, block and cancel, or only block; with none, the question of before', async () => {
  const did = [];
  const actions = (n, over = {}) => ({
    countComing: async () => n, setUserBlocked: async (u, b) => { did.push(['block', u, b]); },
    tellBlocked: (u) => did.push(['tell', u]), cancelComing: async (u) => { did.push(['cancel', u]); return n; }, ...over,
  });
  const w = askWindow(actions(3));
  await w.settle();
  assert.equal(w.text, 'blockAskCancel(3)');
  assert.deepEqual(w.labels(), ['blockAndCancel', 'blockOnly', 'cancel']);
  await w.press('blockAndCancel');
  assert.deepEqual(did, [['block', 'x', true], ['cancel', 'x']], 'the block first');
  assert.equal(w.text, 'blockedCancelled(3)');
  assert.deepEqual(w.labels(), ['closeBtn']);
  did.length = 0;
  const only = askWindow(actions(1));
  await only.settle();
  assert.equal(only.text, 'blockAskCancelOne(1)');
  await only.press('blockOnly');
  assert.deepEqual([did, only.closed], [[['block', 'x', true], ['tell', 'x']], 1]);
  const none = askWindow(actions(0));
  await none.settle();
  assert.deepEqual([none.text, none.labels()], ['האם לחסום את דנה?', ['לחסום', 'cancel']]);
});

test('could not count, could not block, could not cancel: each is said, and can be tried again', async () => {
  let up = false; const did = [];
  const actions = {
    countComing: async () => { if (!up) throw new Error('offline'); return 2; },
    setUserBlocked: async () => { did.push('block'); if (!up) throw new Error('refused'); },
    tellBlocked: () => did.push('tell'), cancelComing: async () => { did.push('cancel'); return did.filter((x) => x === 'cancel').length > 1 ? 2 : null; },
  };
  const w = askWindow(actions);
  await w.settle();
  assert.equal(w.text, 'blockCountFailed');
  assert.deepEqual(w.labels(), ['tryAgainBtn', 'blockOnly', 'cancel']);
  up = true;
  await w.press('tryAgainBtn');
  assert.equal(w.text, 'blockAskCancel(2)');
  await w.press('blockAndCancel');
  assert.equal(w.text, 'blockCancelFailed', 'blocked, and not called off');
  await w.press('tryAgainBtn');
  assert.equal(w.text, 'blockedCancelled(2)');
  assert.deepEqual(did, ['block', 'cancel', 'cancel'], 'the block is not written again');
  up = false; did.length = 0;
  const no = askWindow({ ...actions, countComing: async () => 2 });
  await no.settle();
  await no.press('blockAndCancel');
  assert.deepEqual([no.failed, no.closed, did], [['refused'], 1, ['block']], 'nothing is cancelled for a block that was not written');
});

test('deleting an account: the server is asked, and what came of it is said in one of five ways', async () => {
  const said = async (answer) => { const a = loadAdminActions({ answer }); const r = await a.deleteUser('x'); assert.deepEqual(a.log, [['notify', { event: 'admin_delete', uid: 'x' }]]); return [r.state, adminBlock.deletedText(r)]; };
  assert.deepEqual(await said({ ok: true, cancelled: 0, wiped: true }), ['wiped', 'החשבון נמחק.']);
  assert.deepEqual(await said({ ok: true, cancelled: 3 }), ['closing', 'החשבון נסגר, ו-3 ניקיונות בוטלו. הפרטים האישיים יימחקו תוך חצי שעה.']);
  assert.deepEqual(await said({ ok: true, cancelled: 1 }), ['closing', 'החשבון נסגר, וניקיון אחד בוטל. הפרטים האישיים יימחקו תוך חצי שעה.']);
  assert.deepEqual(await said({ ok: true, cancelled: 0 }), ['closing', 'החשבון נסגר. הפרטים האישיים יימחקו תוך חצי שעה.']);
  assert.deepEqual(await said({ ok: false, status: 409, why: 'working' }), ['working', 'יש עכשיו ניקיון שמתקיים. אפשר למחוק אחרי שיסתיים.']);
  assert.deepEqual(await said({ ok: false, status: 409, why: 'admin' }), ['admin', 'אי אפשר למחוק חשבון ניהול.']);
  for (const answer of [{ ok: false }, { ok: true }, { ok: false, status: 409, why: 'toString' }, 'throws']) assert.deepEqual(await said(answer), ['failed', 'המחיקה לא הושלמה. אפשר ללחוץ שוב.']);
});

test('the window before a deletion: how many cleanings go with it; not closed while it is done, and tried again', async () => {
  let up = false; const did = []; let go;
  const answers = [adminBlock.deletedOf({ ok: false }), adminBlock.deletedOf({ ok: true, cancelled: 2 })];
  const w = askWindow({ countComing: async () => { if (!up) throw new Error('offline'); return 2; }, deleteUser: (u) => { did.push(u); return new Promise((r) => { go = () => r(answers.shift()); }); } }, 'AdminDeleteAsk');
  await w.settle();
  assert.deepEqual([w.text, w.labels()], ['blockCountFailed', ['tryAgainBtn', 'cancel']]);
  up = true;
  await w.press('tryAgainBtn');
  assert.deepEqual([w.text, w.labels()], ['ל-דנה יש 2 ניקיונות קרובים. הם יבוטלו, והצד השני יקבל הודעה. למחוק? אי אפשר לבטל.', ['מחיקה', 'cancel']]);
  await w.press('מחיקה');
  assert.deepEqual(w.labels(), [], 'nothing to press while it is done');
  go(); await w.settle();
  assert.deepEqual([w.text, w.labels()], ['המחיקה לא הושלמה. אפשר ללחוץ שוב.', ['tryAgainBtn', 'closeBtn']]);
  await w.press('tryAgainBtn');
  go(); await w.settle();
  assert.deepEqual([w.text, w.labels(), did], ['החשבון נסגר, ו-2 ניקיונות בוטלו. הפרטים האישיים יימחקו תוך חצי שעה.', ['closeBtn'], ['x', 'x']]);
  assert.equal(adminBlock.deleteAskText('דנה', 1), 'ל-דנה יש ניקיון קרוב אחד. הוא יבוטל, והצד השני יקבל הודעה. למחוק? אי אפשר לבטל.');
  assert.equal(adminBlock.deleteAskText('דנה', 0), 'למחוק את דנה? הפרטים האישיים יימחקו, ואי אפשר יהיה להיכנס לחשבון. אי אפשר לבטל.');
  // The screen: no write of its own any more.
  const admin = read('app/admin.tsx');
  assert.doesNotMatch(admin, /writeBatch|'bans'|'phoneIndex'/);
  assert.equal(admin.match(/onDelete=\{\(\) => setDeleting\(\{ uid: c\.uid, name: c\.name \|\| '[^']+' \}\)\}/g)?.length, 2);
  assert.match(admin, /\{deleting && <AdminDeleteAsk uid=\{deleting\.uid\} name=\{deleting\.name\}/);
});

test('the admin screen blocks through the window, and nothing on it writes the flag past it', () => {
  const admin = read('app/admin.tsx');
  assert.match(admin, /import \{[^}]* setUserBlocked \} from '\.\.\/lib\/adminActions';/);
  const from = admin.indexOf('const handleBlock = ');
  const block = admin.slice(from, admin.indexOf('const [deleting', from));
  assert.match(block, /if \(!currentlyBlocked\) \{ setBlocking\(\{ uid, name \}\); return; \}/);
  assert.match(block, /try \{ await setUserBlocked\(uid, false\); \} catch \(e\) \{ actionFailed\(e\); \}/);
  assert.match(admin, /\{blocking && \(\s*<AdminBlockAsk/);
  assert.doesNotMatch(admin, /updateDoc\([^)]*\), \{ blocked:/);
  // The event is one the app's notify() may send.
  assert.match(read('lib/notify.ts'), /\| \{ event: 'admin_block'; uid: string; cancelBookings\?: boolean \}/);
  // A cancellation from the list: the live booking decides, and a finished one stays finished.
  const cancel = admin.slice(admin.indexOf('const handleCancelBooking = '), admin.indexOf('const handleSendPush'));
  assert.match(cancel, /changeBooking\(bookingId, \(live\) => \{\s*(?:\/\/[^\n]*\n\s*)*urgentRequestId = String\(live\?\.urgentRequestId \?\? ''\);\s*if \(live\?\.status === 'cancelled'\) return null;\s*(?:\/\/[^\n]*\n\s*)*if \(!live \|\| live\.status === 'done' \|\| live\.status === 'expired'\) throw new BookingMovedError/);
  assert.match(cancel, /catch \(e\) \{ actionFailed\(e\); \}/);
  // A report: the name and phone of who sent it (lib/docShape reporterOf), the code small.
  assert.match(admin, /<ReportedBy report=\{r\} users=\{users\} \/>/);
  assert.doesNotMatch(admin, /מדווח: \{r\.reportedBy\}/);
});

test('he says it never took place, she says it did: the admin sees it, and a button takes off one of the two marks', async () => {
  const { loadLib } = await import('./drawn.mjs');
  const { noShowToCheck } = await import('../.tsbuild/bookingAmount.mjs');
  const GONE = 'gone', wrote = [];
  let live;
  const { settleNoShow } = loadLib('lib/bookingChange.ts', {
    'firebase/firestore': { deleteField: () => GONE, doc: (_d, ...p) => p.join('/'), runTransaction: async (_db, work) => work({ get: async () => ({ exists: () => true, data: () => live }), update: (_r, d) => { wrote.push(d); for (const [k, v] of Object.entries(d)) { if (v === GONE) delete live[k]; else live[k] = v; } } }) },
    './bookingAmount': { noShowToCheck }, './firebase': { db: {}, auth: { currentUser: { uid: 'admin' } } }, './heldReleased': {}, './statusChange': { SAVE_WAIT_MS: 50 }, './within': { within: (_ms, p) => p },
  });
  for (const [happened, field, left] of [[true, 'clientNoShowAt', 'finishedAt'], [false, 'finishedAt', 'clientNoShowAt']]) {
    live = { status: 'done', clientNoShowAt: 'a', finishedAt: 'b' };
    wrote.length = 0;
    await settleNoShow('b1', happened);
    assert.deepEqual(wrote.map(({ [field]: x, ...rest }) => [x, Object.keys(rest).filter((k) => !/^(updatedAt|write|by)/.test(k)).length]), [[GONE, 0]], 'its own mark alone');
    assert.ok(live[left] && !live[field]);
    await settleNoShow('b1', happened);
    assert.equal(wrote.length, 1, 'a second press writes nothing');
  }
  // It closed by itself, and she never pressed "finished" (31.12.2026): it took place, so his mark goes; nothing to take off for the other answer.
  live = { status: 'done', clientNoShowAt: 'a' }; wrote.length = 0;
  await settleNoShow('b1', false);
  assert.deepEqual([wrote, live], [[], { status: 'done', clientNoShowAt: 'a' }]);
  await settleNoShow('b1', true);
  assert.deepEqual([wrote.length, 'clientNoShowAt' in live, live.status], [1, false, 'done']);
  const admin = read('app/admin.tsx');
  assert.match(admin, /const toCheck = bookings\.filter\(noShowToCheck\);/);
  assert.match(admin, /\{toCheck\.length > 0 && \(/, 'only when there is one');
  assert.match(admin, /\{b\.status === 'done' && saidNoShow\(b\) && \(\s*<TouchableOpacity [^\n]*onPress=\{\(\) => handleNoShow\(b\.id, true\)\}>/, 'and on the row of one that closed by itself');
  assert.match(admin, /try \{ await settleNoShow\(id, happened\); \} catch \(e\) \{ actionFailed\(e\); \}/);
  assert.doesNotMatch(admin, /status === 'done'\)\.length/, 'counted by closedAsDone');
});

test('the website sends the same event, and its server answers it for admins only', crossRepo, () => {
  const site = (p) => fs.readFileSync(path.join(SITE, p), 'utf8');
  for (const re of [/\| \{ event: 'admin_block'; uid: string; cancelBookings\?: boolean \}/, /\| \{ event: 'admin_delete' \| 'admin_unban'; uid: string \}/]) { assert.match(site('src/lib/notify.ts'), re); assert.match(read('lib/notify.ts'), re); }
  assert.match(site('src/lib/adminActions.ts'), /await within\(SAVE_WAIT_MS, updateDoc\(doc\(db, 'users', uid\), \{ blocked \}\)\);/);
  assert.equal(read('lib/adminBlock.ts'), site('src/lib/adminBlock.ts'), 'the same cleanings are counted');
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
