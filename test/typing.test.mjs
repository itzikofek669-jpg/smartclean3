// "מקליד…" in a chat (Ofek, 30.12.2026): the shared logic (lib/typing), and the
// hook of the chat on screen (lib/useTyping) run as it is on a database, a phone
// and a clock of the test's own. In the window itself: test/chats.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import * as typing from '../.tsbuild/typing.mjs';
import { loadLib, mount } from './drawn.mjs';

const { TYPING_AGAIN_MS, TYPING_SHOWN_MS, typedSince, typingUntil, typingWord, typingWriter } = typing;
const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const crossRepo = { skip: fs.existsSync(path.join(SITE, 'package.json')) ? false : `website repo not found at ${SITE}` };
const read = (p, root = APP) => fs.readFileSync(path.join(root, p), 'utf8');
const NOW = Date.parse('2026-12-30T12:00:00Z');
const LANGS = ['he', 'en', 'ru', 'uk', 'ar', 'fr', 'hi'];

// ── The logic ───────────────────────────────────────────────────────────────

test('one stamp as the typing starts and one every six seconds, never two on their way, and none for an empty line', async () => {
  const at = []; let now = 0; let answer = () => {};
  const w = typingWriter(() => { at.push(now); return new Promise((go) => { answer = go; }); }, () => now);
  const land = async () => { answer(); await null; await null; };
  w.typed(''); w.typed('  ');
  assert.deepEqual(at, []);
  for (const t of [0, 500, 5999]) { now = t; w.typed('א'); await land(); }
  assert.deepEqual(at, [0]);
  for (const t of [6000, 7000, 12_000]) { now = t; w.typed('א'); await land(); }
  assert.deepEqual(at, [0, 6000, 12_000]);
  now = 18_000; w.typed('א');
  now = 90_000; w.typed('א'); w.sent(); w.typed('א');
  assert.equal(at.length, 4, 'with no answer the first one waits alone');
});

test('it stands ten seconds, by what is left of it when the chat was opened on it', () => {
  assert.equal(typingUntil(NOW - 3_600_000, NOW, false), NOW + TYPING_SHOWN_MS, 'came just now, whatever the two clocks say');
  assert.equal(typingUntil(NOW - 4000, NOW, true), NOW + 6000);
  assert.deepEqual([typingUntil(NOW - 86_400_000, NOW, true), typingUntil(null, NOW, false), typingUntil(NOW, NOW, false, NOW - 100)], [0, 0, 0]);
  assert.ok(TYPING_SHOWN_MS > TYPING_AGAIN_MS, 'or it blinks');
});

test('the stamp a chat was opened on: theirs to say only when it is later than what they last sent', () => {
  const sent = (...ago) => ago.map((ms) => ({ createdAt: new Date(NOW - ms).toISOString() }));
  assert.equal(typedSince(NOW, null), false, 'not known yet');
  assert.equal(typedSince(NOW, []), true);
  assert.deepEqual([typedSince(NOW - 5000, sent(90_000, 2000)), typedSince(NOW - 5000, sent(5000)), typedSince(NOW - 5000, sent(90_000))], [false, false, true]);
  // Straight on after a message, by the writer's own two seconds, and a message with no time.
  assert.deepEqual([typedSince(NOW, sent(2000)), typedSince(NOW, [{}])], [true, true]);
});

// ── The hook ────────────────────────────────────────────────────────────────

/** The chat on screen: `me` here and `x` on the other side. `refuse`: the rules do not know of it yet. */
function side(ctx, props = {}, { refuse = false, me = 'me' } = {}) {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
  const s = { listeners: [], wrote: [], hear: new Set(), refuse };
  const box = {};
  const answer = (at, { cache = false, pending = false } = {}) => ({
    metadata: { fromCache: cache, hasPendingWrites: pending }, data: () => (at === null ? undefined : { at: { toMillis: () => at } }),
  });
  const rig = mount((hooks) => {
    const { useTyping } = loadLib('lib/useTyping.ts', {
      react: { __esModule: true, ...hooks }, './firebase': { auth: { currentUser: me ? { uid: me } : null }, db: {} }, './typing': typing,
      'react-native': { AppState: { addEventListener: (_e, fn) => { s.hear.add(fn); return { remove: () => s.hear.delete(fn) }; } } },
      'firebase/firestore': {
        doc: (_db, ...p) => p.join('/'), serverTimestamp: () => 'the server\'s time',
        setDoc: (ref, data) => { s.wrote.push([ref, data, Date.now() - NOW]); return s.refuse ? Promise.reject(new Error('permission-denied')) : s.hang ? new Promise(() => {}) : Promise.resolve(); },
        onSnapshot: (ref, options, next, error) => {
          assert.equal(options.includeMetadataChanges, true, 'that the line is down comes only so');
          const l = { ref, next, error, live: true };
          s.listeners.push(l);
          return () => { l.live = false; };
        },
      },
    });
    // `theirs`: how many messages they have there, the last one sent at `sentAt`.
    const said = (n, at) => n === null ? null : Array.from({ length: n }, () => ({ createdAt: new Date(at).toISOString() }));
    return (p) => { box.now = useTyping(p.chatId, p.otherUid, { open: p.open, begun: p.begun, theirs: said(p.theirs, p.sentAt) }); return null; };
  }, { chatId: 'me_x', otherUid: 'x', open: true, begun: true, theirs: 2, sentAt: NOW - 3_600_000, ...props });
  const on = () => s.listeners.filter((l) => l.live);
  Object.defineProperty(s, 'shown', { get: () => box.now.shown });
  return Object.assign(s, {
    rig, on,
    /** An answer of the listener: the other side's stamp, or null for none. */
    hears: (at, how) => { on()[0].next(answer(at, how)); rig.draw(); },
    async type(text = 'שלום') { box.now.typed(text); await rig.answered(); },
    sent: () => box.now.sent(),
    wait: (ms) => { ctx.mock.timers.tick(ms); rig.draw(); },
    app: (st) => { s.hear.forEach((fn) => fn(st)); rig.draw(); },
    set: (p) => rig.set(p),
  });
}

test('the writer: the stamp of this side alone, as it starts and again after six seconds, and anew after a message', async (ctx) => {
  const s = side(ctx);
  s.hears(null);
  await s.type('ש');
  assert.deepEqual(s.wrote, [['chats/me_x/typing/me', { at: 'the server\'s time' }, 0]]);
  s.wait(TYPING_AGAIN_MS - 1); await s.type('של');
  assert.equal(s.wrote.length, 1);
  s.wait(1); await s.type('שלו');
  assert.deepEqual(s.wrote.map((w) => w[2]), [0, 6000]);
  s.sent();
  await s.type('');
  assert.equal(s.wrote.length, 2, 'a cleared line is nobody typing');
  s.wait(1900); await s.type('ו');
  assert.equal(s.wrote.length, 2, 'too soon: the other side would take it for the last message\'s');
  s.wait(100); await s.type('וע');
  assert.deepEqual(s.wrote.map((w) => w[2]), [0, 6000, 8000]);
});

test('the writer: nothing with nobody to write to, with no thread, or before the server answered', async (ctx) => {
  const s = side(ctx);
  await s.type();
  assert.equal(s.wrote.length, 0, 'no answer yet: this phone may have no line');
  s.hears(null);
  for (const [why, off, back] of [['closed', { open: false }, { open: true }], ['no message there yet', { begun: false }, { begun: true }], ['no chat on screen', { chatId: '' }, { chatId: 'me_x' }], ['nobody', { otherUid: '' }, { otherUid: 'x' }], ['oneself', { otherUid: 'me' }, { otherUid: 'x' }]]) {
    s.set(off); await s.type();
    assert.equal(s.wrote.length, 0, why);
    s.set(back); s.hears(null);
  }
  await s.type();
  assert.equal(s.wrote.length, 1);
});

test('the writer: with the line down nothing is kept for later, and it goes on when the line is back', async (ctx) => {
  const s = side(ctx);
  s.hears(null);
  s.hears(null, { cache: true });
  await s.type(); s.wait(60_000); await s.type();
  assert.equal(s.wrote.length, 0);
  s.hears(null);
  await s.type();
  assert.equal(s.wrote.length, 1);
  // The line went in the middle, before the phone knew of it: that one waits alone.
  s.hang = true;
  s.wait(6000); await s.type(); s.wait(60_000); await s.type(); await s.type();
  assert.equal(s.wrote.length, 2);
});

test('refused, to write or to read: the chat goes on, silently', async (ctx) => {
  // A rejection nobody took would fail this file.
  const s = side(ctx, {}, { refuse: true });
  s.hears(null);
  await s.type();
  s.wait(1000); await s.type();
  assert.equal(s.wrote.length, 1, 'not for every key');
  s.wait(5000); await s.type();
  assert.equal(s.wrote.length, 2);
  s.on()[0].error(new Error('permission-denied'));
  s.rig.draw();
  assert.equal(s.shown, false);
  s.wait(60_000); await s.type();
  assert.deepEqual([s.wrote.length, s.listeners.length], [2, 1], 'rules of before: nothing is written, and it is not asked again');
  assert.doesNotMatch(read('lib/useTyping.ts'), /logError|Alert/);
});

test('the reader: it comes, stands on while they type, and goes by itself', (ctx) => {
  const s = side(ctx);
  assert.deepEqual(s.on().map((l) => l.ref), ['chats/me_x/typing/x']);
  s.hears(NOW - 86_400_000);
  assert.equal(s.shown, false, 'yesterday\'s');
  s.wait(5000);
  s.hears(NOW + 5000);
  assert.equal(s.shown, true);
  s.wait(6000); s.hears(NOW + 11_000);
  s.wait(TYPING_SHOWN_MS - 1);
  assert.equal(s.shown, true, 'one timer, of the last stamp');
  s.hears(NOW + 11_000);   // the same one again, for its metadata alone
  s.wait(1);
  assert.equal(s.shown, false);
  // Their phone's clock is an hour off: it came just now all the same.
  s.hears(NOW - 3_600_000);
  assert.equal(s.shown, true);
});

test('the reader: a chat opened while they type says so for what is left', (ctx) => {
  const s = side(ctx);
  s.hears(NOW - 4000);
  s.wait(5999);
  assert.equal(s.shown, true);
  s.wait(1);
  assert.equal(s.shown, false);
});

test('the reader: a chat opened from the push of a message does not take its last stamp for typing', (ctx) => {
  const s = side(ctx, { theirs: null });
  s.hears(NOW - 4000);
  assert.equal(s.shown, false, 'the messages are not here yet');
  s.set({ theirs: 3, sentAt: NOW - 2000 });
  assert.equal(s.shown, false);
  s.wait(1000); s.hears(NOW + 1000);
  assert.equal(s.shown, true, 'now they do type');
  s.set({ chatId: 'me_y', otherUid: 'y', theirs: null });
  s.hears(NOW - 4000);
  s.set({ theirs: 3, sentAt: NOW - 60_000 });
  assert.equal(s.shown, true, 'typed since the last one');
  s.wait(TYPING_SHOWN_MS);
  assert.equal(s.shown, false);
});

test('the reader: their message takes it away at once, the first of a chat too, and its own last stamp does not bring it back', (ctx) => {
  const s = side(ctx, { theirs: null });
  s.hears(null);
  s.set({ theirs: 0 });
  s.hears(NOW);
  assert.equal(s.shown, true, 'the messages that were there are no news');
  s.wait(2000);
  s.set({ theirs: 1 });
  assert.equal(s.shown, false);
  s.wait(300); s.hears(NOW + 1900);
  assert.equal(s.shown, false, 'written before the message, and came after it');
  s.wait(3000); s.hears(NOW + 5300);
  assert.equal(s.shown, true, 'and the next one is news');
  s.set({ theirs: 0 });
  assert.equal(s.shown, true, 'a message of theirs deleted is no message');
});

test('the reader: what waited while the line was down or the app was away may be old', (ctx) => {
  const s = side(ctx);
  s.hears(null);
  s.hears(null, { cache: true });
  s.wait(600_000); s.hears(NOW + 60_000);
  assert.equal(s.shown, false, 'the line is back');
  s.app('background'); s.wait(600_000); s.app('active');
  s.hears(NOW + 900_000);
  assert.equal(s.shown, false, 'the app is back in front');
  s.hears(NOW + 1_200_000);
  assert.equal(s.shown, true);
  s.hears(null, { pending: true });
  assert.equal(s.shown, true, 'a write of this phone\'s own that waits is no answer');
});

test('the reader: closed when the chat is left, and another chat in the same window starts without the word', (ctx) => {
  const s = side(ctx);
  s.hears(null); s.hears(NOW);
  assert.equal(s.shown, true);
  s.set({ chatId: 'me_y', otherUid: 'y', theirs: 7 });
  assert.deepEqual([s.shown, s.on().map((l) => l.ref)], [false, ['chats/me_y/typing/y']]);
  s.hears(NOW);
  assert.equal(s.shown, true, 'seven messages there are not seven that came');
  s.set({ open: false });
  assert.deepEqual([s.shown, s.on().length], [false, 0], 'blocked');
  s.set({ open: true, chatId: '' });
  assert.deepEqual([s.shown, s.on().length], [false, 0], 'the window closed');
  s.set({ chatId: 'me_y' });
  s.hears(NOW - 86_400_000);
  assert.equal(s.shown, false);
  s.rig.leave();
  assert.deepEqual([s.on().length, s.hear.size], [0, 0]);
});

// ── The same on the website ─────────────────────────────────────────────────

test('the word: seven languages, each its own, and the same size, weight and colour as on the website', crossRepo, () => {
  assert.equal(new Set(LANGS.map(typingWord)).size, LANGS.length);
  assert.equal(typingWord('he'), 'מקליד…');
  assert.equal(read('lib/typing.ts'), read('src/lib/typing.ts', SITE), 'the words and the times');
  const css = read('src/styles/global.css', SITE);
  const rule = (sel) => { const at = css.indexOf(`\n${sel} {`); assert.ok(at > 0, sel); return css.slice(at, css.indexOf('}', at)); };
  const app = read('app/messages.tsx');
  const word = /\n {4}typing: +\{(.*)\},\n/.exec(app)[1];
  assert.deepEqual([/font-size: (\d+)px/.exec(rule('.chat-typing'))[1], /font-weight: (\d+)/.exec(rule('.chat-typing'))[1]], ['13', '700']);
  assert.match(word, /fontSize: 13, .*fontWeight: '700'/);
  // White on the blue of the header, as the name over it.
  const colour = (sel) => /[^-]color: ([^;]+);/.exec(rule(sel))[1];
  assert.equal(colour('.chat-typing'), colour('.chat-head .booking-title'));
  assert.match(word, /color: c\.white/);
  assert.match(app, /headerTitle: \{ fontSize: 16, fontWeight: '800', color: c\.white/);
  // Read aloud in both, politely.
  assert.match(read('src/pages/Messages.tsx', SITE), /className="chat-typing" aria-live="polite">\{[\w.]+ \? typingWord\(lang\) : ''\}/);
  assert.match(app, /<T accessibilityLiveRegion="polite" [^\n]*style=\{cs\.typing\}>\{keys\.shown \? typingWord\(lang\) : ''\}/);
});
