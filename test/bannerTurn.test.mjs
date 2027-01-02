// How long a cleaning that is over stays on the client's banner (Ofek, 2.1.2027). What is
// expected here is his words: "do not hide the banner as the cleaning ends. Let the client still
// pay and rate through it the first time he comes in after it, and then move to the next cleaning",
// "if he first comes in only the day after, he still sees it once — yes, and it changes after a
// little to the next"; and the same day, of how long: "after an hour and not 2 minutes", or none
// when nothing is ahead. At once when both are done; it waits for whoever is in
// the middle of paying or rating, or went to Bit; what was left is in the history.
// lib/bannerTurn is the same file on the website.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as jobBanner from '../.tsbuild/jobBanner.mjs';
import { loadLib } from './drawn.mjs';
import { miniReact } from './miniReact.mjs';

const il = (hhmm, day = '2028-01-05') => Date.parse(`${day}T${hhmm}:00+02:00`);
const NEXT = '2028-01-06';
const job = (o = {}) => ({ id: 'b1', cleanerId: 'c1', cleanerName: 'דנה', clientUid: 'u1', status: 'confirmed', bookingDate: '2028-01-05', startTime: '09:00', hours: 3, total: 240, payment: 'bit', ...o });
const AFTERNOON = job({ id: 'b2', startTime: '16:00' });
const LATER = job({ id: 'b3', bookingDate: '2028-01-09' });
const MIN = 60_000, HOUR = 60 * MIN;

/** One client with one device: its clock, its timers, and what it keeps. */
function device(at, kept = new Map()) {
  let now = at;
  const timers = new Map();
  let n = 0;
  const clock = {
    setTimeout: (fn, ms) => { timers.set(++n, { fn, at: now + ms }); return n; },
    clearTimeout: (id) => { timers.delete(id); },
  };
  const store = { reads: 0, read: async (who) => { store.reads += 1; return kept.get(who) ?? null; }, write: async (who, text) => { kept.set(who, text); } };
  /** The app opened anew: nothing of the last time but what was kept. */
  const open = async (bookings, more = {}) => {
    const R = miniReact();
    const state = { who: 'u1', bookings, inFront: true, busy: false, ...more };
    const real = { st: globalThis.setTimeout, ct: globalThis.clearTimeout, now: Date.now };
    const inside = async (fn) => {
      Object.assign(globalThis, { setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout }); Date.now = () => now;
      try { return await fn(); } finally { Object.assign(globalThis, { setTimeout: real.st, clearTimeout: real.ct }); Date.now = real.now; }
    };
    const { useBannerTurn } = loadLib('lib/bannerTurn.ts', { react: R.hooks, './jobBanner': jobBanner });
    let minute = now;
    const draw = () => inside(async () => {
      for (;;) {
        const shown = R.flush(() => useBannerTurn({ ...state, now: new Date(minute), store }));
        for (let i = 0; i < 5; i++) await null;
        if (!R.dirty) return shown;
      }
    });
    const look = async () => { const j = await draw(); return j ? j.b.id : null; };
    const api = {
      look,
      set: async (o) => { Object.assign(state, o); return look(); },
      /** Time goes by on the screen: each minute the home screen draws again, and what is due goes off. */
      wait: async (ms) => {
        const until = now + ms;
        for (;;) {
          const due = [...timers].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
          const tick = (Math.floor(now / MIN) + 1) * MIN;
          if (due && due[1].at <= tick) { now = Math.max(now, due[1].at); timers.delete(due[0]); await inside(async () => due[1].fn()); await draw(); continue; }
          if (tick > until) break;
          now = tick; minute = now; await draw();
        }
        now = until;
        return look();
      },
      /** Away from it: the timers of a phone in a pocket do not run. */
      away: async (ms) => { await api.set({ inFront: false }); now += ms; minute = now; return api.set({ inFront: true }); },
      close: () => { R.leave(); timers.clear(); },
    };
    await draw();
    return api;
  };
  return { open, store, kept, pass: (ms) => { now += ms; }, to: (t) => { now = t; } };
}

test('over at twelve, the next at four: his first time in shows the one that is over, and after an hour the next', async () => {
  const d = device(il('13:00'));
  const app = await d.open([job(), AFTERNOON, LATER]);
  assert.equal(await app.look(), 'b1');
  assert.equal(await app.wait(2 * MIN + 1), 'b1', 'not after two minutes');
  assert.equal(await app.wait(57 * MIN), 'b1');
  assert.equal(await app.wait(MIN), 'b2', 'an hour');
  app.close();
  // And it does not come back: today, tomorrow, closed by her meanwhile.
  for (const t of [il('14:10'), il('15:00'), il('09:00', NEXT)]) {
    d.to(t);
    const again = await d.open([job({ status: 'done', finishedAt: new Date(t - MIN).toISOString() }), LATER]);
    assert.equal(await again.look(), 'b3', new Date(t).toISOString());
    again.close();
  }
});

test('he looks and leaves: within the hour it is still there, after it the next one', async () => {
  const d = device(il('13:00'));
  let app = await d.open([job(), AFTERNOON]);
  assert.equal(await app.wait(5_000), 'b1');
  assert.equal(await app.away(30 * MIN), 'b1', 'half an hour later');
  assert.equal(await app.away(31 * MIN), 'b2', 'the app was left open');
  const e = device(il('13:00'));
  app = await e.open([job(), AFTERNOON]);
  await app.wait(5_000); app.close(); e.pass(30 * MIN);
  app = await e.open([job(), AFTERNOON]);
  assert.equal(await app.wait(5_000), 'b1', 'half an hour later, the app was closed'); app.close(); e.pass(30 * MIN);
  app = await e.open([job(), AFTERNOON]);
  assert.equal(await app.look(), 'b2', 'the app was closed');
});

test('he first comes in the day after, or a week after: once, and then the next; with none, nothing', async () => {
  for (const day of [NEXT, '2028-01-08']) for (const [list, then] of [[[job(), LATER], 'b3'], [[job()], null]]) {
    const d = device(il('10:00', day));
    const app = await d.open(list);
    assert.equal(await app.look(), 'b1', day);
    assert.equal(await app.wait(HOUR + 1), then, day);
  }
});

test('paid and rated: at once the next one', async () => {
  const app = await device(il('13:00')).open([job(), AFTERNOON]);
  assert.equal(await app.look(), 'b1');
  assert.equal(await app.set({ bookings: [job({ clientPaidAt: 'x', clientPaidAmount: 240 }), AFTERNOON] }), 'b1', 'the rating is still to be given');
  assert.equal(await app.set({ bookings: [job({ clientPaidAt: 'x', clientPaidAmount: 240, cleanerRating: 5 }), AFTERNOON] }), 'b2');
});

test('in the middle of paying or rating it waits for him, and then he has an hour', async () => {
  const app = await device(il('13:00')).open([job(), AFTERNOON]);
  await app.wait(MIN);
  assert.equal(await app.set({ busy: true }), 'b1');
  assert.equal(await app.wait(10 * MIN), 'b1', 'the window is open');
  assert.equal(await app.away(20 * MIN), 'b1', 'in Bit, and back');
  assert.equal(await app.set({ busy: false }), 'b1');
  assert.equal(await app.wait(59 * MIN), 'b1');
  assert.equal(await app.wait(MIN + 1), 'b2');
});

test('he went to Bit and the phone closed the app behind it: as he is back it is there, for an hour', async () => {
  const d = device(il('13:00'));
  let app = await d.open([job(), AFTERNOON]);
  await app.set({ busy: true });
  app.close(); d.pass(40 * MIN);
  app = await d.open([job(), AFTERNOON]);
  assert.equal(await app.look(), 'b1');
  assert.equal(await app.wait(HOUR + 1), 'b2');
});

test('it ends before his eyes: that is not yet his first time in after it', async () => {
  const d = device(il('11:58'));
  const app = await d.open([job({ status: 'active' }), LATER]);
  assert.equal(await app.look(), 'b1');
  assert.equal(await app.wait(10 * MIN), 'b1', 'it is not hidden as it ends, nor after');
  assert.equal(await app.away(60 * MIN), 'b1', 'his first time in after it');
  assert.equal(await app.wait(HOUR + 1), 'b3');
  // He paid there and then: that was his turn with it.
  const e = await device(il('11:58')).open([job({ status: 'active' }), LATER]);
  await e.wait(5 * MIN); await e.set({ busy: true }); await e.set({ busy: false });
  assert.equal(await e.wait(HOUR + 1), 'b3');
});

test('a tab behind another, or another screen over home: no time goes by before he has seen it', async () => {
  const app = await device(il('13:00')).open([job(), AFTERNOON], { inFront: false });
  await app.wait(20 * MIN);
  assert.equal(await app.set({ inFront: true }), 'b1');
  assert.equal(await app.wait(59 * MIN), 'b1');
  assert.equal(await app.wait(MIN + 1), 'b2');
});

test('the one of four o\'clock has a first time of its own; while it goes on, it is the one', async () => {
  const d = device(il('13:00'));
  let app = await d.open([job(), AFTERNOON, LATER]);
  await app.wait(HOUR + MIN); app.close();
  d.to(il('17:00'));
  app = await d.open([job(), job({ ...AFTERNOON, status: 'active' }), LATER]);
  assert.equal(await app.wait(10 * MIN), 'b2');
  app.close(); d.to(il('20:00'));
  app = await d.open([job(), job({ ...AFTERNOON, status: 'done' }), LATER]);
  assert.equal(await app.look(), 'b2');
  assert.equal(await app.wait(HOUR + 1), 'b3', 'and not the one of the morning again');
  // He had not come in since the morning: the last one alone, and then what is ahead.
  app = await device(il('20:00')).open([job(), job({ ...AFTERNOON, status: 'done' }), LATER]);
  assert.equal(await app.look(), 'b2');
  assert.equal(await app.wait(HOUR + 1), 'b3');
});

test('each account on a device by itself; what was kept is broken, or cannot be kept; the clock moved back', async () => {
  const d = device(il('13:00'));
  let app = await d.open([job(), AFTERNOON]);
  await app.wait(HOUR + MIN);
  assert.equal(await app.set({ who: 'u2' }), 'b1', 'another account');
  assert.equal(await app.set({ who: 'u1' }), 'b2');
  assert.deepEqual([...d.kept.keys()].sort(), ['u1', 'u2']);
  for (const raw of ['', '{', '[]', 'null', '7', '{"b1:3":"x"}', '{"b1:3":-5}', '{"b1:3":null}']) {
    app = await device(il('13:00'), new Map([['u1', raw]])).open([job(), AFTERNOON]);
    assert.equal(await app.look(), 'b1', raw);
  }
  const broken = device(il('13:00'));
  broken.store.read = async () => { throw new Error('no storage'); };
  broken.store.write = async () => { throw new Error('full'); };
  app = await broken.open([job(), AFTERNOON]);
  assert.equal(await app.look(), 'b1');
  assert.equal(await app.wait(HOUR + 1), 'b2');
  app = await device(il('13:00'), new Map([['u1', JSON.stringify({ 'b1:3': il('18:00') })]])).open([job(), AFTERNOON]);
  assert.equal(await app.wait(1), 'b2', 'a turn that began "later": it had one');
});

test('what is kept does not grow: the last forty', async () => {
  const many = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`old${i}`, 0]));
  const d = device(il('13:00'), new Map([['u1', JSON.stringify(many)]]));
  const app = await d.open([job(), AFTERNOON]);
  await app.wait(HOUR + MIN);
  const kept = Object.entries(JSON.parse(d.kept.get('u1')));
  assert.equal(kept.length, 40);
  assert.deepEqual(kept.at(-1), ['b1:3', 0]);
});

test('over by its booked hours and then it went on: it ends again, and he sees it after that', async () => {
  // He looked just past twelve and it had its turn. Then she asked for one more hour and he approved; or only then began.
  for (const [was, later, back] of [
    [{ status: 'active', startedAt: 'x' }, { status: 'done', startedAt: 'x', hours: 4, finishedAt: new Date(il('13:00')).toISOString() }, '13:30'],
    [{}, { status: 'done', startedAt: 'x', finishedAt: new Date(il('15:00')).toISOString() }, '15:10'],
  ]) for (const closed of [true, false]) {
    const d = device(il('12:01'));
    let app = await d.open([job(was), LATER]);
    assert.equal(await app.look(), 'b1');
    assert.equal(await app.wait(HOUR + 1), 'b3', 'its turn');
    if (closed) { app.close(); d.to(il(back)); app = await d.open([job(later), LATER]); }
    else { await app.away(il(back) - il('13:02')); await app.set({ bookings: [job(later), LATER] }); }
    assert.equal(await app.look(), 'b1', `${back} ${closed}`);
    assert.equal(await app.wait(HOUR + 1), 'b3');
    app.close();
  }
});

test('a moment on the home screen, before the chat of a push opens over it, is not his first time in', async () => {
  const app = await device(il('13:00')).open([job(), LATER]);
  await app.wait(1_500);
  assert.equal(await app.away(5 * MIN), 'b1', 'back: it is there');
  assert.equal(await app.wait(59 * MIN), 'b1');
  assert.equal(await app.wait(MIN + 1), 'b3', 'an hour from now');
});

test('what was on the screen until the news came is not "it ended before his eyes"', async () => {
  // He comes back, and for a second the saved copy still says that she is at it.
  const app = await device(il('11:40')).open([job({ status: 'active', startedAt: 'x' }), LATER]);
  await app.wait(1_000);
  await app.set({ bookings: [job({ status: 'done', startedAt: 'x', finishedAt: new Date(il('11:30')).toISOString() }), LATER] });
  assert.equal(await app.wait(59 * MIN), 'b1');
  assert.equal(await app.wait(MIN + 1), 'b3');
});

test('a device that never answers what it kept: the next cleaning is there all the same', async () => {
  const d = device(il('13:00'));
  d.store.read = () => new Promise(() => {});
  const app = await d.open([LATER]);
  assert.equal(await app.look(), null, 'not known yet');
  assert.equal(await app.wait(1_000), 'b3');
});
