// "מקליד…" in the chats of the home screen (Ofek, 30.12.2026: "ראה שזה בכל הצאטים"):
// the chat window, and the chat inside a booking's window on both screens that draw it.
// Each is cut out of app/home.tsx and drawn (test/drawn.mjs) over the hook itself
// (lib/useTyping), on a database, a phone and a clock of the test's own: what is read
// here is what would stand on the screen, and what would be written. The hook and its
// times: test/typing.test.mjs. The messages screen: test/chats.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEXT } from '../.tsbuild/textColors.mjs';
import * as typing from '../.tsbuild/typing.mjs';
import * as chatName from '../.tsbuild/chatName.mjs';
import { chatLine } from '../.tsbuild/chatAria.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { contrast } from './contrast.mjs';
import { loadLib, mount, screenPart, windowParts, wordsOf } from './drawn.mjs';

const { TYPING_AFTER_MESSAGE_MS, TYPING_AGAIN_MS, TYPING_SHOWN_MS, typingWord } = typing;
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const home = read('app/home.tsx');
const he = translations.he;
const trNow = (k) => he[k] ?? k;
const NOW = Date.parse('2026-12-30T12:00:00Z');
const WORD = 'מקליד…';
const SAID = [{ id: '1', fromUid: 'x', text: 'שלום' }, { id: '2', fromUid: 'me', text: 'היי' }];
const PARTS = Object.fromEntries(['T', 'View', 'StatusBar', 'ScrollView', 'TouchableOpacity', 'Image', 'KeyboardAvoidingView', 'ActivityIndicator', 'ChatField', 'ChatIcon', 'ChatPlayIcon', 'ChatWaiting', 'ChatTime', 'IncomingText', 'ChatText', 'ChatGone', 'ListNotLoaded', 'ChatPhotoViewer', 'PhotoNote', 'BitCard', 'NoteToast', 'HeaderButton', 'ChatMore', 'ChatBlockedLine', 'ChatNote'].map((k) => [k, k]));

/** The screen's own colours and styles, as numbers. */
const palettes = ['NORMAL_COLORS', 'HC_COLORS'].map((n) => screenPart(cut(read('lib/LanguageContext.tsx'), `const ${n}: AppColors = {`, '\n};\n', n), n, { TEXT }));
const createS = screenPart(cut(home, 'function createS(c: AppColors) {', '\n}\n', 'the styles'), 'createS', { StyleSheet: { create: (x) => x }, BTN: {}, BTN_SM: {}, CHAT_BTN: {}, CHAT_FIELD_RADIUS: 1 });
const flat = (style) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

// ── The three places, each over one state ───────────────────────────────────

/** What every one of them asks of the phone. */
const phone = (hooks, s) => ({
  ...PARTS, ...hooks, useTyping: s.hook(hooks), typingWord, isDemoId: chatName.isDemoId, TEXT, trNow, chatLine, auth: { currentUser: { uid: 'me' } }, isAdminEmail: () => false, db: {},
  useLanguage: () => ({ t: he, lang: 'he', isRTL: true }), useChatBlock: () => s.block, useStickToEnd: () => ({}), useVoicePlayer: () => ({ playingId: null, play() {} }), isRtlNow: () => true,
  chatImageUri: () => '', CHAT_BTN: {}, CHAT_FIELD_RADIUS: 1, CHAT_TIME_ON_COLOR: {}, TRANSLATE_LAST: 5,
  collection: (_db, ...p) => p.join('/'), doc: (_db, ...p) => p.join('/'), arrayUnion: (x) => x, setDoc: async () => {}, getDoc: async () => ({ data: () => null }), threadNames: () => ({}), notify: async () => {},
  sendChatText: async (_chat, m) => { if (s.lost) throw new Error('offline'); s.left.push(m.text); }, useUnsentText() {}, notSavedText: () => '', logError() {}, Alert: { alert: (...x) => s.said.push(x) },
});

function chatModal(hooks, s) {
  const ChatModal = screenPart(cut(home, 'function ChatModal({', '\n}\n', 'the chat window'), 'ChatModal', {
    ...windowParts, ...phone(hooks, s), useAppColors: () => palettes[0], createS, useSafeAreaInsets: () => ({ top: 47, bottom: 34 }), Keyboard: { addListener: () => ({ remove() {} }) }, Platform: { OS: 'ios' },
    useHoldToRecord: () => ({ recording: false }), useChatMessages: () => ({ messages: s.messages, load: s.load, again() {}, gone: s.gone }), useBitCards: () => ({ rows: s.messages, jobOf() {}, sheet: null }), setActiveChat() {}, onCloseChats: () => () => {},
  });
  return () => ChatModal({ cleaner: s.up ? { uid: s.other, name: 'דנה' } : null, visible: s.up && !s.stopped, onClose() {} });
}

/** Each `<InlineBookingChat …/>` of the booking's window, with the names of that window. */
const drawnAt = home.split('<InlineBookingChat\n').slice(1).map((x) => `const drawn = () => <InlineBookingChat\n${x.slice(0, x.indexOf('/>'))}/>;`);
function bookingChat(place) {
  return (hooks, s) => {
    const env = phone(hooks, s);
    const InlineBookingChat = screenPart(cut(home, 'function InlineBookingChat({', '\n}\n', 'the chat of the booking'), 'InlineBookingChat', env);
    return () => {
      const [text, setInlineChatText] = hooks.useState('');
      const names = {
        ...env, InlineBookingChat: 'InlineBookingChat', C: palettes[0], inlineChatOpen: s.up, setInlineChatOpen() {}, bookedDetails: { cleanerUid: s.other, name: 'דנה' }, inlineChatId: ['me', s.other].sort().join('_'),
        inlineChatMsgs: s.messages, inlineChat: { load: s.load, again() {}, gone: s.gone }, inlineChatText: text, setInlineChatText, inlineVoice: { recording: s.recording }, inlineChatScroll: { current: null }, sendInlineImage() {},
      };
      const sendInlineChat = screenPart(cut(home, 'const sendInlineChat = async () => {', '\n  };\n', 'the send'), 'sendInlineChat', names);
      const it = screenPart(drawnAt[s.place ?? place], 'drawn', { ...names, sendInlineChat })();
      s.key = it.key;
      return InlineBookingChat(it.props);
    };
  };
}
const PLACES = [['the chat window', chatModal], ['the chat of a booking that waits', bookingChat(0)], ['the chat of a confirmed booking', bookingChat(1)]];

/** One of them on screen: `me` here and `x` on the other side, two messages said, and the server answering. */
function on(ctx, make, state = {}) {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
  const s = { up: true, other: 'x', block: 'none', gone: false, load: 'ready', messages: SAID, lost: false, left: [], said: [], wrote: [], listeners: [], hear: new Set(), ...state };
  s.hook = (hooks) => loadLib('lib/useTyping.ts', {
    react: { __esModule: true, ...hooks }, './firebase': { auth: { currentUser: { uid: 'me' } }, db: {} }, './typing': typing,
    'react-native': { AppState: { addEventListener: (_e, fn) => { s.hear.add(fn); return { remove: () => s.hear.delete(fn) }; } } },
    'firebase/firestore': {
      doc: (_db, ...p) => p.join('/'), serverTimestamp: () => 'now', setDoc: async (ref, data) => { s.wrote.push([ref, data]); },
      onSnapshot: (ref, _how, next) => { const l = { ref, next, live: true }; s.listeners.push(l); return () => { l.live = false; }; },
    },
  }).useTyping;
  const rig = mount((hooks) => make(hooks, s));
  const live = () => s.listeners.filter((l) => l.live).map((l) => l.ref);
  const w = Object.assign(s, {
    rig, live,
    set: (more) => { Object.assign(s, more); return rig.draw(); },
    /** The other side's stamp, or null for none, from the server. */
    hears: (at = Date.now()) => { s.listeners.find((l) => l.live)?.next({ metadata: { fromCache: false, hasPendingWrites: false }, data: () => (at === null ? undefined : { at: { toMillis: () => at } }) }); rig.draw(); },
    wait: (ms) => { ctx.mock.timers.tick(ms); rig.draw(); },
    line: () => rig.all().find((e) => e.type === 'T' && e.props.accessibilityLiveRegion === 'polite'),
    word: () => { const l = w.line(); return l ? wordsOf(l) : null; },
    field: () => rig.all().find((e) => e.type === 'ChatField')?.props,
    /** A person's key. */
    async write(text) { w.field().onChangeText(text); await rig.answered(); },
    async send() { rig.press(he.sendBtn); await rig.answered(); },
    /** All that is drawn but the word itself, its line too: what it is, how it looks, and what it says. */
    rest: () => rig.all().map((e) => [e.type, flat(e.props.style), /^T/.test(String(e.type)) ? wordsOf(e).replace(WORD, '') : '']),
  });
  w.hears(state.first ?? null);
  return w;
}

test('the header of the chat window is laid out as the one of the messages screen', () => {
  const cs = screenPart(cut(read('app/messages.tsx'), 'function createCS(c: AppColors) {', '\n}\n', 'the styles'), 'createCS', { StyleSheet: { create: (x) => x }, TEXT, BTN: {}, BTN_SM: {}, CHAT_BTN: {}, CHAT_FIELD_RADIUS: 1, HEADER_BTN: {} })(palettes[0]);
  const s = createS(palettes[0]);
  assert.deepEqual([s.chatWho, s.chatTyping], [cs.headerWho, cs.typing]);
});

test('the booking\'s chat is drawn in two places, by one key, each under the name of the provider', () => {
  assert.equal(drawnAt.length, 2);
  // The word stands there with no name: the details over the chat have it.
  for (const from of ['if (showWaiting && bookedDetails) {', 'if (showSuccess && bookedDetails) {']) assert.match(cut(home, from, '<InlineBookingChat', from), />\{bookedDetails\.name\}<\/T>/);
});

for (const [name, make] of PLACES) {
  test(`${name}: the word comes, goes by itself or with the message, and nothing else is any different`, (ctx) => {
    const w = on(ctx, make);
    const before = w.rest();
    assert.deepEqual([w.word(), w.line().props.accessibilityElementsHidden], ['', true], 'its line is there before it');
    if (make === chatModal) { const all = w.rig.all(); assert.equal(all[all.indexOf(w.line()) - 1].props.numberOfLines, undefined, 'the whole name over it, however long'); }
    w.hears();
    assert.deepEqual([w.word(), w.line().props.accessibilityElementsHidden, w.line().props.numberOfLines], [WORD, false, 1]);
    assert.deepEqual(w.rest(), before);
    w.wait(TYPING_SHOWN_MS - 1);
    assert.equal(w.word(), WORD);
    w.wait(1);
    assert.equal(w.word(), '');
    assert.deepEqual(w.rest(), before);
    w.hears(NOW + 60_000);
    assert.equal(w.word(), WORD);
    w.set({ messages: [...SAID, { id: '3', fromUid: 'me', text: 'רגע' }] });
    assert.equal(w.word(), WORD, 'a message of this side\'s own is not theirs');
    w.set({ messages: [...w.messages, { id: '4', fromUid: 'x', text: 'בדרך' }] });
    assert.equal(w.word(), '', 'the message is here');
  });

  test(`${name}: opened from the push of a message, its last stamp is not somebody typing`, (ctx) => {
    const said = (ago) => [{ id: '1', fromUid: 'x', text: 'בדרך', createdAt: new Date(NOW - ago).toISOString() }];
    const w = on(ctx, make, { first: NOW - 4000, messages: said(2000) });
    assert.equal(w.word(), '');
    w.hears(NOW + 1);
    assert.equal(w.word(), WORD, 'and now they do type');
    ctx.mock.timers.reset();
    assert.equal(on(ctx, make, { first: NOW - 4000, messages: said(60_000) }).word(), WORD, 'typed since the last one');
  });

  test(`${name}: only a person's keys are told`, async (ctx) => {
    const w = on(ctx, make);
    await w.write('  ');
    assert.equal(w.wrote.length, 0);
    await w.write('ש'); await w.write('של');
    assert.deepEqual(w.wrote, [['chats/me_x/typing/me', { at: 'now' }]], 'one, and nothing of the text');
    w.wait(TYPING_AGAIN_MS);
    await w.write('שלו');
    assert.equal(w.wrote.length, 2);
    // Sent: the line is cleared by the window. The next message is told anew.
    await w.send();
    assert.deepEqual([w.left, w.field().value, w.wrote.length], [['שלו'], '', 2]);
    w.wait(TYPING_AFTER_MESSAGE_MS + 500);
    await w.write('ע');
    assert.equal(w.wrote.length, 3);
    // Send pressed on an empty line sends nothing, and starts nothing anew.
    await w.write(''); await w.send();
    w.wait(TYPING_AFTER_MESSAGE_MS + 500);
    await w.write('ע');
    assert.deepEqual([w.left.length, w.wrote.length], [1, 3]);
    // Not sent: the text comes back to the line, and nobody typed it.
    w.wait(TYPING_AGAIN_MS);
    w.lost = true;
    await w.send();
    assert.deepEqual([w.field().value, w.said.length, w.wrote.length], ['ע', 1, 3]);
    // From the keyboard's own "send" as well.
    w.lost = false;
    w.field().onSubmitEditing(); await w.rig.answered();
    assert.deepEqual([w.left, w.field().value, w.wrote.length], [['שלו', 'ע'], '', 3]);
  });

  test(`${name}: nothing is asked, shown or written with nobody to write to, and nothing written before the first message`, async (ctx) => {
    const w = on(ctx, make);
    for (const [why, off, back] of [['I blocked them', { block: 'mine' }, { block: 'none' }], ['they blocked me', { block: 'other' }, { block: 'none' }], ['deleted', { gone: true }, { gone: false }], ['a sample provider', { other: 'bot_3' }, { other: 'x' }]]) {
      w.hears(Date.now());
      assert.equal(w.word(), WORD, why);
      w.set(off);
      assert.deepEqual([w.word() || '', w.live()], ['', []], why);
      if (off.other) await w.write('שלום'); else assert.equal(w.field(), undefined, `${why}: there is no box`);
      assert.equal(w.wrote.length, 0, why);
      w.set(back); w.hears(null); w.wait(1000);
    }
    for (const [why, messages, load] of [['no message', [], 'ready'], ['not loaded yet', [], 'wait'], ['the first one has not left yet', [{ id: '1', fromUid: 'me', text: 'היי', pending: true }], 'ready']]) {
      w.set({ messages, load });
      await w.write('שלום');
      assert.equal(w.wrote.length, 0, why);
    }
    w.set({ messages: [{ id: '1', fromUid: 'me', text: 'היי', pending: false }], load: 'ready' });
    await w.write('שלום!');
    assert.equal(w.wrote.length, 1);
  });

  test(`${name}: the messages that were there are no news`, (ctx) => {
    const w = on(ctx, make, { messages: [], load: 'wait' });
    w.hears();
    assert.equal(w.word(), WORD);
    w.set({ messages: SAID, load: 'ready' });
    assert.equal(w.word(), WORD);
  });

  test(`${name}: one listener while it is up, and none left behind`, (ctx) => {
    const w = on(ctx, make);
    assert.deepEqual([w.live(), w.hear.size], [['chats/me_x/typing/x'], 1]);
    w.hears(); w.wait(500); w.set({ messages: [...SAID, { id: '3', fromUid: 'x', text: 'א' }] });
    assert.equal(w.listeners.length, 1);
    w.set({ up: false });
    assert.deepEqual([w.live(), w.hear.size], [[], 0], 'closed, or folded');
    w.set({ up: true });
    assert.deepEqual([w.live(), w.hear.size], [['chats/me_x/typing/x'], 1]);
    assert.equal(w.word(), '');
    w.rig.leave();
    assert.deepEqual([w.live(), w.hear.size], [[], 0]);
  });
}

test('the chat window: another provider in it starts with no word and an empty line, and that is not typing', async (ctx) => {
  const w = on(ctx, chatModal);
  w.hears(); await w.write('שלום');
  w.set({ other: 'y', messages: [], load: 'wait' });
  assert.deepEqual([w.word(), w.field().value, w.live(), w.wrote.length], ['', '', ['chats/me_y/typing/y'], 1]);
});

test('an account the management blocked: neither window is up, and neither chat is asked', (ctx) => {
  const w = on(ctx, chatModal);
  w.hears();
  w.set({ stopped: true });
  assert.deepEqual([w.word(), w.live()], ['', []]);
  assert.match(home, /<ChatModal +cleaner=\{chatWith\} visible=\{!!chatWith && !blocked\}/);
  assert.match(home, /<BookingModal\s+cleaner=\{booking\}\s+visible=\{!!booking && !blocked\}/);
});

test('the booking\'s chat: the waiting screen turns into the confirmed one, and it is the same chat', (ctx) => {
  const w = on(ctx, bookingChat(0));
  const { key } = w;
  w.hears();
  w.set({ place: 1 });
  assert.ok(key);
  assert.deepEqual([w.key, w.word(), w.listeners.length], [key, WORD, 1]);
});

// ── Where it stands, and that it reads ──────────────────────────────────────

test('the chat window: under the name, in the header\'s own colour and inside its own room', (ctx) => {
  const w = on(ctx, chatModal);
  w.hears();
  const all = w.rig.all();
  const at = all.indexOf(w.line());
  assert.equal(wordsOf(all[at - 1]), `${he.chatWithPrefix}דנה`);
  const [who, title, line] = [all[at - 2], all[at - 1], all[at]].map((e) => flat(e.props.style));
  const header = palettes.map((c) => createS(c)).map((s) => [s.modalHeader.backgroundColor, s.modalTitle.color, s.chatTyping.color]);
  for (const [ground, name, word] of header) { assert.equal(word, name); assert.ok(contrast(word, ground) >= 4.5); }
  assert.deepEqual([line.fontSize, line.fontWeight], [13, '700']);
  // As much over the name as under it: it stands in the middle, where it stood alone.
  assert.equal(who.paddingTop, line.height);
  assert.equal(-who.marginVertical, createS(palettes[0]).modalHeader.padding);
  // With one line of a name (at the most 1.3 of 16) it is no taller than the buttons beside it, 40.
  assert.ok(who.paddingTop + title.fontSize * 1.3 + line.height + 2 * who.marginVertical <= 40);
  // The room of the word holds it at the largest it grows.
  assert.ok(line.height >= line.lineHeight * w.line().props.maxFontSizeMultiplier);
});

test('the booking\'s chat: a line right over the box, on the reading side, twelve points of its own', (ctx) => {
  for (const place of [0, 1]) {
    const w = on(ctx, bookingChat(place));
    w.hears();
    const all = w.rig.all();
    const at = all.indexOf(w.line());
    const line = flat(w.line().props.style);
    assert.equal(all[at - 1].type, 'View');
    // Until when a message rings is said between the two (lib/ChatNote).
    assert.equal(all[at + 1].type, 'ChatNote');
    assert.ok(all[at + 2].type === 'View' && [all[at + 2].props.children].flat().some((e) => e?.type === 'ChatField'), 'the box is next');
    const body = all.find((e) => e.type === 'View' && [e.props.children].flat().some((x) => x?.type === 'ScrollView'));
    const messages = all.find((e) => e.type === 'ScrollView').props.contentContainerStyle;
    assert.deepEqual([line.fontSize, line.fontWeight, line.textAlign, line.backgroundColor], [13, '700', 'right', body.props.style.backgroundColor]);
    assert.ok(contrast(line.color, line.backgroundColor) >= 4.5);
    // It covers no message: only the empty end that stands under the last one.
    assert.ok(-line.marginTop <= messages.padding);
    assert.ok(line.height >= line.lineHeight * w.line().props.maxFontSizeMultiplier);
    assert.equal(line.height + line.marginTop, 12);
    // The clock of a recording comes between the two, and is not covered.
    w.set({ recording: true });
    const now = w.rig.all();
    assert.ok(now.indexOf(w.line()) < now.findIndex((e) => e.type === 'T' && wordsOf(e).startsWith(he.recordingAudio)));
    w.rig.leave();
    ctx.mock.timers.reset();
  }
});
