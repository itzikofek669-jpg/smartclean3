// "מקליד…" in the two chat windows of the profile (Ofek, 30.12.2026: "ראה שזה בכל
// הצאטים"): the chat inside the window that approves a booking, and the chat with a
// client. Their own lines are cut out of app/profile.tsx and drawn together, as they
// stand on the screen, over lib/useTyping itself on a database of the test's own.
// The logic and the hook alone: test/typing.test.mjs. In the messages screen: test/chats.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as typing from '../.tsbuild/typing.mjs';
import { TEXT } from '../.tsbuild/textColors.mjs';
import { chatLine } from '../.tsbuild/chatAria.mjs';
import { firstNameOf } from '../.tsbuild/firstName.mjs';
import translations from '../.tsbuild/translations.mjs';
import { contrast } from './contrast.mjs';
import { cut } from './miniReact.mjs';
import { elements, loadLib, mount, screenPart, windowParts, wordsOf } from './drawn.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const profile = read('app/profile.tsx');
const he = translations.he;
const trNow = (k) => he[k] ?? k;
const NOW = Date.parse('2026-12-30T12:00:00Z');
const palette = (name) => {
  const src = cut(read('lib/LanguageContext.tsx'), `const ${name}: AppColors = {`, '\n};', name);
  return { ...Object.fromEntries([...src.matchAll(/(\w+):\s+'(#\w+)',/g)].map(([, k, v]) => [k, v])), ...Object.fromEntries([...src.matchAll(/(\w+):\s+TEXT\.(\w+),/g)].map(([, k, v]) => [k, TEXT[v]])) };
};
const [NORMAL, HIGH] = ['NORMAL_COLORS', 'HC_COLORS'].map(palette);
const stylesOf = (c) => screenPart(cut(profile, 'function createS(c: AppColors) {', '\n}\n', 'the styles'), 'createS', { StyleSheet: { create: (x) => x }, CHAT_BTN: {}, CHAT_FIELD_RADIUS: 1, BTN: {}, BTN_SM: {}, BTN_TEXT: {}, BTN_SM_TEXT: {}, TEXT })(c);
const styles = stylesOf(NORMAL);

const SCREEN = `function Screen({ blocked }: any) {
  const [pendingConfirmBooking, setPendingConfirmBooking] = useState<any>(null);
  ${cut(profile, 'const [keyboardOpen, setKeyboardOpen]', '\n  }, []);\n', 'the keyboard')}
  ${cut(profile, 'const pendingChatScrollRef ', '\n  };\n\n  // Edit profile modal', 'the chat of the approval window')}
  ${cut(profile, 'const [chatClientUid, setChatClientUid]', '\n  }, [chatShown]);\n', 'the chat with a client')}
  ${cut(profile, 'const chatPress = ', "` : '');\n", 'what the two of them do')}
  // What the button of a card did until it went to the messages screen (31.12.2026): this
  // window has no opener of its own now, and is tried as it stands.
  const openWindow = (b: any) => { if (approvingRef.current) return; setChatClientUid(b.clientUid); setChatClientName(b.clientName); setChatOpen(true); };
  screen.does = { setPendingConfirmBooking, openCleanerChat, openWindow };
  const closeApproval = () => setPendingConfirmBooking(null);
  return <>
    ${cut(profile, '<AppWindow\n        kind="fullScreen"\n        visible={!!pendingConfirmBooking}', '</AppWindow>', 'the approval window')}
    ${cut(profile, '<AppWindow kind="fullScreen" visible={chatOpen}', '</AppWindow>', 'the chat window')}
  </>;
}`;
/** The other side's account, as lib/useChatMessages gives it. */
const CLIENT = { role: 'client' };
const NAMES = ['T', 'View', 'SafeAreaView', 'StatusBar', 'KeyboardAvoidingView', 'ScrollView', 'FlatList', 'TouchableOpacity', 'ActivityIndicator', 'Image', 'ChatField', 'ChatIcon', 'ChatPlayIcon', 'ChatWaiting', 'ChatTime', 'ChatText', 'IncomingText', 'ChatGone', 'ChatMore', 'ChatBlockedLine', 'ChatNote', 'ChatPhotoViewer', 'PhotoNote', 'BitCard', 'BlockedStrip', 'BookingPhotos', 'ListNotLoaded', 'NoteToast', 'HeaderButton', 'SeriesApproveBox', 'OneOffMove'];

const m = (id, fromUid, more) => ({ id, fromUid, text: `הודעה ${id}`, createdAt: '2026-12-30T11:00:00Z', ...more });
const THREADS = { me_x: [m('1', 'x'), m('2', 'me')], me_y: [m('1', 'y')] };
const booking = (clientUid = 'x', clientName = 'דנה') => ({ id: `b-${clientUid}`, clientUid, clientName, status: 'pending', bookingDate: '2027-01-04', startTime: '10:00', hours: 3, total: 180, payment: 'bit' });

/**
 * The profile with its two chat windows, signed in as `me`. `threads`: the messages of
 * each chat; `gone`: the client's account was deleted; `block`: with this client.
 */
function screen(ctx, { threads = THREADS, blocked = false, block = {}, gone = false, load = 'ready' } = {}) {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW });
  const s = { went: [], listeners: [], stamps: [], sent: [], said: [], keyboard: {}, threads, load, front: true, most: 0 };
  const firestore = {
    __esModule: true, collection: (_db, ...p) => p.join('/'), doc: (_db, ...p) => p.join('/'), serverTimestamp: () => 'the server\'s time', arrayUnion: (x) => [x],
    sendChatText: async (chatId, data) => { if (s.lost) throw new Error('offline'); s.sent.push([`chats/${chatId}/messages`, data.text]); }, useUnsentText() {},
    setDoc: async (ref, data) => { if (ref.includes('/typing/')) s.stamps.push([ref, data]); },
    onSnapshot: (ref, _options, next) => {
      const l = { ref, live: true, hears: (at) => next({ metadata: { fromCache: false, hasPendingWrites: false }, data: () => (at === null ? undefined : { at: { toMillis: () => at } }) }) };
      s.listeners.push(l);
      s.most = Math.max(s.most, s.on().length);
      return () => { l.live = false; };
    },
  };
  s.on = () => s.listeners.filter((l) => l.live);
  const me = { auth: { currentUser: { uid: 'me' } }, db: {} };
  s.rig = mount((hooks) => {
    const { useTyping } = loadLib('lib/useTyping.ts', {
      react: { __esModule: true, ...hooks }, 'react-native': { AppState: { addEventListener: () => ({ remove() {} }) } }, 'firebase/firestore': firestore, './firebase': me, './typing': typing,
    });
    return screenPart(SCREEN, 'Screen', {
      ...windowParts, ...hooks, ...firestore, ...me, ...Object.fromEntries(NAMES.map((k) => [k, k])), screen: s, useTyping, typingWord: typing.typingWord,
      uid: 'me', userName: 'רותי כהן', t: he, lang: 'he', C: NORMAL, TEXT, s: styles, insets: { top: 47, bottom: 34 }, BTN: {}, Platform: { OS: 'ios' }, NO_MESSAGES: [], TRANSLATE_LAST: 5, CHAT_TIME_ON_COLOR: {},
      Keyboard: { addListener: (e, fn) => { s.keyboard[e] = fn; return { remove() {} }; } }, Alert: { alert: (...a) => s.said.push(a) }, router: { push: (x) => s.went.push(x) },
      // The last chat stays in a window that slides away, as lib/useChatMessages keeps it.
      useChatMessages: (id) => { const last = hooks.useRef(''); if (id) last.current = id; const shownId = id || last.current; return { shownId, messages: s.threads[shownId] ?? [], load: s.load, gone, side: gone ? null : CLIENT, again() {} }; },
      useBitCards: (rows) => ({ rows, jobOf() {} }), useStickToEnd: () => ({}), useVoicePlayer: () => ({ playingId: null, play() {} }), useHoldToRecord: () => ({ recording: false }),
      useChatBlock: (who) => block[who] ?? 'none', useIsFocused: () => s.front, setActiveChat() {}, getActiveChat: () => null, onCloseChats: () => () => {}, toEnd() {},
      firstNameOf, chatLine, trNow, trLang: () => 'he', isRtlNow: () => true, notify: async () => {}, threadNames: () => ({}), logError() {}, notSavedText: () => '',
      incomingBks: [], urgentTakenByOther: false, seriesBusy: [], availability: {}, availabilitySet: false, note: '', setNote() {}, approvingId: '', handleConfirmBooking() {},
      workingHoursVerdict: () => ({ verdict: 'ok' }), formatJobDate: (x) => x, settleWords: () => ({ hours: String }), roomsTagOf: () => '', notTakenYet: () => false, requestsItDeclines: () => [], isRecurring: () => false, addressText: String, cityOf: () => '',
    });
  }, { blocked });
  /** One of the two as it stands now. */
  s.window = (n) => {
    const top = s.rig.all().filter((e) => e.type === 'AppWindow')[n];
    const all = () => [...elements(s.rig.all().filter((e) => e.type === 'AppWindow')[n].props.children)];
    const style = n === 0 ? styles.pendingTyping : styles.chatTyping;
    return {
      open: top.props.visible, all, line: () => all().find((e) => e.props.style === style),
      field: () => all().find((e) => e.type === 'ChatField')?.props,
      async type(text) { this.field().onChangeText(text); await s.rig.answered(); },
      async send() { all().find((e) => e.props.accessibilityLabel === he.sendBtn).props.onPress(); await s.rig.answered(); },
    };
  };
  s.approve = (b) => { s.does.setPendingConfirmBooking(b); s.rig.draw(); return s.window(0); };
  s.chat = (b) => { s.does.openWindow(b); s.rig.draw(); return s.window(1); };
  s.hears = (at) => { s.on()[0].hears(at); s.rig.draw(); };
  s.wait = (ms) => { ctx.mock.timers.tick(ms); s.rig.draw(); };
  return s;
}
/** Each of the two windows, opened on Dana's chat, on a screen of its own. */
const WINDOWS = [
  ['the approval window', (s) => s.approve(booking()), (s) => s.does.setPendingConfirmBooking(null)],
  ['the chat with a client', (s) => s.chat(booking()), (s) => s.window(1).all().find((e) => e.type === 'HeaderButton').props.onPress()],
];
/** `run` in each of them. */
const both = (name, run) => { for (const [what, open, close] of WINDOWS) test(`${what}: ${name}`, (ctx) => run({ ctx, open, close, approval: what === WINDOWS[0][0] })); };

both('the word comes, stands ten seconds and goes, and their message takes it away at once', ({ ctx, open }) => {
  const s = screen(ctx);
  const w = open(s);
  const says = () => wordsOf(w.line());
  assert.deepEqual([w.open, s.on().map((l) => l.ref), says()], [true, ['chats/me_x/typing/x'], '']);
  s.hears(null); s.hears(NOW);
  assert.equal(says(), 'מקליד…');
  s.wait(typing.TYPING_SHOWN_MS - 1);
  assert.equal(says(), 'מקליד…');
  s.wait(1);
  assert.equal(says(), '');
  s.hears(NOW + 12_000);
  assert.equal(says(), 'מקליד…');
  s.threads = { ...THREADS, me_x: [...THREADS.me_x, m('3', 'me')] }; s.rig.draw();
  assert.equal(says(), 'מקליד…', 'her own message says nothing of him');
  s.threads = { ...THREADS, me_x: [...THREADS.me_x, m('4', 'x')] }; s.rig.draw();
  assert.equal(says(), '');
});

both('opened from the push of a message, its last stamp is not somebody typing', ({ ctx, open }) => {
  for (const [ago, says] of [[2000, ''], [60_000, 'מקליד…']]) {
    const s = screen(ctx);
    s.threads = { ...THREADS, me_x: [{ ...m('1', 'x'), createdAt: new Date(NOW - ago).toISOString() }] };
    const w = open(s);
    s.hears(NOW - 4000);
    assert.equal(wordsOf(w.line()), says);
    ctx.mock.timers.reset();
  }
});

both('nothing moves with the word: its line is there without it, and nothing else in the window is any different', ({ ctx, open, approval }) => {
  const s = screen(ctx);
  const w = open(s);
  const drawn = () => {
    const all = w.all();
    const at = all.indexOf(w.line());
    assert.ok(at > 0, 'the line');
    const look = (e) => JSON.stringify([e.type, e.props.style, e.type === 'T' ? wordsOf(e) : '', e.props.value]);
    // Its own words are the words of what holds it as well.
    return { line: all[at], before: all[at - 1], after: all[at + 1], next: all[at + 2], rest: all.toSpliced(at, 1).map(look) };
  };
  s.hears(null);
  const off = drawn();
  s.hears(NOW);
  const on = drawn();
  assert.deepEqual(on.rest, off.rest);
  assert.deepEqual([off, on].map((x) => [x.line.props.accessibilityLiveRegion, x.line.props.accessibilityElementsHidden, x.line.props.numberOfLines]), [['polite', true, 1], ['polite', false, 1]], 'read aloud when it comes, and not there for a screen reader while it is empty');
  assert.equal(on.line.props.style, off.line.props.style);
  // The size of the word in the messages screen, and a height of its own that holds the line at the most it grows.
  const { height, lineHeight, fontSize, fontWeight, color } = on.line.props.style;
  assert.deepEqual([fontSize, fontWeight], [13, '700']);
  assert.ok(height >= lineHeight * on.line.props.maxFontSizeMultiplier, `${height} for a line of ${lineHeight}`);
  if (approval) {
    // Until when a message rings is said between the two (lib/ChatNote).
    assert.equal(off.after.type, 'ChatNote');
    assert.deepEqual([off.after.props.mine, off.after.props.side, off.after.props.otherUid, off.after.props.covered, off.after.props.shrinks], ['cleaner', CLIENT, 'x', false, false]);
    assert.equal(off.next.props.style.borderTopWidth, 1, 'right above the writing line');
    assert.equal([...elements(off.next)].some((e) => e.type === 'ChatField'), true);
    for (const c of [NORMAL, HIGH]) {
      const line = stylesOf(c).pendingTyping;
      assert.ok(contrast(line.color, line.backgroundColor) >= 4.5);
      assert.equal(line.backgroundColor, c.bg, 'the ground of the window: it stands partly on the empty end of the messages');
    }
    assert.equal(color, NORMAL.textSub);
    assert.equal(on.line.props.style.textAlign, undefined, 'T puts it on the reading side');
  } else {
    assert.deepEqual([wordsOf(off.before), off.before.props.numberOfLines], ['דנה', undefined], 'under the name, which is whole however long it is');
    assert.equal(color, [off.before.props.style].flat()[0].color, 'in its colour');
  }
});

test('the header of the chat with a client is laid out as the one of the messages screen', () => {
  const cs = screenPart(cut(read('app/messages.tsx'), 'function createCS(c: AppColors) {', '\n}\n', 'the styles'), 'createCS', { StyleSheet: { create: (x) => x }, TEXT, BTN: {}, BTN_SM: {}, CHAT_BTN: {}, CHAT_FIELD_RADIUS: 1, HEADER_BTN: {} })(NORMAL);
  assert.deepEqual([styles.chatHeaderWho, styles.chatTyping, styles.header.padding], [cs.headerWho, cs.typing, cs.header.padding]);
});

test('the approval window: the name with the word only while the keyboard hides the booking\'s card, which has it', (ctx) => {
  const s = screen(ctx);
  const w = s.approve(booking('x', 'Anna'));
  const names = () => w.all().filter((e) => e.type === 'T' && wordsOf(e).includes('Anna')).map((e) => wordsOf(e));
  s.hears(null); s.hears(NOW);
  assert.deepEqual([names(), wordsOf(w.line())], [['Anna'], 'מקליד…']);
  s.keyboard.keyboardDidShow(); s.rig.draw();
  // Isolated: a name in other letters does not turn the line around.
  assert.deepEqual([names(), wordsOf(w.line())], [['\u2068Anna\u2069 · מקליד…'], '\u2068Anna\u2069 · מקליד…']);
  s.wait(typing.TYPING_SHOWN_MS);
  assert.equal(wordsOf(w.line()), '');
});

both('written by a person\'s keys alone: not for opening it, for a message that left or for a text that came back', async ({ ctx, open }) => {
  const s = screen(ctx);
  const w = open(s);
  await w.type('ש');
  assert.deepEqual(s.stamps, [], 'the server has not answered yet');
  s.hears(null);
  await s.rig.answered();
  assert.deepEqual([w.field().value, s.stamps], ['ש', []]);
  await w.type('של'); await w.type('שלו');
  assert.deepEqual(s.stamps, [['chats/me_x/typing/me', { at: 'the server\'s time' }]], 'one stamp, with nothing of the text');
  await w.send();
  assert.deepEqual([w.field().value, s.sent, s.stamps.length], ['', [['chats/me_x/messages', 'שלו']], 1]);
  s.wait(2500); await w.type('ע');
  assert.equal(s.stamps.length, 2, 'the next message starts anew');
  s.lost = true;
  await w.send();
  s.wait(60_000); await s.rig.answered();
  assert.deepEqual([w.field().value, s.said.length, s.stamps.length], ['ע', 1, 2], 'it did not leave, and stands in the line again');
  await w.type('');
  assert.equal(s.stamps.length, 2, 'a cleared line');
});

both('nothing is written or heard with a block, a deleted account or a blocked one', ({ ctx, open }) => {
  for (const [why, o] of [['she blocked him', { block: { x: 'mine' } }], ['he blocked her', { block: { x: 'other' } }], ['his account is gone', { gone: true }], ['the management blocked her', { blocked: true }]]) {
    ctx.mock.timers.reset();
    const s = screen(ctx, o);
    const w = open(s);
    assert.deepEqual([w.open, s.listeners.length, w.field()], [true, 0, undefined], why);
    s.rig.leave();
  }
});

both('with no message in the chat, or one that has not left, nothing is written; and it starts with the first', async ({ ctx, open }) => {
  const s = screen(ctx, { threads: { me_x: [] } });
  const w = open(s);
  s.hears(null);
  await w.type('ש');
  s.threads = { me_x: [m('1', 'me', { pending: true })] }; s.rig.draw();
  await w.type('של');
  assert.deepEqual(s.stamps, []);
  s.threads = { me_x: [m('1', 'me')] }; s.rig.draw();
  await w.type('שלו');
  assert.equal(s.stamps.length, 1);
});

both('messages that come after it opened, but were there before, do not take the word away', ({ ctx, open }) => {
  const s = screen(ctx, { threads: {}, load: 'wait' });
  const w = open(s);
  s.hears(NOW - 2000);
  assert.equal(wordsOf(w.line()), '', 'it may be the stamp of a message that is not here yet');
  s.threads = THREADS; s.load = 'ready'; s.rig.draw();
  assert.equal(wordsOf(w.line()), 'מקליד…');
});

both('one listener, closed with the window, and none while another screen is in front', ({ ctx, open, close }) => {
  const s = screen(ctx);
  assert.equal(s.listeners.length, 0);
  const w = open(s);
  s.hears(null); s.hears(NOW);
  s.front = false; s.rig.draw();
  assert.deepEqual([s.on().length, wordsOf(w.line())], [0, '']);
  s.front = true; s.rig.draw();
  assert.equal(s.on().length, 1);
  close(s); s.rig.draw();
  assert.deepEqual([s.on().length, s.most], [0, 1]);
  open(s);
  assert.equal(s.on().length, 1);
  s.rig.leave();
  assert.equal(s.on().length, 0);
});

test('a booking to approve over an open chat, of the same client or another: one listener at every moment, and one stamp', async (ctx) => {
  const s = screen(ctx);
  s.chat(booking());
  s.hears(null); s.hears(NOW);
  assert.equal(wordsOf(s.window(1).line()), 'מקליד…');
  const w = s.approve(booking());
  assert.deepEqual([w.open, s.window(1).open, s.on().map((l) => l.ref), s.most], [true, false, ['chats/me_x/typing/x'], 1]);
  s.hears(NOW);
  assert.deepEqual([wordsOf(w.line()), wordsOf(s.window(1).line())], ['מקליד…', '']);
  await w.type('שלום');
  assert.equal(s.stamps.length, 1);
  // The chat asked for from a sheet that had to close first comes up under the window: the window is the one on screen.
  s.chat(booking('y', 'אבי'));
  assert.deepEqual([s.on().map((l) => l.ref), s.most], [['chats/me_x/typing/x'], 1]);
  s.approve(booking('y', 'אבי'));
  assert.deepEqual([s.on().map((l) => l.ref), wordsOf(w.line()), w.field().value, s.most], [['chats/me_y/typing/y'], '', '', 1], 'the next client\'s starts without it');
  s.hears(null);
  await w.type('שלום');
  assert.deepEqual(s.stamps.map(([ref]) => ref), ['chats/me_x/typing/me', 'chats/me_y/typing/me']);
  s.approve(null);
  assert.equal(s.on().length, 0);
});

test('the chat of a booking card is the conversation on the messages screen, as the client\'s and the website\'s: there she can delete her own messages', (ctx) => {
  const s = screen(ctx);
  s.does.openCleanerChat({ ...booking('x'), clientName: 'דנה כהן' }); s.rig.draw();
  assert.deepEqual(s.went, [{ pathname: '/messages', params: { openChatId: 'me_x', openOtherUid: 'x', openOtherName: 'דנה' } }]);
  s.does.openCleanerChat({ ...booking('x'), clientName: 'דנה כהן' });
  assert.equal(s.went.length, 1, 'pressed twice in a hurry: one screen (31.12.2026)');
  assert.equal(s.window(1).open, false, 'no window of its own');
  // What that screen reads, and what it lets her do with a message of hers.
  const messages = read('app/messages.tsx');
  for (const name of ['openChatId', 'openOtherUid', 'openOtherName']) assert.ok(messages.includes(`params.${name}`), name);
  assert.match(messages, /onLongPress=/);
});

test('a request that is up stays in front: a chat that was on its way (400 ms after the payment window) does not open', (ctx) => {
  const s = screen(ctx);
  assert.equal(s.approve(booking('x')).open, true);
  s.does.openCleanerChat(booking('y', 'נועה')); s.rig.draw();
  assert.deepEqual([s.went, s.window(0).open], [[], true], 'the screen did not change under her answer');
  s.does.setPendingConfirmBooking(null); s.rig.draw();
  s.does.openCleanerChat(booking('y', 'נועה'));
  assert.deepEqual(s.went.map((x) => x.params.openOtherUid), ['y'], 'once the request has gone it opens as ever');
});
