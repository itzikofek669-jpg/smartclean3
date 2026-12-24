// Reporting a review, and in a chat: reporting the other side and blocking them
// (24.12.2026). The windows are the app's own, drawn on the stand-in hooks; the
// website's are drawn in test/accountForms.test.mjs there, the server's part is in
// its test/notify.test.mjs, and the rules in its test/rules.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import * as reportKinds from '../.tsbuild/reportKinds.mjs';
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
