// lib/chatTranslate: which messages are shown translated, and the device side
// of the notification server's /translate (the website runs the same file).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wantsTranslation, createTranslator, packTranslations, unpackTranslations, TRANSLATE_LAST } from '../.tsbuild/chatTranslate.mjs';

test('translated when written in another alphabet than the reader’s language', () => {
  assert.equal(wantsTranslation('Когда ты придёшь?', 'he'), true);
  assert.equal(wantsTranslation('מתי את מגיעה?', 'en'), true);
  assert.equal(wantsTranslation('מתי את מגיעה?', 'ar'), true);
  assert.equal(wantsTranslation('متى ستأتين؟', 'he'), true);
  assert.equal(wantsTranslation('आप कब आएंगे?', 'he'), true);
  assert.equal(wantsTranslation('See you tomorrow at 10', 'he'), true);
});

test('not when it is in the reader’s own alphabet, or too short to tell', () => {
  assert.equal(wantsTranslation('מתי את מגיעה?', 'he'), false);
  assert.equal(wantsTranslation('אני מגיעה ב-10, תשאירי את המפתח ב-lobby', 'he'), false, 'a Hebrew message with an English word');
  assert.equal(wantsTranslation('ok', 'he'), false);
  assert.equal(wantsTranslation('👍 10:30', 'he'), false);
  assert.equal(wantsTranslation('', 'he'), false);
  assert.equal(wantsTranslation(undefined, 'he'), false);
  assert.equal(wantsTranslation('Когда ты придёшь?', 'de'), false, 'a language the server does not translate into');
});

test('a whole answer of two letters is translated; a link does not make a line foreign', () => {
  for (const [text, lang] of [['לא', 'ru'], ['כן', 'en'], ['да', 'he'], ['لا', 'he'], ['हाँ', 'he'], ['नहीं', 'en'], ['Oui', 'he']]) {
    assert.equal(wantsTranslation(text, lang), true, text);
  }
  assert.equal(wantsTranslation('כאן https://waze.com/ul?ll=32.46,35.04&navigate=yes', 'he'), false);
  assert.equal(wantsTranslation('המייל שלי dana.levi@example.com', 'he'), false);
  assert.equal(wantsTranslation('הנה maps.app.goo.gl/AbCdEfGhIjKl', 'he'), false);
  assert.equal(wantsTranslation('https://waze.com/ul?ll=32.46,35.04', 'he'), false, 'nothing but a link');
  assert.equal(wantsTranslation('I am here https://waze.com/ul', 'he'), true);
  assert.equal(wantsTranslation('12 м', 'he'), false);
});

test('same-alphabet pairs are not guessed at', () => {
  assert.equal(wantsTranslation('À quelle heure venez-vous ?', 'en'), false);
  assert.equal(wantsTranslation('Коли ти прийдеш?', 'ru'), false);
  assert.equal(wantsTranslation('आप कब आएंगे?', 'hi'), false);
});

// Review 20.12.2026: counted by letters, one long Latin name outweighed a short
// Hebrew line, and the reader in English was never offered it.
test('names and brands in Latin letters do not make a line English', () => {
  for (const text of ['שלום Dana', 'היי Jessica', 'תודה Anna!', 'בוקר טוב Jennifer', 'שלחתי ב-PayBox', 'אפשר ב-WhatsApp?',
    'הסיסמה ל-WiFi: CleanHome24', 'מגיעה ל-Sheraton Hotel', 'אני ב-Dizengoff Center', 'לא ok', 'Привет Jessica', 'Я в Sheraton Hotel', 'شكرا Jennifer']) {
    assert.equal(wantsTranslation(text, 'en'), true, text);
  }
  assert.equal(wantsTranslation('היי Jessica', 'he'), false);
  assert.equal(wantsTranslation('Я приду к 10, הרצל 12 דירה 4', 'he'), true, 'a Russian line with a Hebrew address');
});

// Third review, 20.12.2026.
test('a door code or a Wi-Fi password in her own language is not English', () => {
  for (const text of ['סיסמת WiFi: Home2024Abc', 'הרשת Levi_5G הסיסמה Levi1234', 'קוד כניסה: A1B2C3', 'הקוד K4T9#', 'הסיסמה: abc123xyz']) {
    assert.equal(wantsTranslation(text, 'he'), false, text);
    assert.equal(wantsTranslation(text, 'en'), true, text);
  }
  assert.equal(wantsTranslation('Пароль от WiFi: Home2024Abc', 'ru'), false);
  for (const text of ['5pm ok?', 'At 5pm', 'Apt12B']) assert.equal(wantsTranslation(text, 'he'), true, text);
  // An hour and a floor are words, with a word of hers beside them too.
  for (const [text, lang] of [['3pm works, תודה', 'he'], ['5PM tomorrow כהן', 'he'], ['שלום, 2nd floor', 'he'], ['3pm works, спасибо', 'ru'], ['4th floor, شكرا', 'ar']]) {
    assert.equal(wantsTranslation(text, lang), true, text);
  }
  for (const text of ['הקוד 12th34', 'הקוד: 3pmX9 תודה']) assert.equal(wantsTranslation(text, 'he'), false, text);
});

test('one whole word she cannot read is enough: a street, a name on the bell', () => {
  for (const [text, lang] of [['The address is הרצל 12', 'en'], ['Ring the bell of משפחת כהן please', 'en'], ['Can you bring אקונומיקה and a mop?', 'en'],
    ['Фамилия на звонке כהן', 'ru'], ['दरवाज़े पर नाम כהן लिखा है', 'hi']]) {
    assert.equal(wantsTranslation(text, lang), true, text);
  }
});

test('a message of 4,000 letters without a space costs nothing to look at', () => {
  const t0 = performance.now();
  for (let i = 0; i < 50; i++) for (const c of ['א', 'a', 'я', '-']) wantsTranslation(c.repeat(4000), 'he');
  const ms = performance.now() - t0;
  assert.ok(ms < 400, `${Math.round(ms)} ms for 200`);
  assert.equal(wantsTranslation(`https://waze.com/${'x'.repeat(500)} Я приехала`, 'he'), true, 'words beside a long link still count');
});

const flush = () => new Promise((r) => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 8; i++) await flush(); };
const MIN = 60_000;

function memoryStore(initial = null) {
  const s = { value: initial, saves: 0 };
  return { s, store: { load: async () => s.value, save: async (v) => { s.value = v; s.saves += 1; } } };
}

/** A clock turned by hand: turn(ms) runs, in their order, the timers that fall due on the way. */
function handClock() {
  const c = { t: 1_000_000, timers: [] };
  c.clock = {
    now: () => c.t,
    later: (f, ms) => { const x = { at: c.t + ms, f }; c.timers.push(x); return () => { c.timers = c.timers.filter((y) => y !== x); }; },
  };
  c.turn = async (ms) => {
    const end = c.t + ms;
    for (;;) {
      await settle();
      const due = c.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      c.timers = c.timers.filter((x) => x !== due);
      c.t = Math.max(c.t, due.at);
      due.f();
    }
    c.t = end;
    await settle();
  };
  return c;
}

const good = (text) => ({ status: 200, data: { text } });
const BUSY = { status: 502, data: { error: 'busy' } };

/** A translator whose answers come from `answer(body)`; everything it asked is in `asked`. */
function setup(answer, { store } = {}) {
  const asked = [];
  const c = handClock();
  const tr = createTranslator(async (body) => { asked.push(body); return answer(body); }, store, c.clock);
  return { tr, c, asked, ids: () => asked.map((b) => b.messageId) };
}

test('on screen: asked for once per message and language, shown, and kept on the device', async () => {
  const { s, store } = memoryStore();
  const { tr, asked } = setup(() => good('When are you coming?'), { store });
  let told = 0;
  tr.subscribe(() => { told += 1; });
  assert.equal(tr.look('c1', 'm1', 'en'), null);
  tr.follow('c1', 'm1', 'en'); tr.follow('c1', 'm1', 'en');
  assert.equal(tr.state('c1', 'm1', 'en'), 'waiting');
  await settle();
  assert.equal(tr.look('c1', 'm1', 'en'), 'When are you coming?');
  assert.ok(told > 0, 'the row on screen is told');
  assert.deepEqual(asked, [{ chatId: 'c1', messageId: 'm1', lang: 'en' }], 'one request for two rows');
  assert.deepEqual(JSON.parse(s.value), { 'c1/m1:en': 'When are you coming?' });
  tr.follow('c1', 'm1', 'ru'); await settle();
  assert.equal(asked.length, 2, 'another language is another translation');
});

test('what the device kept is there before anything is asked; a damaged store starts empty', async () => {
  const a = setup(() => good('x'), { store: memoryStore(JSON.stringify({ 'c1/m1:he': 'מתי את מגיעה?' })).store });
  a.tr.follow('c1', 'm1', 'he'); await settle();
  assert.equal(a.tr.look('c1', 'm1', 'he'), 'מתי את מגיעה?');
  assert.equal(a.asked.length, 0);
  const b = setup(() => good('ok then'), { store: memoryStore('{not json').store });
  b.tr.follow('c1', 'm1', 'en'); await settle();
  assert.equal(b.tr.look('c1', 'm1', 'en'), 'ok then');
});

test('four at a time, the newest first, and never one whose row is gone', async () => {
  let open = 0; let most = 0;
  const { tr, ids } = setup(async (b) => { open += 1; most = Math.max(most, open); await flush(); open -= 1; return good(b.messageId); });
  const go = [];
  for (let i = 0; i < 20; i++) go.push(tr.follow('c1', `m${i}`, 'en'));
  go[5]();
  await settle(); await settle();
  assert.deepEqual(ids().slice(0, 4), ['m19', 'm18', 'm17', 'm16']);
  assert.equal(most, 4);
  assert.equal(ids().length, 19);
  assert.equal(ids().includes('m5'), false);
});

test('shown by two rows, it is wanted while one of them is there; letting go twice is once', async () => {
  const { tr, asked } = setup(() => good('x'));
  const a = tr.follow('c1', 'm1', 'en'); tr.follow('c1', 'm1', 'en');
  a(); a();
  await settle();
  assert.equal(asked.length, 1);
  const { tr: t2, asked: none } = setup(() => good('x'));
  t2.follow('c1', 'm1', 'en')();
  await settle();
  assert.equal(none.length, 0);
});

test('a dropped line or a server fault: again by itself, for as long as it is on screen', async () => {
  let n = 0;
  const { tr, c, asked } = setup(() => { n += 1; if (n === 1) throw new Error('offline'); return n < 5 ? BUSY : good('Thanks'); });
  const go = tr.follow('c1', 'm1', 'en');
  await settle(); assert.equal(asked.length, 1);
  await c.turn(4_000); assert.equal(asked.length, 2);
  assert.equal(tr.state('c1', 'm1', 'en'), 'waiting');
  await c.turn(20_000); assert.equal(asked.length, 3);
  assert.equal(tr.state('c1', 'm1', 'en'), 'failed', 'three faults: the reader is told, and may tap');
  await c.turn(60_000); assert.equal(asked.length, 4);
  await c.turn(5 * MIN); assert.equal(asked.length, 5);
  assert.equal(tr.look('c1', 'm1', 'en'), 'Thanks');
  go();
  const gone = setup(() => BUSY);
  gone.tr.follow('c1', 'm1', 'en'); await settle();
  gone.tr.forget(); await gone.c.turn(60 * MIN);
  assert.equal(gone.asked.length, 1, 'nothing on screen: nothing is asked again');
});

test('waiting out a fault does not hold a place from the others, and the line coming back ends the waits', async () => {
  let down = true;
  const { tr, c, ids } = setup((b) => (down ? BUSY : good(b.messageId)));
  for (let i = 0; i < 8; i++) tr.follow('c1', `m${i}`, 'en');
  await settle();
  assert.equal(ids().length, 8, 'four failed, and the other four were asked for at once');
  await c.turn(90_000);
  down = false;
  const before = ids().length;
  tr.follow('c1', 'new', 'en'); await settle();
  assert.equal(ids().length, before + 9, 'one got through: the eight that waited are asked for now');
  assert.equal(tr.look('c1', 'm0', 'en'), 'm0');
});

test('one message that always fails is not asked for again with every other', async () => {
  const { tr, ids } = setup((b) => (b.messageId === 'bad' ? BUSY : good('x')));
  tr.follow('c1', 'bad', 'en'); await settle();
  for (let i = 0; i < 20; i++) { tr.follow('c1', `m${i}`, 'en'); await settle(); }
  assert.ok(ids().filter((x) => x === 'bad').length <= 2, `${ids().filter((x) => x === 'bad').length}`);
});

test('a server that translates nothing is left alone for half an hour, and then it comes by itself', async () => {
  for (const off of [{ status: 503, data: { error: 'translation off' } }, { status: 404, data: { error: 'unknown route' } }]) {
    let answer = off;
    const { tr, c, asked } = setup(() => answer);
    tr.follow('c1', 'm1', 'en'); await settle();
    assert.equal(tr.state('c1', 'm1', 'en'), 'none');
    tr.follow('c1', 'm2', 'en'); await c.turn(29 * MIN);
    assert.equal(asked.length, 1);
    answer = good('back');
    await c.turn(2 * MIN);
    assert.equal(tr.look('c1', 'm1', 'en'), 'back', 'nobody touched the screen');
    assert.equal(tr.look('c1', 'm2', 'en'), 'back');
  }
});

test("the day's ceiling is a pause of an hour; Cloudflare's own 503 is one failed request", async () => {
  let answer = { status: 429, data: { error: 'too many translations today' } };
  const { tr, c, asked } = setup(() => answer);
  tr.follow('c1', 'm1', 'en'); await settle();
  await c.turn(59 * MIN); assert.equal(asked.length, 1);
  answer = good('next day');
  await c.turn(2 * MIN); assert.equal(tr.look('c1', 'm1', 'en'), 'next day');
  let n = 0;
  const b = setup(() => { n += 1; return n === 1 ? { status: 503, data: null } : good('hi'); });
  b.tr.follow('c1', 'm1', 'en'); await b.c.turn(5_000);
  assert.equal(b.tr.look('c1', 'm1', 'en'), 'hi');
});

test("the server's last word is not asked for again, unless the reader taps", async () => {
  for (const r of [{ status: 422, data: { error: 'not translated' } }, { status: 404, data: { error: 'no such message' } }, { status: 403, data: { error: 'not in this chat' } }, good('  ')]) {
    let answer = r;
    const { tr, c, asked } = setup(() => answer);
    const go = tr.follow('c1', 'm1', 'en'); await settle();
    assert.equal(tr.state('c1', 'm1', 'en'), 'none');
    go(); tr.follow('c1', 'm1', 'en');   // the chat closed and opened again
    await c.turn(60 * MIN);
    assert.equal(asked.length, 1);
    answer = good('now');
    tr.again('c1', 'm1', 'en'); await settle();
    assert.equal(tr.look('c1', 'm1', 'en'), 'now');
  }
});

test('a session being renewed and a yes still on its way are about the moment', async () => {
  for (const r of [{ status: 401, data: null }, { status: 403, data: { error: 'not agreed' } }]) {
    let n = 0;
    const { tr, c } = setup(() => { n += 1; return n === 1 ? r : good('fine'); });
    tr.follow('c1', 'm1', 'en'); await c.turn(4_000);
    assert.equal(tr.look('c1', 'm1', 'en'), 'fine');
  }
});

test('sign-out: an answer on its way is neither kept nor shown, and nothing waiting is sent', async () => {
  const { s, store } = memoryStore();
  const answers = [];
  const { tr, asked, c } = setup(() => new Promise((r) => { answers.push(() => r(good('secret'))); }), { store });
  for (let i = 1; i <= 6; i++) tr.follow('c1', `m${i}`, 'en');
  await settle();
  assert.equal(asked.length, 4);
  await tr.forget();
  answers.forEach((f) => f());
  await c.turn(60 * MIN);
  assert.equal(s.value, '{}');
  assert.equal(tr.look('c1', 'm6', 'en'), null);
  assert.equal(asked.length, 4);
});

test('sign-out while the store is still loading: what was there does not come back', async () => {
  let give;
  const saved = [];
  const { tr } = setup(() => good('new'), { store: { load: () => new Promise((r) => { give = r; }), save: async (v) => { saved.push(v); } } });
  const out = tr.forget();
  give(JSON.stringify({ 'c1/m1:en': 'old' }));
  await out; await settle();
  assert.equal(tr.look('c1', 'm1', 'en'), null);
  assert.equal(saved.at(-1), '{}');
  tr.follow('c2', 'm2', 'en'); await settle();
  assert.deepEqual(JSON.parse(saved.at(-1)), { 'c2/m2:en': 'new' }, 'the next account starts clean');
});

test('sign-out in the middle of a slow save: the empty one is last', async () => {
  const writes = [];
  let slow = true;
  const { tr } = setup(() => good('secret'), { store: {
    load: async () => null,
    save: async (v) => { if (slow) { slow = false; await new Promise((r) => setTimeout(r, 20)); } writes.push(v); },
  } });
  tr.follow('c1', 'm1', 'en'); await settle();
  await tr.forget();
  assert.equal(writes.at(-1), '{}');
});

test('many translations at once are few writes', async () => {
  const { s, store } = memoryStore();
  const slow = { load: store.load, save: async (v) => { await new Promise((r) => setTimeout(r, 5)); await store.save(v); } };
  const { tr } = setup((b) => good(b.messageId), { store: slow });
  for (let i = 0; i < 40; i++) tr.follow('c1', `m${i}`, 'en');
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(Object.keys(JSON.parse(s.value)).length, 40);
  assert.ok(s.saves < 20, `${s.saves}`);
});

test('whether there is translation at all: asked while somebody needs to know, until it is a yes', async () => {
  const yes = { status: 200, data: { on: true } };
  const a = setup(() => yes);
  assert.equal(a.tr.isOn(), false);
  const go = a.tr.needOn(); a.tr.needOn(); await settle();
  assert.equal(a.tr.isOn(), true);
  assert.deepEqual(a.asked, [{ check: true }]);
  go(); await a.c.turn(60 * MIN);
  assert.equal(a.asked.length, 1);
  let n = 0;
  const b = setup(() => { n += 1; if (n === 1) throw new Error('offline'); return yes; });
  b.tr.needOn(); await settle();
  assert.equal(b.tr.isOn(), false);
  await b.c.turn(5_000);
  assert.equal(b.tr.isOn(), true, 'asked again after a dropped line');
  let answer = { status: 503, data: { error: 'translation off' } };
  const d = setup(() => answer);
  d.tr.needOn(); await settle();
  assert.equal(d.tr.isOn(), false);
  answer = yes;
  await d.c.turn(31 * MIN);
  assert.equal(d.tr.isOn(), true, 'the key was set meanwhile');
});

test('never asks for a language the server does not translate into', async () => {
  const { tr, asked } = setup(() => good('x'));
  tr.follow('c1', 'm1', 'de'); await settle();
  assert.equal(asked.length, 0);
});

test('keeps the 800 last shown, not the 800 last translated', async () => {
  const { s, store } = memoryStore();
  const { tr, asked } = setup((b) => good(`t-${b.messageId}`), { store });
  // Eighteen chats of 45 messages, and after each the first one again.
  for (let chat = 0; chat < 18; chat++) {
    for (const at of chat ? [chat, 0] : [0]) {
      const go = [];
      for (let i = 0; i < 45; i++) go.push(tr.follow(`c${at}`, `m${i}`, 'en'));
      for (let i = 0; i < 12; i++) await settle();
      go.forEach((f) => f());
    }
  }
  assert.equal(asked.length, 18 * 45, 'the chat she keeps opening was never asked for twice');
  const kept = JSON.parse(s.value);
  assert.equal(Object.keys(kept).length, 800);
  assert.equal(kept['c0/m0:en'], 't-m0');
  await tr.forget();
  assert.equal(s.value, '{}');
});

test('what is kept stays under what Android reads back', () => {
  const m = new Map();
  for (let i = 0; i < 200; i++) m.set(`c1/m${i}:ru`, 'я'.repeat(4000));
  const raw = packTranslations(m);
  assert.ok(raw.length < 320_000, `${raw.length}`);
  assert.equal(unpackTranslations(raw).has('c1/m199:ru'), true);
  assert.equal(unpackTranslations(raw).has('c1/m0:ru'), false);
});

// Third review, 20.12.2026: what was trimmed was still on screen, so it was
// asked and paid for again, and that answer trimmed the next.
test('a conversation longer than what is kept is not paid for again', async () => {
  const old = Object.fromEntries(Array.from({ length: 800 }, (_, i) => [`c1/o${i}:en`, 'x']));
  const { s, store } = memoryStore(JSON.stringify(old));
  const { tr, c, ids } = setup((b) => good(`t-${b.messageId}`), { store });
  for (let i = 0; i < 800; i++) tr.follow('c1', `o${i}`, 'en');
  for (let i = 0; i < 3; i++) tr.follow('c1', `n${i}`, 'en');
  await settle(); await c.turn(60 * MIN);
  assert.deepEqual(ids().sort(), ['n0', 'n1', 'n2']);
  assert.equal(Object.keys(JSON.parse(s.value)).length, 800);
});

test('a chat of any length asks for its last messages only', () => {
  assert.equal(TRANSLATE_LAST, 40);
});
