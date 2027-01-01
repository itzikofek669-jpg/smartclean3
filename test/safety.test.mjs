// Reporting a review, and in a chat: reporting the other side and blocking them
// (24.12.2026). The windows are the app's own, drawn on the stand-in hooks; the
// website's are drawn in test/accountForms.test.mjs there, the server's part is in
// its test/notify.test.mjs, and the rules in its test/rules.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import * as reportKinds from '../.tsbuild/reportKinds.mjs';
import * as chatName from '../.tsbuild/chatName.mjs';
import * as docShape from '../.tsbuild/docShape.mjs';
import { loadLib, mount, parts, wordsOf } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const he = translations.he;
const fill = (k, v = {}) => Object.entries(v).reduce((s, [n, x]) => s.replaceAll(`{${n}}`, String(x)), String(he[k] ?? k));
const LANGS = ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk'];
/** What every window here imports. */
const world = (hooks, more = {}) => ({
  react: { ...hooks, default: hooks, __esModule: true }, 'react-native': parts({ Platform: { OS: 'ios' } }),
  './LanguageContext': parts({ useLanguage: () => ({ t: he, isRTL: true }), useAppColors: () => ({}) }), './buttonStyles': parts({ BTN: {}, BTN_SM: {}, BTN_TEXT: {} }),
  './DirTextInput': { __esModule: true, default: 'TextInput' },
  './logError': { logError() {} }, './trNow': { trNow: fill }, './reportKinds': reportKinds, './docShape': docShape, './within': { within: (_ms, p) => p }, './statusChange': { SAVE_WAIT_MS: 1 },
  './firebase': { db: {}, auth: { currentUser: { uid: 'me' } } }, ...more,
});

// ── Reports ──────────────────────────────────────────────────────────────────

test('the reasons: kept in Hebrew whatever the language, the very words of the Hebrew screen, and written in all seven', () => {
  for (const k of new Set([...reportKinds.REVIEW_WHY, ...reportKinds.CHAT_WHY])) {
    assert.equal(reportKinds.WHY_HE[k], he[k], k);
    for (const L of LANGS) assert.ok(translations[L][k] && (L === 'he' || translations[L][k] !== he[k]), `${L}.${k}`);
  }
  const about = { type: 'review', target: 'ד'.repeat(300), targetUid: 'writer', cleanerId: 'c1', reviewId: 'b1' };
  const doc = reportKinds.reportDoc(about, 'repWhyFalse', `  לא היה ניקיון ${'x'.repeat(5000)}`, 'me', '2026-12-24T10:00:00.000Z');
  assert.match(doc.description, /^לא נכון\nלא היה ניקיון x/);
  // Within what the rules take.
  assert.deepEqual([doc.target.length, doc.description.length], [200, 4000]);
  assert.deepEqual([doc.type, doc.targetUid, doc.cleanerId, doc.reviewId, doc.reportedBy], ['review', 'writer', 'c1', 'b1', 'me']);
  assert.equal(reportKinds.reportDoc(about, 'repWhyOther', '', 'me', '').description, 'אחר');
});

/** The report window on `props`, with what it wrote and told. */
const sheet = (props, { fail = false } = {}) => {
  const did = [];
  const w = mount((hooks) => loadLib('lib/ReportSheet.tsx', world(hooks, {
    'firebase/firestore': { collection: (_d, n) => n, addDoc: async (c, d) => { if (fail) throw new Error('no'); did.push([c, d]); return { id: 'r1' }; } },
    './notify': { notify: async (e) => { did.push(e); } }, './sendOrSay': { sendOrSay: (p) => p },
  })).ReportSheet, { onClose: () => did.push('closed'), ...props });
  return { w, did };
};

test('reporting a review: a reason is needed, the words are not; the management is told, and it is said', async () => {
  const about = { type: 'review', target: 'דנה', targetUid: 'writer', cleanerId: 'c1', reviewId: 'b1' };
  const { w, did } = sheet({ about });
  assert.ok(w.says('דיווח על ביקורת'));
  for (const s of ['תוכן פוגע', 'לא נכון', 'פרטים אישיים', 'אחר']) assert.ok(w.button(s), s);
  assert.ok(!w.says(he.repChatNote), 'nothing is attached to a report on a review');
  assert.equal(w.button('שליחת דיווח').props.disabled, true);
  w.press('פרטים אישיים').press('שליחת דיווח');
  await w.answered();
  assert.equal(did[0][0], 'reports');
  assert.deepEqual([did[0][1].type, did[0][1].reviewId, did[0][1].targetUid, did[0][1].description], ['review', 'b1', 'writer', 'פרטים אישיים']);
  assert.deepEqual(did[1], { event: 'report_filed', reportId: 'r1' });
  assert.ok(w.says('הדיווח נשלח. הניהול יבדוק את הביקורת.'));
  w.press(he.closeBtn);
  assert.equal(did.at(-1), 'closed');
  // Not sent: said, and the reason chosen is still there to try again.
  const no = sheet({ about }, { fail: true });
  no.w.press('אחר').press('שליחת דיווח');
  await no.w.answered();
  assert.ok(no.w.says(he.reportSendError));
  assert.ok(!no.w.button('שליחת דיווח').props.disabled);
});

test('the link is on a review somebody else wrote: not on one\'s own, nor on a demo card\'s', () => {
  const link = (r) => mount((hooks) => loadLib('lib/ReportSheet.tsx', world(hooks, { 'firebase/firestore': {}, './notify': {}, './sendOrSay': {} })).ReportReview, { r, cleanerId: 'c1', cleanerName: 'דנה' });
  assert.ok(link({ id: 'b1', authorId: 'other' }).button('דיווח'));
  assert.equal(link({ id: 'b1', authorId: 'me' }).button('דיווח'), undefined);
  assert.equal(link({ authorId: 'other' }).button('דיווח'), undefined);
  // On every review the app draws: hers on her profile, and the two windows of a provider's.
  assert.equal(read('../lib/MyReviews.tsx').split('<ReportReview r={r} cleanerId={uid}').length - 1, 1);
  assert.equal(read('../app/home.tsx').split('<ReportReview r={r} cleanerId={cleaner.id}').length - 1, 2);
  assert.equal(read('../app/home.tsx').split('shapeReview(d.data()) as any), id: d.id })').length - 1, 2, 'the review is known by its id');
});

test('an admin deletes a review: asked, done by the server, and the rating that is left', async () => {
  const answers = [{ ok: false }, { ok: true, rating: 4.8, count: 12 }];
  const asked = [];
  const w = mount((hooks) => loadLib('lib/AdminReview.tsx', world(hooks, {
    'firebase/firestore': {}, './adminActions': { deleteReview: async (r) => { asked.push(r); return reportKinds.reviewGoneOf(answers.shift()); } },
  })).AdminReviewDelete, { C: {}, review: { cleanerId: 'c1', reviewId: 'b1', name: 'דנה', reportId: 'r1' }, onClose() {} });
  assert.ok(w.says('למחוק את הביקורת? הדירוג של דנה יחושב מחדש. אי אפשר לבטל.'));
  await w.press('מחיקת הביקורת').answered();
  assert.ok(w.says('הביקורת לא נמחקה. אפשר לנסות שוב.'));
  await w.press(he.tryAgainBtn).answered();
  assert.ok(w.says('הביקורת נמחקה. הדירוג עכשיו: 4.8 (12 ביקורות).'));
  assert.deepEqual(asked, Array(2).fill({ cleanerId: 'c1', reviewId: 'b1', name: 'דנה', reportId: 'r1' }));
  const said = (r) => reportKinds.reviewGoneText(reportKinds.reviewGoneOf(r));
  assert.equal(said({ ok: true, note: 'gone', rating: 0, count: 0 }), 'הביקורת כבר לא קיימת.');
  assert.equal(said({ ok: true, rating: 0, count: 0 }), 'הביקורת נמחקה. אין עוד ביקורות.');
  assert.equal(said({ ok: true, rating: 5, count: 1 }), 'הביקורת נמחקה. הדירוג עכשיו: 5 (ביקורת אחת).');
  assert.equal(said(null), 'הביקורת לא נמחקה. אפשר לנסות שוב.');
});

test('the admin\'s report card: the review itself, or the copy of one that was deleted; one already handled is not read again', async () => {
  const card = (report, there) => {
    const reads = [];
    const w = mount((hooks) => loadLib('lib/AdminReview.tsx', world(hooks, {
      'firebase/firestore': { doc: (_d, ...p) => p.join('/'), getDocFromServer: async (p) => { reads.push(p); return { exists: () => !!there, data: () => there }; } }, './adminActions': {},
    })).ReportedReview, { C: {}, report: docShape.shapeReport({ id: 'r1', type: 'review', cleanerId: 'c1', reviewId: 'b1', target: 'דנה', ...report }) });
    return { w, reads };
  };
  const a = card({}, { stars: 2, text: 'גס רוח', authorName: 'אבי', createdAt: '2026-12-20T10:00:00.000Z' });
  await a.w.answered();
  assert.deepEqual(a.reads, ['users/c1/reviews/b1']);
  assert.ok(a.w.says('★★☆☆☆') && a.w.says('גס רוח') && a.w.texts().some((x) => x.includes('נכתבה על ידי אבי')));
  assert.ok(a.w.button('מחיקת הביקורת'));
  const gone = card({}, null);
  await gone.w.answered();
  assert.ok(gone.w.says('הביקורת כבר לא קיימת.'));
  assert.equal(gone.w.button('מחיקת הביקורת'), undefined);
  const kept = card({ resolved: true, removedReview: { stars: 1, text: 'היה נורא', authorName: 'אבי', at: '2026-12-24T10:00:00.000Z' } }, null);
  await kept.w.answered();
  assert.deepEqual(kept.reads, []);
  assert.ok(kept.w.says('היה נורא') && !kept.w.button('מחיקת הביקורת'));
  const handled = card({ resolved: true }, { stars: 2 });
  await handled.w.answered();
  assert.deepEqual(handled.reads, []);
  // The labels of the list, in both kinds.
  assert.deepEqual([reportKinds.REPORT_LABEL.review, reportKinds.REPORT_LABEL.chat, reportKinds.REPORT_LABEL.bug], ['דיווח על ביקורת', 'דיווח על שיחה', 'באג']);
  assert.equal(reportKinds.REPORT_LABEL.__proto__, undefined);
});

test('a report as it is read: what the server copied, at its types, and nothing that throws', () => {
  const r = docShape.shapeReport({ type: 'chat', targetUid: { x: 1 }, chatId: 7, lines: [{ by: 'a', at: 5, text: 'שלום' }, 'x', null], removedReview: { stars: 9, text: {} } });
  assert.deepEqual(r.lines, [{ by: 'a', at: '', text: 'שלום' }]);
  assert.deepEqual(r.removedReview, { stars: 0, text: '', authorName: '', at: '' });
  assert.equal(typeof r.targetUid === 'object', false);
  assert.equal(docShape.shapeReport({ lines: { a: 1 }, removedReview: 'x' }).lines, undefined);
});

test('a review that was taken off: the client\'s card says so instead of the stars, and her average skips it', () => {
  const src = read('../app/profile.tsx');
  assert.match(src, /\{!forCleaner && !!b\.reviewRemovedAt && <T style=\{s\.ratedLabel\}>\{\(t as any\)\.reviewRemoved\}<\/T>\}/);
  assert.match(src, /\{!forCleaner && !b\.reviewRemovedAt && Number\(b\.cleanerRating\) > 0 && \(/);
  assert.match(src, /const ratedBks\s+= completedBks\.filter\(b => b\.cleanerRating && !b\.reviewRemovedAt\);/);
  assert.equal(he.reviewRemoved, 'הביקורת הוסרה על ידי הניהול.');
  assert.equal(docShape.shapeJob({ reviewRemovedAt: { toDate: () => new Date('2026-12-24T10:00:00.000Z') } }).reviewRemovedAt, '2026-12-24T10:00:00.000Z');
});

// ── A block between the two sides of a chat ─────────────────────────────────

const chatBlock = await import('../.tsbuild/chatBlock.mjs');
const thread = (other, blockedBy, names = {}) => ({ participants: ['me', other], participantNames: names, blockedBy });

test('who is blocked: both ways round for the lists, and by whom for whoever can lift it', () => {
  const { blockWith, blockedByMe, blocksNow, blocksUntold, blockTold, onBlocks, pairId, putBlocks } = chatBlock;
  assert.deepEqual([pairId('b', 'a'), pairId('a', 'b')], ['a_b', 'a_b']);
  let drawn = 0;
  const off = onBlocks(() => { drawn++; });
  putBlocks('me', []);
  drawn = 0;
  putBlocks('me', [thread('open', [])]);   // a new message, in a chat with no block
  assert.equal(drawn, 0, 'no list is drawn again for it');
  putBlocks('me', [thread('open', []), thread('a', ['me'], { a: 'דנה' }), thread('b', ['b']), thread('c', ['me', 'c'])]);
  assert.equal(drawn, 1);
  assert.deepEqual(['open', 'a', 'b', 'c', 'nobody'].map((u) => blockWith(u)), ['none', 'mine', 'other', 'mine', 'none']);
  assert.deepEqual([...blocksNow().hidden], ['a', 'b', 'c']);
  assert.deepEqual(blockedByMe(), [{ otherUid: 'a', stored: 'דנה' }, { otherUid: 'c', stored: '' }]);
  // Said again to the server: one's own block, with a request still waiting, once a minute.
  const rows = [{ status: 'pending', clientUid: 'a', cleanerId: 'me' }, { status: 'pending', clientUid: 'b', cleanerId: 'me' }, { status: 'confirmed', clientUid: 'me', cleanerId: 'c' }];
  assert.deepEqual(blocksUntold(rows, 0), ['a_me']);
  blockTold('a_me', 0);
  assert.deepEqual([blocksUntold(rows, 59_000), blocksUntold(rows, 60_000)], [[], ['a_me']]);
  // Another account on this phone: nobody of the last one's.
  putBlocks('', []);
  assert.deepEqual([blocksNow().hidden.size, blockWith('a')], [0, 'none']);
  off();
});

/** One window of lib/ChatSafety, on `threads`; what it saved and said. */
const safety = (name, props, threads, { fail = false, me = 'me', stopped = false } = {}) => {
  const did = { saved: [], said: [], closed: 0, fail };
  chatBlock.putBlocks(me, threads);
  const w = mount((hooks) => loadLib('lib/ChatSafety.tsx', world(hooks, {
    './firebase': { auth: { currentUser: me ? { uid: me } : null } }, './chatBlock': chatBlock, './useBlocks': { useBlocks: () => chatBlock.blocksNow() }, './useBlocked': { useBlocked: () => stopped },
    './chatName': chatName, './chatNames': { readChatName: async (uid, stored) => stored || uid }, './ReportSheet': { ReportSheet: 'ReportSheet' },
    './HeaderButton': { __esModule: true, default: 'HeaderButton' },
    './pairBlock': { setBlocked: async (...a) => { if (did.fail) throw new Error('no'); did.saved.push(a); } },
  }))[name], { onSaid: (m) => did.said.push(m), ...props });
  // Drawn afresh before it is read: a part with state of its own is read once a draw.
  return { did, w, sees: (x) => w.draw().texts().includes(x), press: (x) => { w.draw(); w.press(x); }, open: () => { w.draw().all().find((e) => e.type === 'HeaderButton').props.onPress(); w.draw(); } };
};

test('an account the management blocked reports as anybody, and is not offered to block or to unblock: the rules refuse both', () => {
  for (const threads of [[], [thread('a', ['me'])]]) {
    const x = safety('ChatMore', { otherUid: 'a', name: 'דנה' }, threads, { stopped: true });
    x.open();
    assert.ok(x.sees('דיווח'));
    for (const no of ['חסימה', 'ביטול החסימה']) assert.ok(!x.sees(no), no);
    x.press('דיווח');
    const sheet = x.w.draw().all().find((e) => e.type === 'ReportSheet');
    assert.deepEqual([sheet.props.about.chatId, sheet.props.onBlock], ['a_me', undefined], 'nor in the report');
    assert.equal(safety('BlockedList', {}, threads, { stopped: true }).w.draw().texts().length, 0);
  }
});

test('"more" in the chat: a block is asked for in words, saved and said; one that was not saved is said and can be tried again', async () => {
  const x = safety('ChatMore', { otherUid: 'a', name: 'דנה' }, []);
  assert.equal(x.w.draw().all().find((e) => e.type === 'HeaderButton').props.label, 'עוד');
  x.open();
  assert.ok(x.sees('דיווח') && x.sees('חסימה'));
  x.press('חסימה');
  assert.ok(x.sees(fill('chatBlockAsk', { name: 'דנה' })));
  assert.deepEqual(x.did.saved, [], 'not before the answer');
  x.did.fail = true;
  x.press('חסימה');
  await x.w.answered();
  assert.ok(x.sees('החסימה לא נשמרה. אפשר לנסות שוב.'));
  assert.deepEqual(x.did.said, []);
  x.did.fail = false;
  x.press('חסימה');
  await x.w.answered();
  assert.deepEqual([x.did.saved, x.did.said], [[['me', 'a', true]], ['החסימה נשמרה.']]);
  assert.ok(!x.sees('ביטול'), 'and the window goes');
  // Once blocked: the same place lifts it, with nothing asked.
  const lift = safety('ChatMore', { otherUid: 'a', name: 'דנה' }, [thread('a', ['me'])]);
  lift.open();
  lift.press('ביטול החסימה');
  await lift.w.answered();
  assert.deepEqual([lift.did.saved, lift.did.said], [[['me', 'a', false]], ['החסימה בוטלה.']]);
  // Nobody to block: a demo provider, or a chat that is not there yet.
  for (const otherUid of ['7', 'bot_12', '']) assert.ok(!safety('ChatMore', { otherUid, name: '' }, []).w.draw().all().some((e) => e.type === 'HeaderButton'), otherUid);
});

test('a report from the chat says which chat and whom, and offers the block after it', () => {
  const x = safety('ChatMore', { otherUid: 'a', name: 'דנה' }, []);
  x.open();
  x.press('דיווח');
  const report = () => x.w.draw().all().find((e) => e.type === 'ReportSheet');
  const { about, onBlock } = report().props;
  assert.deepEqual(about, { type: 'chat', target: 'דנה', targetUid: 'a', chatId: 'a_me' });
  onBlock();
  assert.ok(x.sees(fill('chatBlockAsk', { name: 'דנה' })));
  // Already blocked: it is not offered again.
  const y = safety('ChatMore', { otherUid: 'a', name: 'דנה' }, [thread('a', ['me'])]);
  y.open(); y.press('דיווח');
  assert.equal(y.w.draw().all().find((e) => e.type === 'ReportSheet').props.onBlock, undefined);
  // The report window itself: the reasons of a chat, and that its last messages go with it.
  const { w } = sheet({ about, onBlock });
  for (const s of ['שפה פוגעת', 'הטרדה', 'ניסיון הונאה', 'אחר']) assert.ok(w.button(s), s);
  assert.ok(w.says('דיווח על דנה') && w.says(he.repChatNote));
});

test('the line in place of the writing line: only whoever blocked is told so, and can lift it', async () => {
  const mine = safety('ChatBlockedLine', { otherUid: 'a', mine: true }, []);
  assert.ok(mine.sees('השיחה חסומה. אפשר לכתוב שוב אחרי ביטול החסימה.'));
  mine.press('ביטול החסימה');
  await mine.w.answered();
  assert.deepEqual([mine.did.saved, mine.did.said], [[['me', 'a', false]], ['החסימה בוטלה.']]);
  const other = safety('ChatBlockedLine', { otherUid: 'a', mine: false }, []);
  assert.deepEqual(other.w.draw().texts(), ['אי אפשר לשלוח הודעות בשיחה הזאת.']);
});

test('under the conversations: whom this reader blocked, opened by a press; nothing when there is nobody', () => {
  assert.deepEqual(safety('BlockedList', {}, [thread('b', ['b'])]).w.draw().texts(), [], 'blocked by the other side is not said');
  const x = safety('BlockedList', {}, [thread('a', ['me']), thread('b', ['b']), thread('c', ['me'])]);
  assert.deepEqual(x.w.draw().texts(), ['חסומים (2)']);
  x.press('חסומים (2)');
  assert.equal(x.w.draw().texts().filter((s) => s === 'ביטול החסימה').length, 2);
  chatBlock.putBlocks('', []);
});

test('a block is kept on the thread, one that is not there yet too, and the server hears of it once it is saved', async () => {
  const told = [];
  const run = async (docs, on) => {
    const wrote = [];
    const store = {
      doc: (_d, ...p) => p.join('/'), getDoc: async (p) => ({ data: () => docs[p] }), arrayUnion: (x) => `+${x}`, arrayRemove: (x) => `-${x}`,
      runTransaction: async (_d, fn) => fn({ get: async (p) => ({ exists: () => p in docs, data: () => docs[p] }), update: (p, d) => wrote.push(['update', p, d]), set: (p, d) => wrote.push(['set', p, d]) }),
    };
    const lib = loadLib('lib/pairBlock.ts', {
      'firebase/firestore': store, './chatBlock': chatBlock, './docShape': docShape, './firebase': { db: {} }, './notify': { notify: async (e) => { told.push([e, wrote.length]); } },
      './sendChatLine': { threadNames: (n) => ({ participantNames: Object.fromEntries(Object.entries(n).filter(([, v]) => v)) }) },
    });
    if (on !== undefined) await lib.setBlocked('me', 'a', on);
    return { wrote, lib, store };
  };
  assert.deepEqual((await run({ 'users/me': { name: 'אבי' } }, true)).wrote, [['set', 'chats/a_me', { participants: ['a', 'me'], participantNames: { me: 'אבי' }, blockedBy: ['me'] }]]);
  assert.deepEqual((await run({ 'chats/a_me': {} }, true)).wrote, [['update', 'chats/a_me', { blockedBy: '+me' }]], 'and no other field: the rules take none on a blocked thread');
  assert.deepEqual((await run({ 'chats/a_me': {} }, false)).wrote, [['update', 'chats/a_me', { blockedBy: '-me' }]]);
  assert.deepEqual(told, [[{ event: 'pair_blocked', chatId: 'a_me' }, 1], [{ event: 'pair_blocked', chatId: 'a_me' }, 1]], 'saved first; a lifted one tells nobody');
  // Inside the transaction that takes a job: the thread as it is now.
  for (const [docs, refused] of [[{}, false], [{ 'chats/a_me': { blockedBy: [] } }, false], [{ 'chats/a_me': { blockedBy: ['a'] } }, true]]) {
    const { lib, store } = await run(docs);
    const press = store.runTransaction({}, (tx) => lib.needOpenPair(tx, 'me', 'a'));
    if (refused) await assert.rejects(press, { name: 'PairBlockedError' }); else await press;
  }
});

test('the server is told again of a block it may not have heard of, by the bookings the app listens to', () => {
  const told = [];
  chatBlock.putBlocks('', []);
  const { tellBlocks } = loadLib('lib/useBlocks.ts', { react: {}, './chatBlock': chatBlock, './notify': { notify: async (e) => { told.push(e); } } });
  tellBlocks('client', [{ status: 'pending', clientUid: 'me', cleanerId: 'z' }]);
  assert.deepEqual(told, []);
  chatBlock.putBlocks('me', [thread('z', ['me'])]);
  assert.deepEqual(told, [{ event: 'pair_blocked', chatId: 'me_z' }], 'the block was heard after them');
  tellBlocks('cleaner', []);
  assert.equal(told.length, 1, 'once');
  chatBlock.putBlocks('', []);
  // Both listeners of the whole app, and no other place.
  const layout = read('../app/_layout.tsx');
  assert.match(layout, /tellBlocks\(role, lastDocs\[role\]\);/);
  assert.match(layout, /putBlocks\(uid, docs\);/);
  assert.match(layout, /putBlocks\('', \[\]\);/);
});

test('every place that writes a message in a chat, in both products where this repo can see them: a new one has to be added here, behind the block', () => {
  const files = ['app', 'lib'].flatMap((d) => fs.readdirSync(new URL(`../${d}`, import.meta.url)).map((f) => `${d}/${f}`)).filter((f) => /\.tsx?$/.test(f));
  const writes = Object.fromEntries(files.map((f) => {
    const src = read(`../${f}`);
    return [f, (src.match(/addDoc\(collection\(db, 'chats', [^)]+, 'messages'\)|await sendChatText\(/g) ?? []).length + (src.match(/tx\.set\(message, /g) ?? []).length];
  }).filter(([, n]) => n));
  // home.tsx: three of the booking's chat, three of the chat window. A demo card answers by itself no more.
  assert.deepEqual(writes, { 'app/home.tsx': 6, 'app/messages.tsx': 3, 'app/profile.tsx': 4, 'lib/sendChatLine.ts': 1 });
  // Each line to write on has the block's line in its place, and each recorder stops with it.
  for (const [f, n] of [['app/home.tsx', 2], ['app/messages.tsx', 1], ['app/profile.tsx', 2]]) {
    const src = read(`../${f}`);
    assert.equal(src.split('<ChatField').length - 1, n, f);
    assert.equal((src.match(/[bB]lock !== 'none' \? <ChatBlockedLine /g) ?? []).length, n, f);
    for (const at of src.split('<ChatField').slice(0, -1)) assert.ok(at.lastIndexOf('<ChatBlockedLine ') > at.length - 2600, `${f}: right before it`);
    const recorders = src.match(/useHoldToRecord\([\s\S]*?\);/g) ?? [];
    for (const r of recorders) assert.match(r, /[bB]lock === 'none'/, f);
  }
  // The two that write by themselves ask first (lib/tellApproved, lib/AskPaySheet).
  for (const f of files.filter((x) => /sendChatLine\(\{/.test(read(`../${x}`)) && x !== 'lib/sendChatLine.ts')) assert.match(read(`../${f}`), /blockWith\(/, f);
});

test('the lists of the app leave out whoever has a block between the two', () => {
  const home = read('../app/home.tsx'), profile = read('../app/profile.tsx');
  assert.match(home, /realCleaners\.filter\(r => !blockedPeople\.has\(r\.id\)/, 'the providers, and the map with them');
  assert.match(home, /myBookings=\{againBookings\}/, 'book again');
  assert.match(home, /for \(const cd of cleanersSnap\.docs\) \{[^{}]*if \(blockWith\(cd\.id\) !== 'none'\) continue;/, 'an urgent request rings');
  assert.match(home, /if \(blockWith\(cleaner\.id\) !== 'none'\) return Alert\.alert\('', trNow\('bookBlockedPair'\)\);/, 'a form left open');
  assert.match(home, /!releasedByMe\(r, auth\.currentUser\?\.uid\) && blockWith\(String\(r\.clientUid \|\| ''\)\) === 'none'\)/, 'the window of a new request');
  assert.match(profile, /!releasedByMe\(r, auth\.currentUser\?\.uid\) && !blockedPeople\.has\(String\(r\.clientUid \|\| ''\)\)/, 'her urgent requests');
});

test('a report about a chat, on the admin\'s card: whom it is about, the last messages folded, and the block', () => {
  const users = [{ uid: 'c1', name: 'דנה', phone: '0501112222', email: 'dana@x.com' }, { uid: 'u1', name: 'אבי' }];
  const card = (over = {}, all = users) => {
    const did = [];
    const report = docShape.shapeReport({ type: 'chat', target: 'דנה', targetUid: 'c1', reportedBy: 'u1', lines: [{ by: 'c1', at: '2026-12-24T10:00:00.000Z', text: 'שורה גסה' }, { by: 'u1', at: '', text: '[תמונה]' }], ...over });
    const w = mount((hooks) => loadLib('lib/AdminChatReport.tsx', world(hooks)).AdminChatReport, { report, users: all, C: {}, onBlock: (u) => did.push(u.uid) });
    return { w, did };
  };
  const { w, did } = card();
  for (const s of ['על מי הדיווח: דנה', '0501112222', 'dana@x.com', 'ההודעות האחרונות (2)']) assert.ok(w.says(s), s);
  assert.ok(!w.says('שורה גסה'), 'folded');
  w.press('ההודעות האחרונות (2)');
  assert.ok(w.says('שורה גסה') && w.says('[תמונה]') && w.says('אבי') && w.texts().some((x) => /^דנה · /.test(x)));
  w.press('חסימת דנה');
  assert.deepEqual(did, ['c1']);
  assert.ok(card({ lines: undefined }).w.says('ההודעות לא צורפו.'));
  assert.ok(card({}, [{ ...users[0], blocked: true }]).w.says('החשבון חסום.'));
  assert.ok(card({}, [users[1]]).w.says(`על מי הדיווח: ${he.repGone}`));
});
