// A chat message written with no reception, and the app closed before it left
// (31.12.2026): it was gone and nothing said so. lib/unsentChat.ts runs as it is, on
// a phone that is closed and opened again, and the windows are read for its use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadLib, mount } from './drawn.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

/** A phone and its server. `open()`: another run of the app; `chat()`: one chat window of that run. */
function phone() {
  const kept = {};
  const store = { getItem: async (k) => kept[k] ?? null, setItem: async (k, v) => { kept[k] = v; }, removeItem: async (k) => { delete kept[k]; } };
  const p = { me: 'me', docs: {}, wrote: [], online: true, errors: [], says: null, list: () => JSON.parse(kept.unsent_chat_texts ?? '[]').map((x) => x.text) };
  let n = 0;
  p.open = () => {
    const waiting = [];
    let hooks;
    const lib = loadLib('lib/unsentChat.ts', {
      react: new Proxy({ __esModule: true }, { get: (o, k) => (k === '__esModule' ? true : hooks[k]), has: () => true }),
      '@react-native-async-storage/async-storage': store, './logError': { logError: (w, e) => p.errors.push([w, e]) },
      './firebase': { db: {}, auth: { get currentUser() { return p.me ? { uid: p.me } : null; } } },
      'firebase/firestore': {
        collection: (_d, ...path) => path.join('/'), doc: (at, ...path) => (path.length ? { path: path.join('/'), id: path.at(-1) } : { path: `${at}/m${++n}`, id: `m${n}` }),
        // As Firestore on a phone: with no reception it waits in this run's memory, and is never refused for it.
        setDoc: (ref, data) => new Promise((yes, no) => {
          p.wrote.push([ref.path, data]);
          const go = () => { if (p.says) no(Object.assign(new Error('no'), { code: p.says })); else { p.docs[ref.path] = data; yes(); } };
          if (p.online) go(); else waiting.push(go);
        }),
        getDocFromServer: async (ref) => { if (!p.online) throw new Error('unavailable'); await p.slow; return { exists: () => ref.path in p.docs }; },
      },
    });
    return {
      send: (chatId, text) => lib.sendChatText(chatId, { text, fromUid: p.me, createdAt: 'now' }),
      back: () => { p.online = true; for (const go of waiting.splice(0)) go(); },
      /** The window of a chat: its line, and what is typed in it. */
      chat: (chatId, load = 'ready') => {
        const rig = mount((h) => (props) => {
          hooks = h;
          const [text, setText] = h.useState('');
          rig_.line = text; rig_.type = setText;
          lib.useUnsentText(props.chatId, props.load, text, setText);
          return null;
        }, { chatId, load });
        rig.type = (x) => { rig_.type(x); rig.draw(); };
        return Object.defineProperty(rig, 'line', { get: () => { rig.draw(); return rig_.line; } });
      },
    };
  };
  const rig_ = {};
  return p;
}
const settle = async () => { for (let i = 0; i < 40; i++) await null; await new Promise((r) => setTimeout(r)); };

test('sent with the app closed before the network came: its words stand in the line of that chat, once', async () => {
  const p = phone();
  let app = p.open();
  p.online = false;
  void app.send('me_x', 'אני מגיע ב-10');
  void app.send('me_x', 'יש חניה?');
  await settle();
  assert.deepEqual([p.wrote.length, p.list()], [2, ['אני מגיע ב-10', 'יש חניה?']]);
  // Closed and opened. No answer from the server yet: not a word, and nothing is forgotten.
  app = p.open();
  const chat = app.chat('me_x', 'wait');
  await settle();
  assert.equal(chat.line, '');
  chat.set({ load: 'failed' }); await settle();
  assert.deepEqual([chat.line, p.list().length], ['', 2]);
  p.online = true;
  chat.set({ load: 'ready' }); await settle();
  assert.equal(chat.line, 'אני מגיע ב-10\nיש חניה?', 'both, in their order');
  await settle();
  assert.deepEqual([p.list().length, p.wrote.length], [2, 2], 'nothing was sent by itself, and until he does they are kept');
  chat.type(''); await settle();
  assert.deepEqual([chat.line, p.list()], ['', []], 'once: sent, or erased');
  assert.deepEqual(p.errors, []);
});

test('one that did get there is not given back: answered, or found on the server', async () => {
  const p = phone();
  let app = p.open();
  await app.send('me_x', 'היי');
  await settle();
  assert.deepEqual([p.list(), p.wrote], [[], [['chats/me_x/messages/m1', { text: 'היי', fromUid: 'me', createdAt: 'now' }]]], 'the message is what the screen gave, and no more');
  // It left, and the app was closed before the answer came back.
  p.online = false;
  void app.send('me_x', 'תודה');
  await settle();
  p.docs['chats/me_x/messages/m2'] = {};
  p.online = true;
  app = p.open();
  const chat = app.chat('me_x');
  await settle();
  assert.deepEqual([chat.line, p.list()], ['', []]);
});

test('still waiting in this run: it goes with the network, and is not given back beside it', async () => {
  const p = phone();
  const app = p.open();
  p.online = false;
  void app.send('me_x', 'היי');
  const chat = app.chat('me_x');
  await settle();
  chat.set({ load: 'wait' }).set({ load: 'ready' }); await settle();
  assert.equal(chat.line, '');
  app.back(); await settle();
  assert.deepEqual([chat.line, p.list(), Object.keys(p.docs)], ['', [], ['chats/me_x/messages/m1']]);
});

test('never in another chat, nor in another account on the same phone', async () => {
  const p = phone();
  p.online = false;
  void p.open().send('me_x', 'לדנה');
  await settle();
  const app = p.open();
  p.online = true;
  // Another chat; and one turned into another while the server was asked.
  const chat = app.chat('me_y');
  await settle();
  assert.equal(chat.line, '');
  let go; p.slow = new Promise((yes) => { go = yes; });
  chat.set({ chatId: 'me_x' }); await settle();
  chat.set({ chatId: 'me_y' });
  go(); p.slow = undefined; await settle();
  assert.deepEqual([chat.line, p.list()], ['', ['לדנה']]);
  chat.leave();
  // Somebody else signs in, and even opens a chat of the same id.
  p.me = 'other';
  const theirs = app.chat('me_x');
  await settle();
  assert.deepEqual([theirs.line, p.list()], ['', ['לדנה']]);
  theirs.leave();
  p.me = 'me';
  const mine = app.chat('me_x');
  await settle();
  assert.deepEqual([mine.line, p.list()], ['לדנה', ['לדנה']]);
});

test('not over what is being written: it comes once the line is empty', async () => {
  const p = phone();
  p.online = false;
  void p.open().send('me_x', 'קודם');
  await settle();
  p.online = true;
  const app = p.open();
  let go; p.slow = new Promise((yes) => { go = yes; });
  const chat = app.chat('me_x');
  chat.type('חדש');
  go(); await settle();
  assert.deepEqual([chat.line, p.list()], ['חדש', ['קודם']]);
  chat.type(''); await settle();
  assert.deepEqual([chat.line, p.list()], ['קודם', ['קודם']]);
});

/** Two words of an earlier run, given back to the line of a chat just opened. */
async function givenBack() {
  const p = phone();
  p.online = false;
  const before = p.open();
  void before.send('me_x', 'אני מגיע ב-10'); void before.send('me_x', 'יש חניה?');
  await settle();
  p.online = true;
  const app = p.open();
  const chat = app.chat('me_x');
  await settle();
  assert.equal(chat.line, 'אני מגיע ב-10\nיש חניה?');
  return { p, app, chat };
}

test('given back and not sent: the chat closed on them has them again, as he left them', async () => {
  // Closed by leaving the screen, and in another run of the app too.
  for (const again of ['here', 'another run']) {
    const { p, app, chat } = await givenBack();
    chat.type('אני מגיע ב-11'); await settle();
    chat.leave(); await settle();
    assert.deepEqual(p.list(), ['אני מגיע ב-11'], 'they were gone with the window');
    const next = (again === 'here' ? app : p.open()).chat('me_x');
    await settle();
    assert.equal(next.line, 'אני מגיע ב-11', again);
    next.type(''); await settle();
    assert.deepEqual([next.line, p.list(), p.wrote.length, p.errors], ['', [], 2, []]);
  }
  // The phone closed the app with the words in the line: nothing ran on the way out.
  const { p } = await givenBack();
  const chat = p.open().chat('me_x');
  await settle();
  assert.equal(chat.line, 'אני מגיע ב-10\nיש חניה?');
});

test('a window that stays keeps its line, or is given it again, and what was sent there never comes back', async () => {
  // It closes with the words still in its line (chatId '' while closed), opens on them, and he sends.
  const kept = await givenBack();
  kept.chat.set({ chatId: '' }); await settle();
  kept.chat.set({ chatId: 'me_x' }); await settle();
  assert.equal(kept.chat.line, 'אני מגיע ב-10\nיש חניה?', 'not twice');
  kept.chat.type(''); await settle();
  await kept.app.send('me_x', 'אני מגיע ב-10\nיש חניה?'); await settle();
  kept.chat.set({ load: 'wait' }).set({ load: 'ready' }); await settle();
  assert.deepEqual([kept.chat.line, kept.p.list(), kept.p.wrote.length], ['', [], 3]);
  // Another chat in between took the line: given again with the first one, and the other chat never has it.
  const two = await givenBack();
  two.chat.set({ chatId: 'me_y' }); two.chat.type(''); await settle();
  assert.equal(two.chat.line, '');
  assert.equal(two.p.list().length, 1, 'erasing the line of another chat erases nothing of this one');
  two.chat.set({ chatId: 'me_x' }); await settle();
  assert.equal(two.chat.line, 'אני מגיע ב-10\nיש חניה?');
  // Closed, and its line emptied with the window.
  two.chat.set({ chatId: '' }); two.chat.type(''); await settle();
  two.chat.set({ chatId: 'me_x' }); await settle();
  assert.equal(two.chat.line, 'אני מגיע ב-10\nיש חניה?');
});

test('refused: the screen has the words and the reason, and they are not kept', async () => {
  const p = phone();
  const app = p.open();
  p.says = 'permission-denied';
  await assert.rejects(app.send('me_x', 'היי'), { code: 'permission-denied' });
  await settle();
  assert.deepEqual(p.list(), []);
});

test('every text goes through it, and every chat window that stays gives it back to its own line', () => {
  const uses = (f) => [...read(f).matchAll(/^\s*useUnsentText\((.*)\);$/gm)].map((m) => m[1]);
  assert.deepEqual(uses('app/messages.tsx'), ["visible ? chatId : '', load, text, setText"]);
  assert.deepEqual(uses('app/home.tsx'), ["visible ? chatId : '', load, text, setText"]);
  assert.deepEqual(uses('app/profile.tsx'), ['pendingChatId, pendingChat.load, pendingChatInput, setPendingChatInput', "chatOpen ? clientChatId : '', clientChat.load, chatInput, setChatInput"]);
  for (const [f, n] of [['app/messages.tsx', 1], ['app/home.tsx', 2], ['app/profile.tsx', 2]]) {
    const src = read(f);
    assert.equal(src.split('await sendChatText(chatId, {').length - 1, n, f);
    // A text written the plain way is one that can be lost.
    assert.doesNotMatch(src, /'messages'\), \{\s*text:/, f);
  }
});
