// The chats of the app (24.12.2026): the messages screen, the chat window of the
// home screen, the booking's own chat on the waiting screen, and the two on the
// profile. What they share is run as it is on stand-in hooks (test/drawn.mjs), and
// the screens' own lines are cut out and drawn: which chat a push opens, what is
// read and when, a recording and a photo, the time under a message, a chat that
// did not load, and whose name stands over it. And, as in the website's file of the
// same name: the other lists that said "nothing here" when nothing had loaded (the
// job board, the diary, the bookings), and a save with no connection.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEXT } from '../.tsbuild/textColors.mjs';
import * as listLoad from '../.tsbuild/listLoad.mjs';
import { bubbleTime } from '../.tsbuild/bubbleTime.mjs';
import * as chatName from '../.tsbuild/chatName.mjs';
import * as chatPhoto from '../.tsbuild/chatPhoto.mjs';
import { chatParts } from '../.tsbuild/chatLinks.mjs';
import { resolveRole } from '../.tsbuild/resolveRole.mjs';
import { isAdminEmail } from '../.tsbuild/authRoute.mjs';
import { chatLine, chatNews } from '../.tsbuild/chatAria.mjs';
import { shapeChat } from '../.tsbuild/docShape.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as voiceFile from '../.tsbuild/voiceFile.mjs';
import * as workDiary from '../.tsbuild/workDiary.mjs';
import * as retention from '../.tsbuild/retention.mjs';
import * as freeSlots from '../.tsbuild/freeSlots.mjs';
import * as cleanerTraits from '../.tsbuild/cleanerTraits.mjs';
import * as urgentRequest from '../.tsbuild/urgentRequest.mjs';
import * as docShape from '../.tsbuild/docShape.mjs';
import * as rooms from '../.tsbuild/rooms.mjs';
import * as settleWords from '../.tsbuild/settleWords.mjs';
import * as slowAnswer from '../.tsbuild/slowAnswer.mjs';
import * as within from '../.tsbuild/within.mjs';
import { SAVE_WAIT_MS } from '../.tsbuild/statusChange.mjs';
import translations from '../.tsbuild/translations.mjs';
import { typingWord } from '../.tsbuild/typing.mjs';
import { cut } from './miniReact.mjs';
import { elements, h, loadLib, mount, parts, screenPart, windowParts, wordsOf } from './drawn.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCREENS = ['app/messages.tsx', 'app/home.tsx', 'app/profile.tsx'];
const he = translations.he;
const trNow = (k) => he[k] ?? k;
const colors = new Proxy({}, { get: (_o, k) => String(k) });
const styles = () => new Proxy({}, { get: (_o, k) => ({ is: String(k) }) });
const react = (hooks) => ({ __esModule: true, default: {}, ...hooks });
const { LIST_WAIT_MS } = listLoad;
const { chatNameOf } = chatName;

/** A Firestore of the test's own: who listens to what, what was written, and what the profiles hold. */
function database(users = {}) {
  const d = { listeners: [], writes: [], reads: [], users };
  d.firestore = {
    __esModule: true,
    collection: (_db, ...p) => p.join('/'), doc: (_db, ...p) => p.join('/'), query: (q) => q, where: () => '', orderBy: () => '',
    arrayRemove: (x) => ({ minus: x }), arrayUnion: (x) => ({ plus: x }),
    updateDoc: async (ref, data) => { d.writes.push([ref, data]); },
    getDoc: async (ref) => {
      d.reads.push(ref);
      if (d.offline) throw new Error('offline');
      const data = d.users[ref.split('/')[1]];
      return { exists: () => !!data, data: () => data };
    },
    getDocFromServer: (ref) => d.firestore.getDoc(ref),
    onSnapshot: (path, options, next, error) => {
      // One document, not a list.
      if (path.split('/').length % 2 === 0) return () => {};
      assert.equal(options?.includeMetadataChanges, true, 'an empty answer of the server comes only so');
      const l = { path, next, error, live: true };
      d.listeners.push(l);
      return () => { l.live = false; };
    },
  };
  d.on = () => d.listeners.filter((l) => l.live);
  return d;
}
/** An answer of a live list: `news` is what came since the last one. */
const answer = (rows, { cache = false, news = rows } = {}) => ({
  size: rows.length, empty: rows.length === 0, metadata: { fromCache: cache },
  docs: rows.map((r) => ({ id: r.id, data: () => r, metadata: { hasPendingWrites: !!r.waits } })),
  docChanges: () => news.map((r) => ({ type: 'added', doc: { data: () => r } })),
});
const phone = () => {
  const p = { state: 'active', hear: new Set() };
  p.AppState = { get currentState() { return p.state; }, addEventListener: (_e, fn) => { p.hear.add(fn); return { remove: () => p.hear.delete(fn) }; } };
  p.aloud = [];
  p.AccessibilityInfo = { announceForAccessibility: (w) => p.aloud.push(w) };
  p.to = (s) => { p.state = s; p.hear.forEach((fn) => fn(s)); };
  return p;
};
const signedIn = { auth: { currentUser: { uid: 'me' } }, db: {} };
/** lib/chatNames over `d`. */
const chatNamesOn = (d) => loadLib('lib/chatNames.ts', { 'firebase/firestore': d.firestore, './firebase': signedIn, './chatName': chatName, './logError': { logError() {} } });
const { hasNewFromThem } = loadLib('lib/ChatWaiting.tsx', {
  react: react({}), 'react-native': parts(), './LanguageContext': { T: 'T' }, './chatPending': {}, './trNow': { trNow },
});

/** lib/useChatMessages on screen: `chat.now` is what it gives. */
function chat(d, p, chatId = 'me_x', onMore, who = 'דנה') {
  const box = {};
  const rig = mount((hooks) => {
    const { useChatMessages } = loadLib('lib/useChatMessages.ts', {
      react: react(hooks), 'react-native': p, 'firebase/firestore': d.firestore, './firebase': signedIn,
      './ChatWaiting': { hasNewFromThem }, './chatAria': { chatNews }, './chatNames': chatNamesOn(d), './listLoad': listLoad, './logError': { logError() {} }, './chatPhoto': chatPhoto, './trNow': { trNow },
    });
    return (props) => { box.now = useChatMessages(props.chatId, props.who, props.onMore); return null; };
  }, { chatId, onMore, who });
  return Object.defineProperty(rig, 'now', { get: () => box.now });
}

// ── Another chat, from a push ───────────────────────────────────────────────

test('a push of another chat: in place on the messages screen, after the open window on any other, and nothing for the chat on screen', (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const { howToOpen, openChatFor, onCloseChats } = loadLib('lib/openChat.ts', { './useGone': { MODAL_GONE_MS: 400 } });
  assert.equal(howToOpen('messages', 'a', 'a'), 'same');
  assert.equal(howToOpen('messages', 'a', 'b'), 'params');
  assert.equal(howToOpen('/messages', null, 'b'), 'params');
  assert.equal(howToOpen('home', 'a', 'b'), 'push');
  const log = [];
  const router = { push: (to) => log.push(['push', to]), setParams: (x) => log.push(['params', x]) };
  openChatFor(router, { path: 'home', onScreen: 'me_x' }, 'me_x', 'x');
  assert.deepEqual(log, [], 'it is the chat on screen');
  // Twice the same chat: the second time the params change all the same.
  openChatFor(router, { path: 'messages', onScreen: 'me_x' }, 'me_y', 'y');
  ctx.mock.timers.tick(5);
  openChatFor(router, { path: 'messages', onScreen: 'me_x' }, 'me_y', 'y');
  assert.deepEqual(log.map(([how, x]) => [how, x.openChatId, x.openOtherUid, x.openOtherName]), [['params', 'me_y', 'y', ''], ['params', 'me_y', 'y', '']]);
  assert.notEqual(log[0][1].openAt, log[1][1].openAt);
  log.length = 0;
  // Nothing open: at once. A chat window open: it closes, and the screen comes once it has gone.
  openChatFor(router, { path: 'home', onScreen: null }, 'me_y', 'y');
  assert.deepEqual(log, [['push', { pathname: '/messages', params: { openChatId: 'me_y', openOtherUid: 'y' } }]]);
  log.length = 0;
  let open = true;
  const stop = onCloseChats(() => { const was = open; open = false; return was; });
  openChatFor(router, { path: 'home', onScreen: 'me_x' }, 'me_y', 'y');
  assert.deepEqual([open, log.length], [false, 0], 'an iPhone shows no screen above a window');
  ctx.mock.timers.tick(399);
  assert.equal(log.length, 0);
  ctx.mock.timers.tick(1);
  assert.equal(log.length, 1);
  stop();
});

test('both ways in go through it, and every window with a chat closes for it', () => {
  const layout = read('app/_layout.tsx');
  assert.match(layout, /if \(cid && other\) \{[\s\S]{0,300}openChat\(cid, other\);/, 'a tap on the push');
  assert.match(layout, /text: trNow\('openChatBtn'\), onPress: \(\) => \{\s*if \(!readyRef\.current\) return;\s*openChat\(c\.id, otherUid\);/, 'the alert');
  assert.doesNotMatch(layout, /openOtherName|pathname: '\/messages'/, 'and no name from the thread');
  assert.equal(read('app/home.tsx').split('onCloseChats(() =>').length - 1, 2, 'the chat window, and the waiting and confirmed screens');
  assert.match(read('app/profile.tsx'), /onCloseChats\(\(\) => \{ setPendingConfirmBooking\(null\); setChatOpen\(false\); return true; \}\)/);
});

// ── What is read ────────────────────────────────────────────────────────────

test('read: on opening, a message of theirs with the app in front — the first of an empty chat too — and on coming back to it', () => {
  const d = database();
  const p = phone();
  const rig = chat(d, p);
  const marks = () => d.writes.length;
  assert.deepEqual(d.writes, [['chats/me_x', { unreadBy: { minus: 'me' } }]], 'on opening');
  d.on()[0].next(answer([]));
  assert.equal(marks(), 1);
  const theirs = { id: '1', fromUid: 'x', text: 'שלום' };
  d.on()[0].next(answer([theirs]));
  assert.equal(marks(), 2, 'the first message of an empty chat stayed unread');
  const mine = { id: '2', fromUid: 'me', text: 'היי' };
  d.on()[0].next(answer([theirs, mine], { news: [mine] }));
  d.on()[0].next(answer([theirs, mine], { news: [] }));
  assert.equal(marks(), 2, 'nothing new of theirs');
  p.to('background');
  d.on()[0].next(answer([theirs, mine, { id: '3', fromUid: 'x' }], { news: [{ id: '3', fromUid: 'x' }] }));
  assert.equal(marks(), 2, 'nobody is looking');
  p.to('active');
  assert.equal(marks(), 3, 'now it is read');
  rig.leave();
  assert.deepEqual([d.on().length, p.hear.size], [0, 0]);
});

test('a message that comes while the chat is open is said aloud, by the name on screen: not the thread as it stood, nor with nobody looking', () => {
  const d = database();
  const p = phone();
  const rig = chat(d, p);
  const say = (rows, o) => { d.on().at(-1).next(answer(rows, o)); return p.aloud.splice(0); };
  const m = (id, text, fromUid = 'x', o = {}) => ({ id, text, fromUid, ...o });
  // With no reception the first answer is the phone's own empty copy: the thread that follows is no news.
  assert.deepEqual(say([], { cache: true }), []);
  const thread = [m('1', 'שלום'), m('2', 'היי', 'me')];
  assert.deepEqual(say(thread), []);
  assert.deepEqual(say([...thread, m('3', 'אני בדרך')]), ['דנה: אני בדרך']);
  assert.deepEqual(say([...thread, m('3', 'אני בדרך')]), [], 'once');
  assert.deepEqual(say([...thread, m('3', 'אני בדרך'), m('4', 'תודה', 'me')]), [], "one's own");
  // Her name was read meanwhile; and a Bit line is drawn only when its booking says so (lib/bitLine).
  rig.set({ who: 'דנה לוי' });
  thread.push(m('3', 'אני בדרך'), m('4', 'תודה', 'me'), m('5', '', 'x', { type: 'image' }));
  assert.equal(say(thread)[0].startsWith('דנה לוי: '), true);
  assert.deepEqual(say([...thread, m('6', '', 'x', { type: 'bit_payment' })]), []);
  p.to('background');
  assert.deepEqual(say([...thread, m('7', 'הגעתי')]), [], 'nobody is looking');
  // Another chat in the same window starts anew.
  p.to('active');
  rig.set({ chatId: 'me_y', who: 'אבי' });
  assert.deepEqual(say([m('1', 'ערב טוב', 'y')]), []);
  assert.deepEqual(say([m('1', 'ערב טוב', 'y'), m('2', 'מתי?', 'y')]), ['אבי: מתי?']);
  // Every chat gives the name it shows.
  for (const f of SCREENS) for (const [, args] of read(f).matchAll(/ = useChatMessages\(((?:.|\n)*?)\(\) =>/g)) assert.match(args, /, (who|[\w?.]+ \|\| (t\.clientWord|trNow\('providerWord'\))),\s*$/, `${f}: ${args}`);
});

test('every chat of the app has the one listener, and there is no other', () => {
  for (const f of fs.readdirSync(new URL('../app', import.meta.url)).filter((x) => x.endsWith('.tsx')).map((x) => `app/${x}`)) {
    assert.doesNotMatch(read(f), /query\(\s*collection\(db, 'chats', [^)]*'messages'\)|query\(msgsCol/, `${f}: use lib/useChatMessages`);
  }
  assert.deepEqual(SCREENS.map((f) => read(f).split(' = useChatMessages(').length - 1), [1, 2, 2]);
  // The approved-booking screen, which nothing could open, is gone with its listener.
  assert.doesNotMatch(read('app/profile.tsx'), /confirmedBookingView/);
});

// ── Not loaded is not empty ─────────────────────────────────────────────────

test('an empty copy of the phone\'s own is no answer: loading, then "not loaded", and a later answer replaces it', (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const d = database();
  const rig = chat(d, phone());
  assert.equal(rig.now.load, 'wait');
  d.on()[0].next(answer([], { cache: true }));
  rig.draw();
  assert.equal(rig.now.load, 'wait');
  ctx.mock.timers.tick(LIST_WAIT_MS);
  rig.draw();
  assert.equal(rig.now.load, 'failed');
  d.on()[0].next(answer([]));
  rig.draw();
  assert.equal(rig.now.load, 'ready', 'empty, on the word of the server');
  // Something in the phone's copy is something to show.
  const other = chat(d, phone(), 'me_y');
  d.on()[1].next(answer([{ id: '1', fromUid: 'x' }], { cache: true }));
  other.draw();
  assert.deepEqual([other.now.load, other.now.messages.length], ['ready', 1]);
});

test('an error: "not loaded", and "try again" listens anew; what is on screen stays', () => {
  const d = database();
  const rig = chat(d, phone());
  d.on()[0].error(new Error('permission-denied'));
  rig.draw();
  assert.equal(rig.now.load, 'failed');
  rig.now.again();
  rig.draw();
  assert.deepEqual([d.listeners.length, d.on().length, rig.now.load], [2, 1, 'wait']);
  d.on()[0].next(answer([{ id: '1', fromUid: 'x' }]));
  rig.draw();
  assert.deepEqual([rig.now.load, rig.now.messages.length], ['ready', 1]);
  d.on()[0].error(new Error('gone'));
  rig.draw();
  assert.equal(rig.now.messages.length, 1);
  rig.leave();
});

test('the messages are of the chat on screen, and stay while its window slides away', () => {
  const d = database();
  let more = 0;
  const rig = chat(d, phone(), 'me_x', () => { more++; });
  d.on()[0].next(answer([{ id: '1', fromUid: 'x', waits: true }]));
  rig.draw();
  assert.deepEqual([rig.now.shownId, rig.now.messages[0].pending, more], ['me_x', true, 1]);
  d.on()[0].next(answer([{ id: '1', fromUid: 'x' }], { news: [] }));
  assert.equal(more, 1, 'it only reached the server');
  rig.set({ chatId: '' });
  assert.deepEqual([rig.now.shownId, rig.now.messages.length, d.on().length], ['me_x', 1, 0]);
  rig.set({ chatId: 'me_y' });
  assert.deepEqual([rig.now.shownId, rig.now.messages.length, rig.now.load], ['me_y', 0, 'wait']);
  rig.leave();
});

// ── A recording ─────────────────────────────────────────────────────────────

function player() {
  const p = { made: [], alerts: [], files: [] };
  let slow = null;
  p.hold = () => { let go; slow = new Promise((yes) => { go = yes; }); return () => { slow = null; go(); }; };
  const audio = {
    setAudioModeAsync: async () => { if (slow) await slow; },
    createAudioPlayer: ({ uri }) => {
      const it = { uri, isLoaded: true, on: false, gone: false, play() { it.on = true; }, remove() { it.gone = true; it.on = false; }, addListener: (_e, fn) => { it.status = fn; } };
      p.made.push(it);
      return it;
    },
  };
  const box = {};
  const { voiceNoteSource } = loadLib('lib/voiceNotes.ts', { 'expo-file-system/legacy': {}, 'expo-audio': { RecordingPresets: {} } });
  const rig = mount((hooks) => {
    const { useVoicePlayer } = loadLib('lib/useVoicePlayer.ts', {
      react: react(hooks), 'react-native': { Alert: { alert: (...a) => p.alerts.push(a) } }, 'expo-audio': audio,
      'expo-file-system/legacy': { cacheDirectory: 'cache/', writeAsStringAsync: async (path, x) => { if (p.broken) throw new Error('full'); p.files.push([path, x]); } },
      './voiceNotes': { voiceNoteSource }, './voiceFile': voiceFile, './trNow': { trNow }, './logError': { logError() {} },
    });
    return ({ chatId }) => { box.now = useVoicePlayer(chatId); return null; };
  }, { chatId: 'me_x' });
  Object.defineProperty(rig, 'now', { get: () => box.now });
  return Object.assign(rig, { p, playing: () => p.made.filter((x) => x.on).map((x) => x.uri) });
}
const NOTE = { audioBase64: 'data:audio/m4a;base64,AAAA' };

test('a recording: one at a time, a second press stops it, and it ends with its chat', async () => {
  const rig = player();
  await rig.now.play(NOTE, '1');
  rig.draw();
  assert.deepEqual([rig.now.playingId, rig.playing()], ['1', ['cache/voice_1.m4a']]);
  assert.deepEqual(rig.p.files, [['cache/voice_1.m4a', 'AAAA']]);
  await rig.now.play(NOTE, '2');
  rig.draw();
  assert.deepEqual([rig.now.playingId, rig.playing()], ['2', ['cache/voice_2.m4a']], 'the first is over');
  await rig.now.play(NOTE, '2');
  rig.draw();
  assert.deepEqual([rig.now.playingId, rig.playing()], [null, []]);
  await rig.now.play(NOTE, '3');
  rig.p.made.at(-1).status({ isLoaded: true, didJustFinish: true });
  rig.draw();
  assert.equal(rig.now.playingId, null, 'played to its end');
  for (const away of [() => rig.set({ chatId: '' }), () => rig.set({ chatId: 'me_y' }), () => rig.leave()]) {
    await rig.now.play(NOTE, '4');
    assert.equal(rig.playing().length, 1);
    away();
    assert.deepEqual(rig.playing(), [], 'it played on over the next screen');
  }
});

test('a recording still being read when the chat closed starts nothing, and one that cannot be played says so', async () => {
  const rig = player();
  const go = rig.p.hold();
  const started = rig.now.play(NOTE, '1');
  rig.set({ chatId: '' });
  go();
  await started;
  assert.deepEqual(rig.p.made, []);
  rig.set({ chatId: 'me_x' });
  rig.p.broken = true;
  await rig.now.play(NOTE, '2');
  rig.draw();
  assert.deepEqual([rig.now.playingId, rig.p.alerts], [null, [[he.error, he.audioPlayError]]]);
  // An address in place of the recording is not opened: it could point anywhere.
  rig.p.broken = false;
  await rig.now.play({ audioUrl: 'https://x.invalid/a.m4a' }, '3');
  assert.deepEqual(rig.p.made, []);
});

test('no screen has a player of its own, and each that shows a recording can play it', () => {
  for (const f of fs.readdirSync(new URL('../app', import.meta.url)).filter((x) => x.endsWith('.tsx')).map((x) => `app/${x}`)) {
    assert.doesNotMatch(read(f), /createAudioPlayer/, f);
  }
  const chats = {
    'app/messages.tsx': 1, 'app/home.tsx': 2, 'app/profile.tsx': 2,
  };
  for (const [f, n] of Object.entries(chats)) {
    const src = read(f);
    assert.equal((src.match(/(?:m|item)\.type === 'audio' \?|if \((?:m|item)\.type === 'audio'\)/g) ?? []).length, n, f);
    assert.equal((src.match(/onPress=\{\(\) => (?:play|playCleanerAudio)\((?:m, m|item, item)\.id\)\}/g) ?? []).length, n, f);
    assert.match(src, / = useVoicePlayer\(/, f);
    // The photo opens inside the chat's own window: an iPhone shows none beside it.
    assert.equal(src.split('<ChatPhotoViewer ').length - 1, n, f);
    assert.equal((src.match(/onPress=\{\(\) => (?:uri && set(?:Chat)?ViewerUri\(uri\)|\{ const u = chatImageUri\(m\); if \(u\) setViewerUri\(u\); \})\}/g) ?? []).length, n, f);
    assert.doesNotMatch(src, /<Modal visible=\{!!(?:chatV|v)iewerUri\}/, f);
    // Four kinds of bubble, each with its time.
    assert.ok(src.split('<ChatTime at=').length - 1 >= n, f);
  }
});

// ── The booking's own chat, drawn ───────────────────────────────────────────

/** "Typing…" of the chats that have a test of their own for it (test/typingHome.test.mjs). */
const QUIET = { useTyping: () => ({ shown: false, typed() {}, sent() {} }), typingWord, isDemoId: chatName.isDemoId, useUnsentText() {}, useUnsaved() {} };

function bookingChat({ block = 'none', side = null, ...props }) {
  const home = read('app/home.tsx');
  const src = cut(home, 'function InlineBookingChat({', '\n}\n', 'the chat of the booking');
  const plays = [];
  const rig = mount((hooks) => screenPart(src, 'InlineBookingChat', {
    TEXT,
    ...hooks, isAdminEmail, ...Object.fromEntries(['T', 'View', 'ScrollView', 'TouchableOpacity', 'Image', 'KeyboardAvoidingView', 'ActivityIndicator', 'ChatField', 'ChatIcon', 'ChatPlayIcon', 'ChatWaiting', 'ChatTime', 'IncomingText', 'ChatText', 'ChatGone', 'ListNotLoaded', 'ChatPhotoViewer', 'PhotoNote', 'ChatBlockedLine', 'ChatNote'].map((k) => [k, k])),
    ...QUIET, auth: signedIn.auth, useChatBlock: () => block, useLanguage: () => ({ t: he, isRTL: true }), useStickToEnd: () => ({}), useVoicePlayer: (id) => ({ playingId: plays.at(-1) ?? null, play: (m, k) => plays.push(k), id }),
    trNow, trLang: () => 'he', isRtlNow: () => true, chatLine, chatImageUri: (m) => m.imageBase64, CHAT_BTN: {}, CHAT_FIELD_RADIUS: 1, CHAT_TIME_ON_COLOR: {}, TRANSLATE_LAST: 5,
  }), { open: true, chatId: 'me_x', messages: [], text: '', clientUid: 'me', who: 'דנה', accentColor: 'a', bgColor: 'b', borderColor: 'c', load: 'ready', onAgain() {}, side, ...props });
  const all = (type) => rig.all().filter((e) => e.type === type);
  return Object.assign(rig, { plays, all_: all });
}

test('the waiting screen: a recording is played, a photo opened, and each message has its time', () => {
  const rows = [
    { id: '1', fromUid: 'x', type: 'audio', createdAt: 'a', ...NOTE },
    { id: '2', fromUid: 'x', type: 'image', createdAt: 'b', imageBase64: 'data:image/png;base64,AA' },
    { id: '3', fromUid: 'me', text: 'תודה', createdAt: 'c' },
  ];
  const rig = bookingChat({ messages: rows });
  rig.press(he.voiceMessageLabel);
  assert.deepEqual(rig.plays, ['1']);
  assert.equal(rig.all_('ChatPhotoViewer')[0].props.uri, null);
  rig.press(chatLine(rows[1], false, 'דנה'));
  assert.equal(rig.all_('ChatPhotoViewer')[0].props.uri, rows[1].imageBase64);
  assert.deepEqual(rig.all_('ChatTime').map((e) => e.props.at), ['a', 'b', 'c']);
});

test('the waiting screen: "not loaded", loading and empty are three different things', () => {
  let again = 0;
  const failed = bookingChat({ load: 'failed', onAgain: () => { again++; } });
  assert.equal(failed.says(he.firstMsgPrompt), false);
  failed.all_('ListNotLoaded')[0].props.onAgain();
  assert.equal(again, 1);
  const waits = bookingChat({ load: 'wait' });
  assert.deepEqual([waits.says(he.firstMsgPrompt), waits.all_('ActivityIndicator').length, waits.all_('ListNotLoaded').length], [false, 1, 0]);
  assert.equal(bookingChat({}).says(he.firstMsgPrompt), true);
});

test('the line for a list that did not load: the words, and "try again"', () => {
  let again = 0;
  const { ListNotLoaded } = loadLib('lib/ListNotLoaded.tsx', {
    react: react({}), 'react-native': parts(), './LanguageContext': { T: 'T', useAppColors: () => colors }, './buttonStyles': { BTN_SM: {} }, './trNow': { trNow },
  });
  const rig = mount(() => ListNotLoaded, { onAgain: () => { again++; } });
  assert.deepEqual(rig.texts(), [he.listNotLoaded, he.tryAgainBtn]);
  rig.press(he.tryAgainBtn);
  assert.equal(again, 1);
  rig.set({ text: he.loadBookingsError });
  assert.ok(rig.says(he.loadBookingsError));
});

/** The chat window of the home screen, over `messages`; `rows`: what is drawn of them (lib/BitCard useBitCards). */
function chatWindow(load, messages = [], rows = messages, block = 'none', gone = false, more = {}) {
  const src = cut(read('app/home.tsx'), 'function ChatModal({', '\n}\n', 'the chat window');
  return mount((hooks) => screenPart(src, 'ChatModal', {
    ...windowParts, ...hooks, isAdminEmail, ...Object.fromEntries(['T', 'View', 'Modal', 'StatusBar', 'ScrollView', 'TouchableOpacity', 'Image', 'KeyboardAvoidingView', 'ActivityIndicator', 'ChatField', 'ChatIcon', 'ChatPlayIcon', 'ChatWaiting', 'ChatTime', 'IncomingText', 'ChatText', 'ChatGone', 'ListNotLoaded', 'ChatPhotoViewer', 'PhotoNote', 'BitCard', 'NoteToast', 'HeaderButton', 'ChatMore', 'ChatBlockedLine', 'ChatNote'].map((k) => [k, k])),
    ...QUIET, useChatBlock: () => block, useLanguage: () => ({ t: he }), useAppColors: () => colors, createS: styles, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), Keyboard: { addListener: () => ({ remove() {} }) }, Platform: { OS: 'ios' },
    auth: signedIn.auth, useStickToEnd: () => ({}), useVoicePlayer: () => ({ playingId: null, play() {} }), useHoldToRecord: () => ({ recording: more.recording === true }), useChatMessages: () => ({ messages, load, again() {}, gone, side: more.side ?? null }),
    useBitCards: () => ({ rows, jobOf() {}, sheet: null }), setActiveChat() {}, onCloseChats: () => () => {}, trNow, isRtlNow: () => true, chatLine, chatImageUri: (m) => m.imageBase64, TRANSLATE_LAST: 5, CHAT_TIME_ON_COLOR: {},
  }), { cleaner: { uid: 'x', name: 'דנה' }, visible: true, onClose() {} });
}

test('the chat window of the home screen: no greeting in the provider\'s name that she never wrote', () => {
  const empty = chatWindow('ready');
  assert.ok(empty.says(he.firstMsgPrompt));
  assert.equal(empty.all().some((e) => e.props.style?.some?.((s) => /^bubble/.test(s?.is))), false, 'no bubble');
  assert.equal(empty.texts().some((x) => x.includes(he.greetingPrefix || 'שלום')), false);
  assert.equal(chatWindow('failed').all().filter((e) => e.type === 'ListNotLoaded').length, 1);
  // A chat whose only line is a Bit one that its booking hides is as empty (lib/bitLine).
  assert.ok(chatWindow('ready', [{ id: '1', type: 'bit_payment' }], []).says(he.firstMsgPrompt));
  // One line for an empty chat wherever it is opened, as on the website: it speaks to nobody's
  // gender and promises no quick answer in the provider's name (30.12.2026).
  assert.equal(he.firstMsgPrompt, 'אפשר לשלוח את ההודעה הראשונה');
  assert.equal(he.chatEmptyHint, undefined);
  for (const f of ['app/messages.tsx', 'app/profile.tsx']) assert.doesNotMatch(read(f), /[mM]essages\.length === 0 && !!/, f);
});

test('an open photo goes with its chat, when a push of another one closes it', () => {
  const rig = chatWindow('ready', [{ id: '1', fromUid: 'x', type: 'image', imageBase64: 'data:image/png;base64,AA' }]);
  const photo = () => rig.all().find((e) => e.type === 'ChatPhotoViewer')?.props.uri;
  rig.all().find((e) => e.type === 'TouchableOpacity' && elements(e.props.children).next().value?.type === 'Image').props.onPress();
  rig.draw();
  assert.equal(photo(), 'data:image/png;base64,AA');
  rig.set({ cleaner: null, visible: false });
  rig.set({ cleaner: { uid: 'y', name: 'אבי' }, visible: true });
  assert.equal(photo(), null, 'it came up over the next chat');
});

test('a block between the two: the writing line is gone from the chat windows of the home screen, and what was written is still read', () => {
  const m = { id: '1', fromUid: 'x', text: 'שלום', createdAt: 'a' };
  for (const rig of [bookingChat({ otherUid: 'x', messages: [m] }), chatWindow('ready', [m])]) {
    assert.ok(rig.all().some((e) => e.type === 'ChatField') && !rig.all().some((e) => e.type === 'ChatBlockedLine'));
  }
  for (const [block, mine] of [['mine', true], ['other', false]]) {
    for (const rig of [bookingChat({ block, otherUid: 'x', messages: [m] }), chatWindow('ready', [m], [m], block)]) {
      assert.ok(!rig.all().some((e) => ['ChatField', 'ChatIcon'].includes(e.type)));
      assert.deepEqual(rig.all().filter((e) => e.type === 'ChatBlockedLine').map((e) => [e.props.otherUid, e.props.mine]), [['x', mine]]);
      assert.ok(rig.all().some((e) => e.type === 'IncomingText'));
    }
  }
});

test('the list: a conversation with no message is not there: a block made it', async () => {
  const x = list();
  const said = x.d.listeners[0];
  said.next(answer([thread('a'), thread('b', { lastMessage: '', lastMessageAt: '', blockedBy: ['me'] })]));
  await x.answered();
  assert.ok(x.row('a').item);
  assert.equal(x.all().find((e) => e.type === 'FlatList').props.data.length, 1);
  assert.equal(x.all().find((e) => e.type === 'FlatList').props.ListFooterComponent.props.children.type, 'BlockedList');
});

// ── A link, a phone number and copying ──────────────────────────────────────
// The same cases in the website's test/chats.test.mjs: the file is shared.
const LINKS = [
  ['ראו https://a.co/b?x=1&y=2.', ['https://a.co/b?x=1&y=2']],
  ['(https://a.co/b) וגם https://he.wikipedia.org/wiki/א_(ב)', ['https://a.co/b', 'https://he.wikipedia.org/wiki/א_(ב)']],
  ['javascript:alert(1) data:text/html,<b> ftp://a.co www.a.co', []],
  ['https://bank.co.il@else.where/x', []],
  ['טלפון 050-1234567, או 054 123 4567.', ['tel:0501234567', 'tel:0541234567']],
  ['+972 50-123-4567 / 00972501234567 / +972-(0)50-1234567', ['tel:+972501234567', 'tel:+972501234567', 'tel:+972501234567']],
  ['03-6123456', ['tel:036123456']],
  // Dates, prices, codes and longer numbers.
  ['05.12.2026 08:30, 02-12-2026 1000, 03/05/2026', []],
  ['0501234567 ₪, ₪0501234567, 1,050 ₪', []],
  ['05012345678, 12-0501234567, A0501234567, 05x-xxxxxxx', []],
  ['', []], [null, []],
];
test('what can be pressed in a message: http, https and a phone number, and nothing else', () => {
  for (const [text, urls] of LINKS) {
    const pieces = chatParts(text);
    assert.equal(pieces.map((p) => p.text).join(''), text ?? '', 'letter for letter');
    assert.deepEqual(pieces.filter((p) => p.url).map((p) => p.url), urls, String(text));
  }
});

const chatText = (native = {}) => loadLib('lib/ChatText.tsx', {
  react: react({}), 'react-native': parts(native), './LanguageContext': { T: 'T', useAppColors: () => colors }, './chatLinks': { chatParts }, './logError': { logError: assert.fail },
  './settleWords': settleWords, './trNow': { trNow, trLang: () => 'he' },
});
test('a message drawn: a link opens, a number calls, and holding a finger on it copies what was written', async () => {
  const log = { opened: [], copied: [], asked: [] };
  const { ChatText } = chatText({ Linking: { openURL: async (x) => { log.opened.push(x); } }, Clipboard: { setString: (x) => log.copied.push(x) }, Alert: { alert: (...a) => log.asked.push(a) } });
  const plain = mount(() => ChatText, { text: 'שלום', style: {}, accessibilityLabel: 'דנה: שלום' });
  assert.deepEqual(plain.texts(), ['שלום'], 'as it was, one text');
  assert.equal(plain.all()[0].props.accessibilityLabel, 'דנה: שלום');
  const rig = mount(() => ChatText, { text: 'Call 050-1234567 https://a.co', copy: 'להתקשר 050-1234567 https://a.co', style: {} });
  const links = rig.all().filter((e) => e.props.accessibilityRole === 'link');
  assert.deepEqual(links.map((e) => wordsOf(e)), ['\u2066050-1234567\u2069', '\u2066https://a.co\u2069']);
  for (const l of links) l.props.onPress();
  assert.deepEqual(log.opened, ['tel:0501234567', 'https://a.co']);
  // On the words and on a link alike.
  for (const e of [rig.all()[0], links[1]]) e.props.onLongPress();
  assert.deepEqual(log.asked.map(([, words, buttons]) => [words, buttons.map((b) => b.text)]), Array(2).fill(['להתקשר 050-1234567 https://a.co', [he.cancel, 'העתק']]));
  assert.deepEqual(log.copied, [], 'only when she says so');
  log.asked[0][2][1].onPress();
  assert.deepEqual(log.copied, ['להתקשר 050-1234567 https://a.co'], 'as it was written, not its translation');
  // In a chat that picks messages the row hears the rest, and a link passes its own on.
  const told = [];
  const picks = mount(() => ChatText, { text: 'https://a.co', style: {}, onHold: () => told.push('hold'), onTap: () => told.push('tap') });
  const [outer, link] = picks.all();
  assert.equal(outer.props.onLongPress, undefined);
  link.props.onPress(); link.props.onLongPress();
  assert.deepEqual([told, log.opened.length, log.asked.length], [['tap', 'hold'], 2, 2]);
});

/** The chat of the messages screen (app/messages.tsx), over `messages`. */
function messagesChat(messages, over = {}, block = 'none', blocked = false) {
  const log = { copied: [], deleted: [], typed: [], said: [] };
  const d = database(over.users);
  const src = cut(read('app/messages.tsx'), 'function InlineChatModal({', '\n}\n', 'the chat window');
  const names = ['T', 'View', 'Modal', 'StatusBar', 'SafeAreaView', 'ScrollView', 'TouchableOpacity', 'Image', 'KeyboardAvoidingView', 'ActivityIndicator', 'ChatField', 'ChatIcon', 'ChatPlayIcon', 'ChatWaiting', 'ChatTime', 'IncomingText', 'ChatText', 'ChatGone', 'ListNotLoaded', 'ChatPhotoViewer', 'PhotoNote', 'BitCard', 'NoteToast', 'HeaderButton', 'ChatMore', 'ChatBlockedLine', 'ChatNote', 'SeriesApproveBox'];
  const rig = mount((hooks) => screenPart(src, 'InlineChatModal', {
    ...windowParts, ...hooks, ...d.firestore, ...signedIn, auth: { currentUser: { uid: 'me', email: over.email } }, ...Object.fromEntries(names.map((k) => [k, k])), where: () => '', deleteDoc: async (ref) => { log.deleted.push(ref); },
    useChatBlock: () => block, useBlocked: () => blocked, BlockedStrip: 'BlockedStrip', TEXT, useLanguage: () => ({ t: he, isRTL: true }), useAppColors: () => colors, createCS: styles, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), Platform: { OS: 'ios' },
    Keyboard: { addListener: () => ({ remove() {} }) }, BackHandler: { addEventListener: () => ({ remove() {} }) }, onSnapshot: () => () => {}, setActiveChat() {}, onCloseChats: () => () => {},
    useStickToEnd: () => ({}), useVoicePlayer: () => ({ playingId: null, play() {} }), useHoldToRecord: () => ({ recording: over.recording === true }), useOwnBusyWindows: () => [], resolveRole, isAdminEmail,
    useChatMessages: () => ({ shownId: 'me_x', messages, load: 'ready', again() {}, gone: false, side: null, ...over }), useBitCards: () => ({ rows: messages, jobOf() {}, sheet: null }),
    Clipboard: { setString: (x) => log.copied.push(x) }, settleWords: settleWords.settleWords, trLang: () => 'he', trNow, isRtlNow: () => true, chatLine, chatImageUri: (m) => m.imageBase64,
    // "Typing…": what the window asks lib/useTyping, and what it tells it (test/typing.test.mjs runs the hook).
    useTyping: (...asked) => { log.typing = asked; return { shown: over.typing === true, typed: (x) => log.typed.push(x), sent: () => log.typed.push('sent') }; }, typingWord, isDemoId: chatName.isDemoId,
    sendChatText: async () => { if (over.lost) throw new Error('offline'); }, useUnsentText() {}, useUnsaved() {}, setDoc: async () => {}, threadNames: () => ({}), notify: async () => {}, notSavedText: () => '', Alert: { alert: (...x) => log.said.push(x) },
    logError: over.lost ? () => {} : assert.fail, CHAT_TIME_ON_COLOR: {}, TRANSLATE_LAST: 5, BTN: {}, BTN_SM: {},
  }), { chatId: 'me_x', otherUid: over.otherUid ?? 'x', otherName: 'דנה', title: 'דנה', visible: true, onClose() {} });
  const row = (n) => rig.all().filter((e) => e.type === 'TouchableOpacity' && e.props.onLongPress)[n].props;
  return Object.assign(rig, {
    log, hold: (n) => { row(n).onLongPress(); return rig.draw(); }, tap: (n) => { row(n).onPress(); return rig.draw(); },
    /** The two that do something to what is picked, in the line below and in the header. */
    offers: () => [he.deleteBtn, 'העתק'].filter((w) => rig.button(w)),
    header: () => rig.all().filter((e) => e.type === 'HeaderButton').map((e) => e.props.label),
  });
}
const SAID = [
  { id: '1', fromUid: 'x', text: 'רחוב הדקל 5' }, { id: '2', fromUid: 'me', text: 'תודה' },
  { id: '3', fromUid: 'x', type: 'image', imageBase64: 'data:image/png;base64,AA' }, { id: '4', fromUid: 'me', type: 'image', imageBase64: 'data:image/png;base64,AA' },
];
test('a message is copied, whoever wrote it; only one\'s own is deleted', () => {
  const rig = messagesChat(SAID);
  assert.deepEqual(rig.header(), [he.wordBack]);
  rig.hold(2);
  assert.deepEqual(rig.header(), [he.wordBack], 'a photo of the other side has nothing to copy and is not deleted');
  rig.hold(0);
  assert.deepEqual([rig.offers(), rig.header()], [['העתק'], [he.closeBtn]]);
  rig.tap(1);
  assert.deepEqual([rig.offers(), rig.header()], [['העתק'], [he.closeBtn]], 'one of hers among them');
  rig.press('העתק');
  assert.deepEqual(rig.log.copied, ['רחוב הדקל 5\nתודה']);
  assert.deepEqual([rig.header(), rig.all().find((e) => e.type === 'NoteToast').props.text], [[he.wordBack], 'הועתק']);
  rig.hold(1);
  assert.deepEqual([rig.offers(), rig.header()], [[he.deleteBtn, 'העתק'], [he.closeBtn, he.deleteBtn]]);
  rig.hold(3);
  assert.deepEqual(rig.offers(), [he.deleteBtn], 'a photo has no words');
  // A link while messages are picked picks its message; before that, it opens.
  const hers = () => rig.all().find((e) => e.type === 'IncomingText').props;
  hers().onTap(); rig.draw();
  assert.deepEqual(rig.header(), [he.closeBtn], 'hers was picked as well');
  assert.equal(messagesChat(SAID).all().find((e) => e.type === 'IncomingText').props.onTap, undefined);
});

// ── "Typing…" (30.12.2026) ─────────────────────────────────────────────────
test('typing: under the name, and nothing else of the window is any different', () => {
  const window = (typing) => {
    const all = messagesChat(SAID, { typing }).all();
    const at = all.findIndex((e) => e.props.style?.is === 'typing');
    return { word: wordsOf(all[at]), props: all[at].props, before: wordsOf(all[at - 1]), lines: all[at - 1].props.numberOfLines, rest: all.toSpliced(at, 1).map((e) => [e.type, e.props.style, typeof e.type === 'string' && /^T/.test(e.type) ? wordsOf(e) : '']) };
  };
  const [on, off] = [window(true), window(false)];
  assert.deepEqual([on.word, off.word, on.before, on.lines], ['מקליד…', '', `${he.chatWithPrefix}דנה`, undefined], 'and the name is whole, however long');
  assert.deepEqual([on.props.accessibilityLiveRegion, on.props.accessibilityElementsHidden, on.props.numberOfLines], ['polite', false, 1]);
  assert.equal(off.props.accessibilityLiveRegion, 'polite', 'the line is there before the word, or it is not said');
  assert.deepEqual(on.rest, off.rest);
});

test('typing: only what a person writes in the line is told, and not a cleared line or a text that came back', async () => {
  const rig = messagesChat(SAID);
  const field = () => rig.all().find((e) => e.type === 'ChatField').props;
  const write = (x) => { field().onChangeText(x); rig.draw(); };
  write('ש'); write('של');
  rig.press(he.sendBtn);
  await rig.answered();
  assert.deepEqual([field().value, rig.log.typed], ['', ['ש', 'של', 'sent']]);
  const lost = messagesChat(SAID, { lost: true });
  lost.all().find((e) => e.type === 'ChatField').props.onChangeText('שלום'); lost.draw();
  lost.press(he.sendBtn);
  await lost.answered();
  assert.deepEqual([lost.all().find((e) => e.type === 'ChatField').props.value, lost.log.typed, lost.log.said.length], ['שלום', ['שלום', 'sent'], 1]);
});

test('typing: asked for the chat on screen, and closed to whoever cannot write there', () => {
  const asked = (...x) => messagesChat(...x).log.typing;
  assert.deepEqual(asked(SAID), ['me_x', 'x', { open: true, begun: true, theirs: [SAID[0], SAID[2]] }]);
  assert.deepEqual(asked([{ id: '1', fromUid: 'me', text: 'היי', pending: true }])[2], { open: true, begun: false, theirs: [] }, 'the first message has not left yet');
  assert.deepEqual([asked([])[2].theirs, asked([], { load: 'wait' })[2].theirs, asked([], { load: 'failed' })[2].theirs], [[], null, null]);
  for (const [why, ...x] of [['deleted', { gone: true }], ['I blocked them', {}, 'mine'], ['they blocked me', {}, 'other'], ['the management blocked me', {}, 'none', true], ['a sample provider', { otherUid: 'bot_3' }]]) {
    assert.equal(asked(SAID, ...x)[2].open, false, why);
  }
});

// ── A deleted account ───────────────────────────────────────────────────────
test('a chat with a deleted account says so in place of the writing line, in every chat', async () => {
  const field = (rig) => [rig.all().filter((e) => e.type === 'ChatField').length, rig.all().filter((e) => e.type === 'ChatGone').length];
  assert.deepEqual([field(messagesChat(SAID)), field(messagesChat(SAID, { gone: true }))], [[1, 0], [0, 1]]);
  assert.deepEqual([field(chatWindow('ready')), field(chatWindow('ready', [], [], 'none', true))], [[1, 0], [0, 1]]);
  assert.deepEqual([field(bookingChat({})), field(bookingChat({ gone: true }))], [[1, 0], [0, 1]]);
  assert.deepEqual(wordsOf(chatText().ChatGone()), 'החשבון הזה נמחק. אי אפשר לכתוב אליו.');
  const profile = read('app/profile.tsx');
  // An account the management blocked first: it may write to nobody (lib/BlockedStrip).
  for (const [c, block, shut] of [['pendingChat', 'pendingBlock', 'setPendingConfirmBooking(null)'], ['clientChat', 'chatBlock', 'setChatOpen(false)']]) {
    assert.equal(profile.split(`{blocked ? <BlockedStrip onOpen={() => ${shut}} /> : ${c}.gone ? <ChatGone /> : ${block} !== 'none' ? <ChatBlockedLine `).length, 2, c);
  }
  // Deleted and blocked: lifting the block would open nothing, so the deletion is what is said.
  const both = (rig) => ['ChatField', 'ChatGone', 'ChatBlockedLine', 'ChatNote'].map((k) => rig.all().filter((e) => e.type === k).length);
  for (const rig of [messagesChat(SAID, { gone: true }, 'mine'), chatWindow('ready', [], [], 'mine', true), bookingChat({ block: 'mine', gone: true })]) assert.deepEqual(both(rig), [0, 1, 0, 0]);
  assert.deepEqual(both(messagesChat(SAID, {}, 'mine')), [0, 0, 1, 0]);
  // …and blocked by the management: that alone, whatever stands between the two.
  for (const gone of [false, true]) {
    const rig = messagesChat(SAID, { gone }, 'mine', true);
    assert.deepEqual([both(rig), rig.all().filter((e) => e.type === 'BlockedStrip').length], [[0, 0, 0, 0], 1]);
  }
  assert.equal(read('app/home.tsx').split('gone={inlineChat.gone}').length, 3);
});

test('deleted is the word of the server alone: not no connection, and not a demonstration provider', async () => {
  const goneOf = async (users, chatId = 'me_x', offline = false) => {
    const d = Object.assign(database(users), { offline });
    const rig = chat(d, phone(), chatId);
    await rig.answered();
    return rig.now.gone;
  };
  assert.equal(await goneOf({}), true);
  assert.equal(await goneOf({ x: { name: 'דנה' } }), false);
  assert.equal(await goneOf({}, 'me_x', true), false, 'no connection');
  for (const demo of ['bot_3_me', 'bot-3_me', '7_me']) assert.equal(await goneOf({}, demo), false, demo);
  assert.equal(await goneOf({ a_b: {} }, 'a_b_me'), false, 'an id with the sign between the two in it');
});

// ── Until when a message rings (2.1.2027) ───────────────────────────────────
const HER = { role: 'cleaner', availabilitySet: true, availability: { sun: { active: true, start: 9, end: 18 } } };
/** The note of a window (lib/ChatNote, run in chatNote.test.mjs), if it stands right over the writing line. */
const noteOf = (rig) => {
  const all = rig.all(), at = all.findIndex((e) => e.type === 'ChatNote');
  if (at < 0) return null;
  assert.ok(all[at + 1].type === 'View' && [...elements(all[at + 1])].some((e) => e.type === 'ChatField'), 'the writing line is next');
  return all[at].props;
};

test('the note is right over the writing line of each chat window, with who the two are', async () => {
  for (const rig of [chatWindow('ready', SAID, SAID, 'none', false, { side: HER }), bookingChat({ otherUid: 'x', messages: SAID, side: HER })]) {
    const { mine, side, otherUid } = noteOf(rig);
    assert.deepEqual([mine, otherUid], ['client', 'x'], 'a client orders and asks there');
    assert.equal(side, HER);
  }
  // Each way the booking's window draws its chat hands the account on.
  assert.equal(read('app/home.tsx').split('side={inlineChat.side}').length, 3);
  // The messages screen: a client, a provider, or the management, which is neither.
  for (const [me, email, mine] of [[{ role: 'client' }, undefined, 'client'], [{ role: 'cleaner' }, 'a@b.co', 'cleaner'], [{ role: 'client' }, 'cleantouchapp@gmail.com', null], [undefined, undefined, null]]) {
    const rig = messagesChat(SAID, { users: { me }, email, side: HER });
    assert.equal(noteOf(rig).mine, null, 'not before this account is read');
    await rig.answered();
    const p = noteOf(rig);
    assert.deepEqual([p.mine, p.side, p.otherUid, p.shrinks], [mine, HER, 'x', true]);
  }
});

test('the note stands aside for the length of a recording, and is not there where nobody can write', () => {
  const windows = [(more) => messagesChat(SAID, more), (more) => chatWindow('ready', SAID, SAID, 'none', false, more)];
  for (const w of windows) assert.deepEqual([noteOf(w({ recording: true })).covered, noteOf(w({})).covered], [true, false]);
  // Under what is picked there is no writing line. (Blocked, and a deleted account: above.)
  const rig = messagesChat(SAID, { side: HER });
  rig.hold(1);
  assert.equal(noteOf(rig), null);
  for (const r of [chatWindow('ready', SAID, SAID, 'mine'), chatWindow('ready', SAID, SAID, 'none', true), bookingChat({ block: 'other', otherUid: 'x' }), bookingChat({ gone: true, otherUid: 'x' })]) assert.equal(noteOf(r), null);
});

test('the account on the other side: out of the one read a chat makes as it opens, and of the chat on screen', async () => {
  const d = database({ x: HER, y: { role: 'client' } });
  const rig = chat(d, phone());
  assert.equal(rig.now.side, null, 'not read yet');
  await rig.answered();
  assert.deepEqual([rig.now.side, rig.now.gone, d.reads], [HER, false, ['users/x']]);
  d.on()[0].next(answer([{ id: '1', fromUid: 'x', text: 'היי' }]));
  rig.draw();
  rig.set({ chatId: '' });
  assert.equal(rig.now.side, HER, 'the window slides away');
  rig.set({ chatId: 'me_y' });
  assert.equal(rig.now.side, null, 'another chat in the same window: not the last one\'s');
  await rig.answered();
  assert.deepEqual([rig.now.side, d.reads], [{ role: 'client' }, ['users/x', 'users/y']]);
  const offline = chat(Object.assign(database({ x: HER }), { offline: true }), phone());
  await offline.answered();
  assert.deepEqual([offline.now.side, offline.now.gone], [null, false]);
});

// ── A long picture ──────────────────────────────────────────────────────────
test('a long screenshot is as wide as the screen and scrolls; any other picture fits it', () => {
  const rig = mount((hooks) => loadLib('lib/ChatPhotoViewer.tsx', {
    react: react(hooks), 'react-native': parts({ useWindowDimensions: () => ({ width: 390, height: 844 }) }), 'expo-image': { Image: 'Image' }, './HeaderButton': { __esModule: true, default: 'HeaderButton' }, './trNow': { trNow },
  }).ChatPhotoViewer, { uri: 'a', onClose() {} });
  const image = () => rig.all().find((e) => e.type === 'Image').props;
  const scrolls = () => rig.all().some((e) => e.type === 'ScrollView');
  // The way out has a dark ground of its own: over a light picture as long as the screen it was white on white (31.12.2026).
  const ground = rig.all().find((e) => e.type === 'HeaderButton').props.tint;
  assert.match(ground, /^#[0-9A-F]{6}$/, 'and nothing of the picture through it');
  assert.ok([1, 3, 5].every((i) => parseInt(ground.slice(i, i + 2), 16) < 0x60), ground);
  image().onLoad({ source: { width: 1080, height: 1920 } }); rig.draw();
  assert.deepEqual([scrolls(), image().style], [false, { width: '92%', height: '75%' }]);
  rig.set({ uri: 'b' });
  image().onLoad({ source: { width: 1080, height: 4000 } }); rig.draw();
  assert.deepEqual([scrolls(), image().style], [true, { width: 390, height: 1444 }]);
  rig.set({ uri: 'a' });
  assert.equal(scrolls(), false, 'the next picture has its own size');
});

// ── The list of conversations, drawn ────────────────────────────────────────

const thread = (id, over = {}) => ({ id, participants: ['me', id], participantNames: { [id]: 'התמיכה של A&M Clean' }, lastMessage: 'שלום', lastMessageAt: '2026-12-20T10:00:00.000Z', unreadBy: [], deletedFor: [], ...over });

function list({ users = {}, params = {} } = {}) {
  const d = database(users);
  const src = cut(read('app/messages.tsx'), 'export default function MessagesScreen() {', '\n}\n', 'the screen').replace('export default ', '');
  const nav = { back: 0 };
  const p = { params };
  const names = chatNamesOn(d);
  const rig = mount((hooks) => screenPart(src, 'MessagesScreen', {
    ...windowParts, ...hooks, ...d.firestore, ...names, ...signedIn,
    ...Object.fromEntries(['T', 'View', 'SafeAreaView', 'StatusBar', 'TouchableOpacity', 'ActivityIndicator', 'HeaderButton', 'ListNotLoaded', 'FlatList', 'InlineChatModal', 'BlockedList', 'NoteToast'].map((k) => [k, k])),
    useRouter: () => ({ canGoBack: () => true, back: () => { nav.back++; }, replace() {}, push() {}, dismissTo() {} }), useLocalSearchParams: () => p.params,
    useLanguage: () => ({ t: he, lang: 'he' }), useAppColors: () => colors, createS: styles, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
    BackHandler: { addEventListener: () => ({ remove() {} }) }, listWatch: listLoad.listWatch, shapeChat, logError() {}, trNow, topInset: () => 0, TAB_BAR_CONTENT_HEIGHT: 0, UNREAD_GREEN: 'green', chatPreview: (x) => x, resolveRole,
  }), {});
  const flat = () => rig.all().find((e) => e.type === 'FlatList');
  return Object.assign(rig, {
    d, nav, go: (x) => { p.params = x; return rig.draw(); },
    row: (id) => { const f = flat(); const item = f.props.data.find((x) => x.chatId === id); return { item, all: [...elements(f.props.renderItem({ item }))] }; },
    chat: () => rig.all().find((e) => e.type === 'InlineChatModal').props,
  });
}
const nameOn = (row) => wordsOf(row.all.find((e) => e.props.style?.is === 'convName'));

test('the list: a dot on a conversation with something new, and it says so to a screen reader', async () => {
  const rig = list({ users: { a: { name: 'דנה' }, b: { name: 'אבי' } } });
  rig.d.on()[0].next(answer([thread('a', { unreadBy: ['me'] }), thread('b', { unreadBy: ['b'] })]));
  rig.draw();
  await rig.answered();
  const dot = (id) => rig.row(id).all.filter((e) => e.props.style?.is === 'convDot');
  assert.equal(dot('a').length, 1);
  assert.equal(dot('b').length, 0);
  // Said with the name, and "delete" is a button of its own beside it, not one inside the other.
  const buttons = (id) => rig.row(id).all.filter((e) => e.props.onPress).map((e) => e.props.accessibilityLabel);
  assert.match(buttons('a')[0], new RegExp(`^דנה, ${he.newMsgTitle}, שלום, `));
  assert.match(buttons('b')[0], /^אבי, שלום, /);
  assert.equal(buttons('a')[1], he.deleteConvAria);
  const open = rig.row('a').all.find((e) => e.props.onPress);
  assert.ok(![...elements(open.props.children)].some((e) => e.props.onPress), 'a button inside the button');
});

test('the list: the name of the profile, never the one either side can write into the thread', async () => {
  const rig = list({ users: { a: { name: 'דנה' }, nameless: {} } });
  rig.d.on()[0].next(answer([thread('a'), thread('nameless'), thread('gone')]));
  rig.draw();
  assert.equal(nameOn(rig.row('a')), ' ', 'still being read: not the stored one, for a moment even');
  await rig.answered();
  assert.equal(nameOn(rig.row('a')), 'דנה');
  for (const id of ['nameless', 'gone']) assert.equal(nameOn(rig.row(id)), he.defaultUserName, id);
  // Opened from the list, that is the name the chat may write into the thread.
  rig.row('a').all.find((e) => e.props.onPress).props.onPress();
  rig.draw();
  assert.deepEqual([rig.chat().otherName, rig.chat().title, rig.chat().chatId], ['דנה', 'דנה', 'a']);
});

test('a link with a name of its own: over the chat until the real one is read, and never into the thread', async () => {
  const rig = list({ users: { a: { name: 'דנה' } }, params: { openChatId: 'a_me', openOtherUid: 'a', openOtherName: 'התמיכה של A&M Clean' } });
  assert.deepEqual([rig.chat().title, rig.chat().otherName], ['התמיכה של A&M Clean', '']);
  await rig.answered();
  assert.deepEqual([rig.chat().title, rig.chat().otherName], ['דנה', 'דנה']);
  const chatWindow = read('app/messages.tsx');
  assert.match(chatWindow, /<InlineChatModal[\s\S]{0,300}otherName=\{nameOf\(activeOtherUid\) \|\| ''\}\s*title=\{nameOf\(activeOtherUid\) \?\? linkName\}/);
});

test('a second chat over the first: closing leaves the way the screen was come to', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  // From a push, and then another push: back where he was.
  const linked = list({ params: { openChatId: 'a_me', openOtherUid: 'a' } });
  linked.go({ openChatId: 'b_me', openOtherUid: 'b', openOtherName: '', openAt: '1' });
  assert.equal(linked.chat().chatId, 'b_me');
  linked.chat().onClose();
  ctx.mock.timers.tick(400);
  assert.equal(linked.nav.back, 1);
  // From the list: back to the list. The same chat pushed twice opens twice.
  const rig = list();
  rig.go({ openChatId: 'b_me', openOtherUid: 'b', openAt: '1' });
  rig.chat().onClose();
  rig.draw();
  ctx.mock.timers.tick(400);
  assert.deepEqual([rig.nav.back, rig.chat().chatId], [0, '']);
  rig.go({ openChatId: 'b_me', openOtherUid: 'b', openAt: '2' });
  assert.equal(rig.chat().chatId, 'b_me');
});

test('the list that did not load does not say "no conversations"', (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const rig = list();
  assert.equal(rig.says(he.noMessagesYet), false);
  rig.d.on()[0].next(answer([], { cache: true }));
  ctx.mock.timers.tick(LIST_WAIT_MS);
  rig.draw();
  const line = rig.all().find((e) => e.type === 'ListNotLoaded');
  assert.ok(line);
  assert.equal(rig.says(he.noMessagesYet), false);
  line.props.onAgain();
  rig.draw();
  assert.deepEqual([rig.d.listeners.length, rig.d.on().length], [2, 1]);
  rig.d.on()[0].next(answer([]));
  rig.draw();
  assert.equal(rig.says(he.noMessagesYet), true, 'the server says so');
});

test('no conversations yet: each side is told its own way to begin, and nobody a guess', async () => {
  const says = async (users) => {
    const rig = list({ users });
    rig.d.on()[0].next(answer([]));
    rig.draw();
    const line = () => [he.noConvsSub, he.noConvsSubPro, he.nearbyBtn].filter((w) => rig.says(w));
    assert.deepEqual([rig.says(he.noMessagesYet), line()], [true, []], 'before the role is read');
    await rig.answered();
    return line();
  };
  assert.deepEqual(await says({ me: { role: 'client' } }), [he.noConvsSub, he.nearbyBtn]);
  assert.deepEqual(await says({ me: { role: 'cleaner' } }), [he.noConvsSubPro]);
  assert.deepEqual(await says({}), []);
});

test('the last message deleted: a photo or a recording left behind has its sign in the list', async () => {
  const src = cut(read('app/messages.tsx'), 'const deleteSelected = async () => {', '\n  };', 'the delete');
  for (const [last, preview] of [[{ type: 'image' }, '📷'], [{ type: 'audio' }, '🎤'], [{ text: 'היי' }, 'היי'], [null, '']]) {
    const writes = [];
    await screenPart(src, 'deleteSelected', {
      selectedMsgs: new Set(['z']), deleting: false, setDeleting() {}, cancelSelection() {}, chatId: 'c', db: {}, doc: (_d, ...p) => p.join('/'), deleteDoc: async () => {}, logError: assert.fail,
      messages: [...(last ? [{ id: 'a', ...last }] : []), { id: 'z', text: 'x' }], updateDoc: async (ref, x) => { writes.push([ref, x]); },
    })();
    assert.deepEqual(writes, [['chats/c', { lastMessage: preview }]]);
  }
});

// ── The rules both products share ───────────────────────────────────────────

test('when a message was sent: today the hour, another day the date and the hour, and nothing for what is no time', () => {
  const now = new Date(2026, 11, 24, 18, 0);
  assert.equal(bubbleTime(new Date(2026, 11, 24, 9, 5).toISOString(), now), '09:05');
  assert.equal(bubbleTime(new Date(2026, 11, 23, 23, 59).toISOString(), now), '23.12 23:59');
  for (const x of [undefined, null, '', 'אתמול', 5, { seconds: 1 }]) assert.equal(bubbleTime(x, now), '', String(x));
  // And as it is drawn.
  const { ChatTime } = loadLib('lib/ChatTime.tsx', { react: react({}), './LanguageContext': { T: 'T', useAppColors: () => colors }, './bubbleTime': { bubbleTime } });
  assert.equal(ChatTime({ at: undefined }), null);
  assert.match(wordsOf(ChatTime({ at: '2026-05-01T10:00:00.000Z' })), /^\d\d\.\d\d \d\d:\d\d$/);
});

test('whose name: the profile\'s; with no profile only a deleted account\'s sign and a demonstration provider', () => {
  assert.equal(chatNameOf('a', { name: ' דנה ' }, 'התמיכה'), 'דנה');
  assert.equal(chatNameOf('a', { name: { x: 1 }, fullName: 'דנה כהן' }, 'התמיכה'), 'דנה כהן');
  assert.equal(chatNameOf('a', {}, 'התמיכה'), '');
  assert.equal(chatNameOf('a', null, 'התמיכה'), '', 'an account that never finished signing up can write there too');
  assert.equal(chatNameOf('a', null, bookingSlot.GONE_NAME), bookingSlot.GONE_NAME);
  assert.equal(chatNameOf('bot_3', null, 'מיכל'), 'מיכל');
  assert.equal(chatNameOf('7', null, 'מיכל'), 'מיכל');
});

// ── The other lists: the job board, the diary, the bookings ─────────────────

/** Both lists of a screen, each spoken for by its path. */
const lists = (d) => ({
  say: (path, x) => d.on().filter((l) => l.path === path).forEach((l) => (x === 'error' ? l.error(new Error('no')) : l.next(x))),
  asked: (path) => d.listeners.filter((l) => l.path === path).length,
});
const EMPTY = answer([]);
const EMPTY_COPY = answer([], { cache: true });
const waiting = (rig) => rig.all().some((e) => e.type === 'ActivityIndicator');
const lostLine = (rig) => rig.all().find((e) => e.type === 'ListNotLoaded');

/** The board's own lines out of the home screen: what it holds, its listeners, and what stands in the place of an empty list. */
function board(hidden = []) {
  const home = read('app/home.tsx');
  const state = cut(home, 'const [boardBookings, setOpenBookings] = useState', "? 'wait' : 'ready';", 'what the board holds');
  const listen = cut(home, "useEffect(() => {\n    if (myRole !== 'cleaner') { setOpenBookings([]);", '}, [myRole, boardTries]);', 'its listeners');
  const empty = cut(home, 'ListEmptyComponent={visitor &&', '\n          )}\n', 'the empty list').replace('ListEmptyComponent={', '').replace(/\}\s*$/, '');
  const d = database();
  const EmptyBoard = loadLib('lib/EmptyBoard.tsx', { react: {}, 'react-native': parts(), './buttonStyles': {}, './jobSearch': {}, './LanguageContext': { T: 'T', useAppColors: () => colors, useLanguage: () => ({ t: he }) } }).EmptyBoard;
  const rig = mount((hooks) => screenPart(`function Board() { ${state} ${listen} return <View>{${empty}}</View>; }`, 'Board', {
    ...hooks, ...d.firestore, ...signedIn, ...Object.fromEntries(['View', 'T', 'ActivityIndicator', 'ListNotLoaded', 'VisitorListFailed'].map((k) => [k, k])),
    React: { useMemo: (fn) => fn() }, useBlocks: () => ({ hidden: new Set(hidden) }),
    visitor: false, pub: { cleaners: [] }, orderWaits: false, whenOn: false, myRole: 'cleaner', t: he, s: styles(), C: colors, listWatch: listLoad.listWatch, shapeJob: (x) => x, releasedByMe: () => false, logError() {}, router: {}, trNow, emptyReasons: () => [], EmptyBoard, emptyBoard: { why: 'none', far: 0 }, myMaxKm: 30,
  }), {});
  return Object.assign(rig, lists(d), { d });
}
const JOBS = 'bookings', URGENT = 'urgentRequests';

test('the job board: "no jobs" only once the server answered for both of its lists', (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const rig = board();
  const seen = () => { rig.draw(); return [waiting(rig), !!lostLine(rig), rig.says(he.noJobsTitle)]; };
  assert.deepEqual(seen(), [true, false, false], 'before any answer');
  rig.say(JOBS, EMPTY_COPY);
  rig.say(URGENT, EMPTY);
  assert.deepEqual(seen(), [true, false, false], 'on the word of the empty copy');
  ctx.mock.timers.tick(LIST_WAIT_MS);
  assert.deepEqual(seen(), [false, true, false]);
  // The answer that came late replaces it by itself.
  rig.say(JOBS, EMPTY);
  assert.deepEqual(seen(), [false, false, true]);
  // An error, and "try again" listens anew: the old listener is dead.
  rig.say(URGENT, 'error');
  assert.deepEqual(seen(), [false, true, false]);
  lostLine(rig).props.onAgain();
  assert.deepEqual(seen(), [true, false, false]);
  assert.deepEqual([rig.asked(JOBS), rig.asked(URGENT), rig.d.on().length], [2, 2, 2]);
  rig.say(JOBS, EMPTY); rig.say(URGENT, EMPTY);
  assert.deepEqual(seen(), [false, false, true]);
  rig.leave();
  assert.equal(rig.d.on().length, 0);
  // A job, or a request, of a client with a block between the two is not on it.
  for (const list of [JOBS, URGENT]) {
    for (const [hidden, empty] of [[[], false], [['z'], true]]) {
      const on = board(hidden);
      on.say(list, answer([{ id: 'j', clientUid: 'z', createdAt: 'a' }]));
      on.draw();
      assert.equal(waiting(on), empty, list);
      on.leave();
    }
  }
});

/** The providers a client looks at: their listener, and what stands in the place of an empty list. */
function providers(more = {}) {
  const home = read('app/home.tsx');
  const state = cut(home, 'const [realCleaners,  setRealCleaners]', 'const [cleanersTries, setCleanersTries] = useState(0);', 'what the list holds');
  const listen = `${cut(home, 'function toCleaner(', '\n}\n', 'a provider of it')}${cut(home, 'useEffect(() => {\n    const myId = auth.currentUser?.uid;', '}, [myRole, cleanersTries]);', 'its listener')}`;
  const empty = cut(home, 'ListEmptyComponent={visitor &&', '\n          )}\n', 'the empty list').replace('ListEmptyComponent={', '').replace(/\}\s*$/, '');
  const d = database();
  const props = { myRole: 'client', whenOn: false, orderWaits: false, ...more };
  const rig = mount((hooks) => screenPart(`function List({ myRole, whenOn, orderWaits }) { ${state} ${listen} const ALL_CLEANERS = realCleaners; return <View>{ALL_CLEANERS.length ? null : ${empty}}</View>; }`, 'List', {
    ...hooks, ...d.firestore, ...signedIn, ...Object.fromEntries(['View', 'T', 'ActivityIndicator', 'ListNotLoaded', 'VisitorListFailed', 'EmptyBoard'].map((k) => [k, k])),
    documentId: () => 'id', _geocodedCleaners: new Set(['c1']), shapeCleaner: docShape.shapeCleaner, getCoordsForCleaner: () => ({}), isAvailableNow: () => true, payWaysOf: () => [], normalizeLanguages: () => [], resolvePhoto: () => null,
    visitor: false, urgentWaitShown: false, pub: { cleaners: [] }, t: he, s: styles(), C: colors, listWatch: listLoad.listWatch, logError() {}, router: {}, trNow, emptyReasons: () => [], emptyReasonsBox: () => null,
    openBookings: [], openUrgent: [], boardLoad: 'ready',
  }), props);
  return Object.assign(rig, lists(d), { d });
}

test('the providers: "nobody on the list" only once the server said so, and a list that did not load has "try again" (30.12.2026)', (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const rig = providers();
  const seen = () => { rig.draw(); return [waiting(rig), !!lostLine(rig), rig.says(he.emptyListTitle)]; };
  assert.deepEqual(seen(), [true, false, false], 'before any answer');
  rig.say('users', EMPTY_COPY);
  assert.deepEqual(seen(), [true, false, false], 'on the word of the empty copy');
  ctx.mock.timers.tick(LIST_WAIT_MS);
  assert.deepEqual(seen(), [false, true, false]);
  rig.say('users', EMPTY);
  assert.deepEqual(seen(), [false, false, true], 'the answer that came late');
  // An error stays an error until it is asked again.
  rig.say('users', 'error');
  assert.deepEqual(seen(), [false, true, false]);
  lostLine(rig).props.onAgain();
  assert.deepEqual(seen(), [true, false, false]);
  assert.deepEqual([rig.asked('users'), rig.d.on().length], [2, 1]);
  rig.say('users', answer([{ id: 'c1', name: 'דנה' }]));
  assert.deepEqual(seen(), [false, false, false]);
  // Lost with a list on the screen: the list stays.
  rig.say('users', 'error');
  assert.deepEqual(seen(), [false, false, false]);
  rig.leave();
  assert.equal(rig.d.on().length, 0);
  // With a day chosen, too: the card above says "nobody is free" only with an answer.
  const day = providers({ whenOn: true });
  day.draw();
  assert.equal(waiting(day), true);
  day.say('users', EMPTY); day.draw();
  assert.deepEqual([waiting(day), !!lostLine(day)], [false, false]);
  day.leave();
});

/** The whole diary screen. `d.line`: what a write waits for. `now`: what its clock says. */
function diary(users = {}, now = () => Date.now()) {
  const d = saves(users);
  // Her own document, where the test gives her one.
  const list = d.firestore.onSnapshot;
  if (users.me) d.firestore.onSnapshot = (path, ...a) => { if (path !== 'users/me') return list(path, ...a); a[0]({ exists: () => true, data: () => users.me }); return () => {}; };
  const alerts = [];
  const rig = mount((hooks) => {
    const react = { __esModule: true, default: { Fragment: 'Fragment' }, ...hooks, useMemo: (f) => f() };
    const Alert = { alert: (...a) => alerts.push(a) };
    return loadLib('app/diary.tsx', {
      react, 'react-native': parts({ Alert, Platform: { OS: 'ios' }, PixelRatio: { getFontScale: () => 1 } }), 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
      'expo-router': { useRouter: () => ({ push() {}, back() {} }), useLocalSearchParams: () => ({}) }, 'firebase/firestore': d.firestore, '../lib/firebase': signedIn, '../lib/herHours': { closingHours: () => {} },
      '../lib/HeaderButton': { __esModule: true, default: 'HeaderButton' }, '../lib/HeaderClock': { __esModule: true, default: 'HeaderClock' }, '../lib/DirTextInput': { __esModule: true, default: 'TextInput' }, '../lib/logError': { logError() {} },
      '../lib/listLoad': listLoad, '../lib/ListNotLoaded': { ListNotLoaded: 'ListNotLoaded' }, '../lib/sendOrSay': sendOrSay(Alert),
      '../lib/LanguageContext': { T: 'T', useLanguage: () => ({ t: he, lang: 'he', textScale: 1 }), useAppColors: () => colors }, '../lib/trNow': { trNow, pinDirection: (x) => x, trLang: () => 'he' },
      '../lib/jobUtils': { formatJobDate: (x) => x }, '../lib/useNow': { useNow: now }, '../lib/workDiary': workDiary, '../lib/urgentRequest': urgentRequest, '../lib/retention': retention, '../lib/freeSlots': freeSlots, '../lib/cleanerTraits': cleanerTraits, '../lib/docShape': docShape,
      '../lib/settleWords': settleWords, '../lib/topInset': { topInset: () => 0 }, '../lib/rooms': rooms, '../lib/unsaved': { useUnsaved() {} }, '../lib/FreeSlotSheet': {}, '../lib/buttonStyles': { BTN: {} },
    }).default;
  }, {});
  return Object.assign(rig, lists(d), { d, alerts, words: () => rig.texts().join(' | ') });
}
const BLOCKS = 'users/me/diary';

test('the diary: "no jobs on this day" only when her jobs and her blocks have both answered', (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const rig = diary();
  const seen = () => { rig.draw(); return [lostLine(rig) ? lostLine(rig).props.text ?? 'all' : '', rig.says(he.diaryNothingDay)]; };
  assert.deepEqual(seen(), ['', false], 'before any answer');
  rig.say(BLOCKS, EMPTY);
  rig.say(JOBS, EMPTY_COPY);
  assert.deepEqual(seen(), ['', false], 'on the word of the empty copy');
  ctx.mock.timers.tick(LIST_WAIT_MS);
  assert.deepEqual(seen(), ['all', false]);
  rig.say(JOBS, EMPTY);
  assert.deepEqual(seen(), ['', true]);
  // Only the blocks: in the words that are about them.
  rig.say(BLOCKS, 'error');
  assert.deepEqual(seen(), [he.diaryLoadError, false]);
  lostLine(rig).props.onAgain();
  rig.draw();
  assert.equal(rig.asked(BLOCKS), 2);
  rig.say(BLOCKS, EMPTY); rig.say(JOBS, EMPTY);
  assert.deepEqual(seen(), ['', true]);
  rig.leave();
});

// 31.12.2026, seen on an iPhone: a day of 07:00–22:00 was drawn from 8 to 20, and the hours before and after were nowhere.
test('the diary: a day is as long as her own hours on it, and the free time runs to their end', (ctx) => {
  globalThis.requestAnimationFrame = () => 0;   // it scrolls to its hour once it is drawn
  ctx.after(() => { delete globalThis.requestAnimationFrame; });
  const noon = new Date(); noon.setHours(12, 0, 0, 0);
  const week = (over) => Object.fromEntries(cleanerTraits.AVAILABILITY_DAY_KEYS.map((k) => [k, { active: true, start: 7, end: 22, ...over }]));
  for (const [what, availability, from, to] of [
    ['7 to 22', week({}), '07:00', '22:00'], ['her halves', week({ start: 6.5, end: 21.5 }), '06:00', '22:00'], ['a shorter day', week({ start: 10, end: 15 }), '08:00', '20:00'],
    ['a day off', week({ active: false }), '08:00', '20:00'], ['hours never chosen', undefined, '08:00', '20:00'], ['no hours at all', 'x', '08:00', '20:00'],
  ]) {
    const rig = diary({ me: { role: 'cleaner', availability } }, () => noon.getTime());
    rig.say(BLOCKS, EMPTY); rig.say(JOBS, EMPTY); rig.draw();
    const hours = rig.texts().filter((x) => /^\d\d:00$/.test(x));
    assert.deepEqual([hours[0], hours.at(-1)], [from, to], what);
    assert.ok(rig.words().includes(`פנוי · ${parseInt(to, 10) - 12} שעות`), `${what}: free from noon to the end of it`);
    // The dot of "now" is beside the hours in every language: by the row's own direction, never by the side of the screen.
    const dot = rig.all().find((e) => e.props.style?.borderRadius === 5 && e.props.style.width === 10 && e.props.style.position === 'absolute').props.style;
    assert.deepEqual([dot.end, dot.left, dot.right], [-10, undefined, undefined], what);
    rig.leave();
  }
});

/** The bookings of the profile screen: their listeners, and the two tabs as they are drawn. */
function bookingsTabs(isCleaner, urgentWaits = [], opened = []) {
  const profile = read('app/profile.tsx');
  const state = cut(profile, 'const [clientBksState,', 'const [incomingBks,  setIncomingBks]  = useState<any[]>([]);', 'what the lists hold');
  const listen = cut(profile, 'useEffect(() => {\n    if (!uid) return;\n    setClientBksState', '}, [uid, bksTries]);', 'their listeners');
  const draw = cut(profile, '{(() => {\n            // מה שאף אחד', '\n          })()}', 'the tabs').replace(/^\{/, '').replace(/\}$/, '');
  const d = database();
  const details = [];
  const rig = mount((hooks) => screenPart(`function Tabs() { ${state} const detailsSeqRef = useRef({ client: 0, cleaner: 0 }); ${listen} return ${draw}; }`, 'Tabs', {
    ...hooks, ...d.firestore, db: {}, uid: 'me', isCleaner, listWatch: listLoad.listWatch, shapeJob: (x) => x, replacedByEdit: () => false, logError() {},
    withBookingDetails: async (x) => { details.push(x.length); return x; }, migrateOpenJobDetails: async () => {}, healJobTown: async () => {}, needsPhoneBackfill: () => false,
    bookingTabs: (all) => ({ active: all.filter((b) => b.status !== 'done'), history: all.filter((b) => b.status === 'done') }), pastAndOver: () => false, unansweredPast: () => false,
    bookingsTab: 'active', setBookingsTab() {}, collapseSeries: (x) => ({ shown: x, strips: new Map() }), urgentWaits, urgentWaitTitle: (w) => `דחוף ${w.startTime}`, israelNow: urgentRequest.israelNow, nowMs: Date.now(), cardActions: {}, cardBtn: (label, onPress) => ({ type: 'CardBtn', props: { label, onPress } }), openUrgentWait: (id) => opened.push(id), jumpToBookings() {}, showWanted() {}, setActiveBookingDetail() {}, renderBookingCard: (b) => ({ type: 'Card', props: { id: b.id } }),
    ...Object.fromEntries(['View', 'T', 'TouchableOpacity', 'ActivityIndicator', 'ListNotLoaded', 'BlockedHoursLine'].map((k) => [k, k])), React: { Fragment: 'Fragment' }, s: styles(), t: he, C: colors, openBookingId: '',
  }), {});
  return Object.assign(rig, lists(d), { d, details });
}

test('"my bookings", the client\'s and the provider\'s: "none" and a 0 only on the word of the server', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  for (const isCleaner of [false, true]) {
    const rig = bookingsTabs(isCleaner);
    const seen = () => { rig.draw(); return [waiting(rig), !!lostLine(rig), rig.says(he.noActiveCleanings), rig.texts().some((x) => x.includes('(0)'))]; };
    assert.deepEqual(seen(), [true, false, false, false], 'before any answer');
    rig.say(JOBS, EMPTY_COPY);
    assert.deepEqual(seen(), [true, false, false, false], 'on the word of the empty copy');
    ctx.mock.timers.tick(LIST_WAIT_MS);
    assert.deepEqual(seen(), [false, true, false, false]);
    assert.equal(rig.says(he.error), false, 'a bare "error" stood there');
    rig.say(JOBS, EMPTY);
    assert.deepEqual(seen(), [false, false, true, true]);
    // An error, and "try again" asks for the bookings alone.
    rig.say(JOBS, 'error');
    assert.deepEqual(seen(), [false, true, false, false]);
    const before = rig.d.listeners.length;
    lostLine(rig).props.onAgain();
    assert.deepEqual(seen(), [true, false, false, false]);
    assert.deepEqual([rig.d.listeners.length, rig.d.on().length], [before + 2, 2]);
    // What is on screen stays, whatever happens to the line; an answer that changes nothing reads nothing again.
    rig.say(JOBS, answer([{ id: 'b1', status: 'confirmed' }]));
    await rig.answered();
    const reads = rig.details.length;
    rig.say(JOBS, answer([{ id: 'b1', status: 'confirmed' }], { news: [] }));
    assert.equal(rig.details.length, reads);
    rig.say(JOBS, 'error');
    rig.draw();
    assert.deepEqual([!!lostLine(rig), rig.all().some((e) => e.type === 'Card')], [false, true]);
    rig.leave();
  }
});

test('several urgent requests wait at once: a row for each, all counted, and each opens its own', async () => {
  const opened = [];
  const rig = bookingsTabs(false, [{ id: 'soon', startTime: '12:00' }, { id: 'late', startTime: '18:00' }], opened);
  rig.say(JOBS, answer([{ id: 'b1', status: 'confirmed' }]));
  await rig.answered();
  rig.draw();
  assert.deepEqual(rig.texts().filter((x) => x.startsWith('דחוף')), ['דחוף 12:00', 'דחוף 18:00']);
  assert.ok(rig.texts().some((x) => x.includes('(3)')), rig.texts().join(' | '));
  for (const b of rig.all().filter((e) => e.type === 'CardBtn')) b.props.onPress();
  assert.deepEqual(opened, ['soon', 'late']);
  rig.leave();
});

// ── A save with no connection ───────────────────────────────────────────────

/** The database of above, whose writes wait for `d.line`. */
function saves(users = {}) {
  const d = database(users);
  let n = 0;
  const write = async (kind, ref, data) => { d.writes.push([kind, ref, data]); await d.line; };
  Object.assign(d.firestore, {
    doc: (a, ...p) => (p.length ? p.join('/') : `${a}/new${++n}`),
    updateDoc: (r, x) => write('update', r, x), setDoc: (r, x) => write('set', r, x), deleteDoc: (r) => write('delete', r), deleteField: () => null,
    addDoc: async (c, x) => { await write('add', c, x); return { id: 'new' }; },
    writeBatch: () => { const w = []; return { set: (r, x) => w.push(['set', r, x]), delete: (r) => w.push(['delete', r]), commit: async () => { d.writes.push(...w); await d.line; } }; },
  });
  d.hold = () => { let go; d.line = new Promise((yes) => { go = yes; }); return () => { d.line = undefined; go(); }; };
  return d;
}
const sendOrSay = (Alert) => loadLib('lib/sendOrSay.ts', { 'react-native': { Alert }, './slowAnswer': slowAnswer, './statusChange': { SAVE_WAIT_MS }, './trNow': { trNow } });

test('the diary: a block that waits for a connection says so once, the button off, and a late answer closes its own form only', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const rig = diary();
  rig.say(BLOCKS, EMPTY); rig.say(JOBS, EMPTY);
  const add = `＋ ${he.diaryAddBlockBtn}`;
  const open = () => rig.all().find((e) => e.type === 'Modal').props.visible;
  const saveBtn = () => rig.all().find((e) => e.type === 'TouchableOpacity' && [he.diarySaveOneBlock, '…'].includes(wordsOf(e.props.children)));
  const go = rig.d.hold();
  rig.press(add);
  saveBtn().props.onPress();
  rig.draw();
  assert.equal(rig.alerts.length, 0);
  ctx.mock.timers.tick(SAVE_WAIT_MS);
  assert.deepEqual(rig.alerts, [['', he.saveNoNet]]);
  assert.equal(saveBtn().props.disabled, true);
  // Closed, and another one opened: the late answer leaves it, and its button is on again.
  rig.press(he.cancel);
  assert.equal(open(), false);
  rig.press(add);
  saveBtn().props.onPress();
  assert.equal(rig.d.writes.length, 1, 'nothing is written twice');
  go();
  await rig.answered();
  assert.deepEqual([open(), saveBtn().props.disabled], [true, false]);
  saveBtn().props.onPress();
  await rig.answered();
  assert.deepEqual([open(), rig.d.writes.length, rig.alerts.length], [false, 2, 1]);
  rig.leave();
});

test('the diary: "delete" and "free this date" of a block wait as the save does, one at a time', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const rig = diary();
  const today = workDiary.todayYmd(new Date());
  rig.say(BLOCKS, answer([{ id: 'e1', date: today, startTime: '10:00', hours: 3, repeat: 'weekly', skip: [], notes: 'חוג' }]));
  rig.say(JOBS, EMPTY);
  rig.draw();
  rig.all().find((e) => e.props.onPress && wordsOf(e.props.children).includes('חוג')).props.onPress();
  rig.draw();
  const skip = he.diarySkipOne.replace('{date}', today);
  const go = rig.d.hold();
  rig.press(skip);
  ctx.mock.timers.tick(SAVE_WAIT_MS);
  assert.deepEqual(rig.alerts, [['', he.saveNoNet]]);
  assert.deepEqual([rig.button(skip).props.disabled, rig.button(he.diaryDelete).props.disabled], [true, true]);
  rig.button(he.diaryDelete).props.onPress();
  assert.deepEqual([rig.alerts.length, rig.d.writes.length], [1, 1]);
  go();
  await rig.answered();
  assert.equal(rig.all().find((e) => e.type === 'Modal').props.visible, false);
  rig.leave();
});

test('free hours: said once, the button off until it is saved', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const d = saves();
  const alerts = [];
  const Alert = { alert: (...a) => alerts.push(a) };
  const rig = mount((hooks) => loadLib('lib/FreeSlotSheet.tsx', {
    react: { __esModule: true, default: {}, ...hooks, useMemo: (f) => f() }, 'react-native': parts({ Alert }), 'react-native-safe-area-context': { useSafeAreaInsets: () => ({ bottom: 0 }) },
    'firebase/firestore': d.firestore, './firebase': signedIn, './HeaderButton': { __esModule: true, default: 'HeaderButton' }, './trNow': { isRtlNow: () => true }, './logError': { logError() {} }, './sendOrSay': sendOrSay(Alert),
    './LanguageContext': { T: 'T', useLanguage: () => ({ t: he }), useAppColors: () => colors }, './buttonStyles': { BTN: {} }, './freeSlots': freeSlots, './urgentRequest': urgentRequest,
  }).default, { visible: true, onClose() {}, uid: 'me', mine: null });
  const publish = he.freePublish.replace('{n}', '1');
  const go = d.hold();
  rig.press(publish);
  ctx.mock.timers.tick(SAVE_WAIT_MS);
  assert.deepEqual(alerts, [['', he.saveNoNet]]);
  assert.equal(rig.button('…').props.disabled, true);
  rig.button('…').props.onPress();
  assert.equal(d.writes.length, 1);
  go();
  await rig.answered();
  assert.equal(rig.button(publish).props.disabled, false);
  // Taking one off as well.
  rig.set({ mine: { freeSlots: [d.writes[0][2].freeSlots[0]] } });
  const back = d.hold();
  rig.press(he.freeDelete);
  alerts.at(-1)[2][1].onPress();
  rig.draw();
  ctx.mock.timers.tick(SAVE_WAIT_MS);
  assert.deepEqual([alerts.at(-1), rig.button(he.freeDelete).props.disabled, d.writes.length], [['', he.saveNoNet], true, 2]);
  back();
  await rig.answered();
  assert.equal(rig.button(he.freeDelete).props.disabled, false);
  rig.leave();
});

test('a report, the profile photo and the identity photo: each says that it waits, and ends as ever', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const [home, profile] = [read('app/home.tsx'), read('app/profile.tsx')];
  const until = '\n  };';
  const cases = [
    [home, 'const handleSendReport = async () => {', 'handleSendReport', [], 'setReportSending'],
    [profile, 'const handleSendReport = async () => {', 'handleSendReport', [], 'setReportSending'],
    [profile, 'const saveAvatar = async (', 'saveAvatar', ['file:x'], 'setUploading'],
    [profile, 'const saveIdPhoto = async (', 'saveIdPhoto', ['file:x'], 'setIdSending'],
  ];
  for (const [src, from, name, args, flag] of cases) {
    const d = saves();
    const alerts = [];
    const busy = [];
    const Alert = { alert: (...a) => alerts.push(a) };
    const lines = cut(src, from, until, name);
    const setters = Object.fromEntries((lines.match(/\bset(?!Doc\b)[A-Z]\w*/g) ?? []).map((k) => [k, k === flag ? (x) => busy.push(x) : () => {}]));
    const run = screenPart(lines, name, {
      ...setters, ...d.firestore, ...signedIn, ...sendOrSay(Alert), Alert, t: he, lang: 'he', uid: 'me', reportDesc: 'x', reportType: 'bug', reportTarget: '', bookings: [], userName: '', userPhone: '', idSending: false, LOCALE_MAP: {}, ADMIN_EMAIL: '',
      notify: async () => {}, logError: assert.fail, Linking: { openURL: async () => {} }, savePhotoDoc: async () => { await d.line; }, idPhotoRef: () => 'id', ImageManipulator: { manipulateAsync: async () => ({ base64: 'AA' }), SaveFormat: {} },
    });
    const go = d.hold();
    const sent = run(...args);
    for (let i = 0; i < 12; i++) await null;
    assert.deepEqual([busy, alerts], [[true], []], name);
    ctx.mock.timers.tick(SAVE_WAIT_MS);
    assert.deepEqual(alerts, [['', he.saveNoNet]], name);
    go();
    await sent;
    assert.deepEqual(busy, [true, false], name);
    assert.equal(alerts.some(([title]) => title === he.error), false, name);
  }
  assert.match(profile, /idSending \? \(\s*<ActivityIndicator/, 'the identity photo on its way is seen');
});

test('a regular cleaning called off, her hours kept: blocks that got no answer are taken back, and nothing is called off', async (ctx) => {
  ctx.mock.timers.enable({ apis: ['setTimeout'] });
  const src = cut(read('lib/SeriesUI.tsx'), 'export async function cancelSeriesVisits(', '\n}\n', 'the calling off').replace('export ', '');
  const run = (d, server, pushed) => screenPart(src, 'cancelSeriesVisits', {
    ...d.firestore, doc: (a, ...p) => (p.length ? { path: p.join('/'), id: p.at(-1) } : { path: `${a}/new`, id: 'new' }), ...within, db: {}, SAVE_WAIT_MS, DIARY_BLOCK_NAME: '-', newKey: () => 'k', logError() {}, notify: async (e) => { pushed.push(e); return server; }, calledOffBy: async () => false,
  })({ seriesId: 's1', visits: [{ id: 'v1', bookingDate: '2027-01-05', startTime: '10:00', hours: 3 }], all: false, keep: true, forCleaner: true, uid: 'me' });
  const settle = async () => { for (let i = 0; i < 20; i++) await null; };
  // The blocks themselves got no answer.
  let d = saves(); let pushed = [];
  d.hold();
  let out;
  run(d, { ok: true }, pushed).then((x) => { out = x; });
  await settle();
  assert.equal(out, undefined);
  ctx.mock.timers.tick(SAVE_WAIT_MS);
  await settle();
  assert.deepEqual([out, d.writes.map(([k]) => k), d.writes[1][1].path === d.writes[0][1].path, pushed], [false, ['set', 'delete'], true, []]);
  // The server called nothing off, and the taking back gets no answer either: not without end.
  d = saves(); pushed = []; out = undefined;
  const never = () => { d.hold(); return { ok: false }; };
  run(d, { get ok() { never(); return false; } }, pushed).then((x) => { out = x; });
  await settle();
  assert.deepEqual([out, d.writes.map(([k]) => k), pushed.length], [undefined, ['set', 'delete'], 1]);
  ctx.mock.timers.tick(SAVE_WAIT_MS);
  await settle();
  assert.equal(out, false);
});

test('the diary: a day says to a screen reader what its dots mean, with no money, and today says it is today', () => {
  const today = workDiary.todayYmd();
  const job = (id, startTime, status) => ({ id, cleanerId: 'me', clientUid: 'c1', clientName: 'אבי', status, bookingDate: today, startTime, hours: 2, total: 160, serviceType: 'חלונות' });
  const rig = diary();
  rig.say(BLOCKS, answer([{ id: 'd1', date: today, startTime: '16:00', hours: 3, repeat: 'once', clientName: '—' }]));
  rig.say(JOBS, answer([job('b1', '08:00', 'confirmed'), job('b2', '11:00', 'confirmed'), job('b3', '13:30', 'pending')]));
  const held = '2 עבודות, אחת ממתינה לאישורך, 3 שעות חסומות';
  const days = () => { rig.draw(); return rig.all().map((e) => e.props.accessibilityLabel).filter((x) => / \d+\.\d+(,|$)/.test(String(x))); };
  const pick = (words) => rig.all().find((e) => e.props.onPress && wordsOf(e) === words).props.onPress();
  const check = (labels, full) => {
    const now = labels.filter((x) => x.startsWith(`${he.diaryToday ?? 'היום'}, `));
    assert.equal(now.filter((x) => x.endsWith(`, ${held}`)).length, full, JSON.stringify(now));
    for (const x of labels.filter((l) => !now.includes(l))) assert.match(x, /^[^,₪]+ \d+\.\d+$/);
    for (const x of now) assert.doesNotMatch(x, /₪/);
    return now.length;
  };
  assert.equal(days().length, 7);
  assert.equal(check(days(), 1), 1);
  pick('שבוע');
  assert.equal(days().length, 14, 'the head and the column');
  assert.equal(check(days(), 1), 2, 'what it holds is on the column alone');
  pick('חודש');
  assert.equal(check(days(), 1), 1);
  rig.leave();
});
