// The chats of the app (24.12.2026): the messages screen, the chat window of the
// home screen, the booking's own chat on the waiting screen, and the two on the
// profile. What they share is run as it is on stand-in hooks (test/drawn.mjs), and
// the screens' own lines are cut out and drawn: which chat a push opens, what is
// read and when, a recording and a photo, the time under a message, a chat that
// did not load, and whose name stands over it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as listLoad from '../.tsbuild/listLoad.mjs';
import { bubbleTime } from '../.tsbuild/bubbleTime.mjs';
import { chatNameOf } from '../.tsbuild/chatName.mjs';
import { shapeChat } from '../.tsbuild/docShape.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as voiceFile from '../.tsbuild/voiceFile.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { elements, h, loadLib, mount, parts, screenPart, wordsOf } from './drawn.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SCREENS = ['app/messages.tsx', 'app/home.tsx', 'app/profile.tsx'];
const he = translations.he;
const trNow = (k) => he[k] ?? k;
const colors = new Proxy({}, { get: (_o, k) => String(k) });
const styles = () => new Proxy({}, { get: (_o, k) => ({ is: String(k) }) });
const react = (hooks) => ({ __esModule: true, default: {}, ...hooks });
const { LIST_WAIT_MS } = listLoad;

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
    onSnapshot: (path, options, next, error) => {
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
  p.to = (s) => { p.state = s; p.hear.forEach((fn) => fn(s)); };
  return p;
};
const signedIn = { auth: { currentUser: { uid: 'me' } }, db: {} };
const { hasNewFromThem } = loadLib('lib/ChatWaiting.tsx', {
  react: react({}), 'react-native': parts(), './LanguageContext': { T: 'T' }, './chatPending': {}, './trNow': { trNow },
});

/** lib/useChatMessages on screen: `chat.now` is what it gives. */
function chat(d, p, chatId = 'me_x', onMore) {
  const box = {};
  const rig = mount((hooks) => {
    const { useChatMessages } = loadLib('lib/useChatMessages.ts', {
      react: react(hooks), 'react-native': p, 'firebase/firestore': d.firestore, './firebase': signedIn,
      './ChatWaiting': { hasNewFromThem }, './listLoad': listLoad, './logError': { logError() {} },
    });
    return (props) => { box.now = useChatMessages(props.chatId, props.onMore); return null; };
  }, { chatId, onMore });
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

function bookingChat(props) {
  const home = read('app/home.tsx');
  const src = cut(home, 'function InlineBookingChat({', '\n}\n', 'the chat of the booking');
  const plays = [];
  const rig = mount((hooks) => screenPart(src, 'InlineBookingChat', {
    ...hooks, ...Object.fromEntries(['T', 'View', 'ScrollView', 'TouchableOpacity', 'Image', 'KeyboardAvoidingView', 'ActivityIndicator', 'ChatField', 'ChatIcon', 'ChatPlayIcon', 'ChatWaiting', 'ChatTime', 'IncomingText', 'ListNotLoaded', 'ChatPhotoViewer'].map((k) => [k, k])),
    useLanguage: () => ({ t: he, isRTL: true }), useStickToEnd: () => ({}), useVoicePlayer: (id) => ({ playingId: plays.at(-1) ?? null, play: (m, k) => plays.push(k), id }),
    trNow, trLang: () => 'he', isRtlNow: () => true, chatPreview: () => 'תמונה', chatImageUri: (m) => m.imageBase64, CHAT_BTN: {}, CHAT_FIELD_RADIUS: 1, CHAT_TIME_ON_COLOR: {}, TRANSLATE_LAST: 5,
  }), { open: true, chatId: 'me_x', messages: [], text: '', clientUid: 'me', accentColor: 'a', bgColor: 'b', borderColor: 'c', load: 'ready', onAgain() {}, ...props });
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
  rig.press('תמונה');
  assert.equal(rig.all_('ChatPhotoViewer')[0].props.uri, rows[1].imageBase64);
  assert.deepEqual(rig.all_('ChatTime').map((e) => e.props.at), ['a', 'b', 'c']);
});

test('the waiting screen: "not loaded", loading and empty are three different things', () => {
  let again = 0;
  const failed = bookingChat({ load: 'failed', onAgain: () => { again++; } });
  assert.equal(failed.says(he.chatEmptyHint), false);
  failed.all_('ListNotLoaded')[0].props.onAgain();
  assert.equal(again, 1);
  const waits = bookingChat({ load: 'wait' });
  assert.deepEqual([waits.says(he.chatEmptyHint), waits.all_('ActivityIndicator').length, waits.all_('ListNotLoaded').length], [false, 1, 0]);
  assert.equal(bookingChat({}).says(he.chatEmptyHint), true);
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

test('the chat window of the home screen: no greeting in the provider\'s name that she never wrote', () => {
  const home = read('app/home.tsx');
  const src = cut(home, 'function ChatModal({', '\n}\n', 'the chat window');
  const draw = (load) => mount((hooks) => screenPart(src, 'ChatModal', {
    ...hooks, ...Object.fromEntries(['T', 'View', 'Modal', 'StatusBar', 'ScrollView', 'TouchableOpacity', 'Image', 'KeyboardAvoidingView', 'ActivityIndicator', 'ChatField', 'ChatIcon', 'ChatPlayIcon', 'ChatWaiting', 'ChatTime', 'IncomingText', 'ListNotLoaded', 'ChatPhotoViewer', 'BitCard', 'NoteToast', 'HeaderButton'].map((k) => [k, k])),
    useLanguage: () => ({ t: he }), useAppColors: () => colors, createS: styles, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }), Keyboard: { addListener: () => ({ remove() {} }) }, Platform: { OS: 'ios' },
    auth: signedIn.auth, useStickToEnd: () => ({}), useVoicePlayer: () => ({ playingId: null, play() {} }), useHoldToRecord: () => ({ recording: false }), useChatMessages: () => ({ messages: [], load, again() {} }),
    setActiveChat() {}, onCloseChats: () => () => {}, trNow, isRtlNow: () => true,
  }), { cleaner: { uid: 'x', name: 'דנה' }, visible: true, onClose() {} });
  const empty = draw('ready');
  assert.ok(empty.says(he.chatEmptyHint));
  assert.equal(empty.all().some((e) => e.props.style?.some?.((s) => /^bubble/.test(s?.is))), false, 'no bubble');
  assert.equal(empty.texts().some((x) => x.includes(he.greetingPrefix || 'שלום')), false);
  assert.equal(draw('failed').all().filter((e) => e.type === 'ListNotLoaded').length, 1);
});

// ── The list of conversations, drawn ────────────────────────────────────────

const thread = (id, over = {}) => ({ id, participants: ['me', id], participantNames: { [id]: 'התמיכה של A&M Clean' }, lastMessage: 'שלום', lastMessageAt: '2026-12-20T10:00:00.000Z', unreadBy: [], deletedFor: [], ...over });

function list({ users = {}, params = {} } = {}) {
  const d = database(users);
  const src = cut(read('app/messages.tsx'), 'export default function MessagesScreen() {', '\n}\n', 'the screen').replace('export default ', '');
  const nav = { back: 0 };
  const p = { params };
  const names = loadLib('lib/chatNames.ts', { 'firebase/firestore': d.firestore, './firebase': signedIn, './chatName': loadLib('lib/chatName.ts', { './bookingSlot': bookingSlot }), './logError': { logError() {} } });
  const rig = mount((hooks) => screenPart(src, 'MessagesScreen', {
    ...hooks, ...d.firestore, ...names, ...signedIn,
    ...Object.fromEntries(['T', 'View', 'SafeAreaView', 'StatusBar', 'TouchableOpacity', 'ActivityIndicator', 'HeaderButton', 'ListNotLoaded', 'FlatList', 'InlineChatModal'].map((k) => [k, k])),
    useRouter: () => ({ canGoBack: () => true, back: () => { nav.back++; }, replace() {}, push() {}, dismissTo() {} }), useLocalSearchParams: () => p.params,
    useLanguage: () => ({ t: he, lang: 'he' }), useAppColors: () => colors, createS: styles, useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
    BackHandler: { addEventListener: () => ({ remove() {} }) }, listWatch: listLoad.listWatch, shapeChat, logError() {}, trNow, topInset: () => 0, TAB_BAR_CONTENT_HEIGHT: 0, UNREAD_GREEN: 'green', chatPreview: (x) => x,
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
  await rig.answered();
  const dot = (id) => rig.row(id).all.filter((e) => e.props.style?.is === 'convDot');
  assert.equal(dot('a').length, 1);
  assert.equal(dot('a')[0].props.accessibilityLabel, he.newMsgTitle);
  assert.equal(dot('b').length, 0);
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
  rig.row('a').all[0].props.onPress();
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
