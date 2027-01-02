/**
 * "שינוי מועד" on a one-off booking, as the app draws it (Ofek, 23.12.2026):
 * the button or the waiting request on every active card (lib/SeriesUI
 * OneOffMove, app/profile.tsx), and the day-before reminder that has to follow
 * a move (lib/dayBeforeReminder, app/_layout.tsx, lib/calendarTask).
 *
 * Which booking qualifies is the shared rule's (test/rescheduleOneOff.test.mjs)
 * and what a move writes is the server's (the website's test/notify.test.mjs).
 * Here the screen's own code runs: lib/SeriesUI is compiled as it is and drawn
 * by the small renderer below, its buttons pressed, the server's answers given
 * to it. The reminder runs through expo-notifications' own scheduling code,
 * over a phone made of a Map.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';
import * as rescheduleOneOff from '../.tsbuild/rescheduleOneOff.mjs';
import * as reschedulePick from '../.tsbuild/reschedulePick.mjs';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as urgentRequest from '../.tsbuild/urgentRequest.mjs';
import * as recurringSeries from '../.tsbuild/recurringSeries.mjs';
import * as cleanerTraits from '../.tsbuild/cleanerTraits.mjs';
import * as bookingAmount from '../.tsbuild/bookingAmount.mjs';
import * as workDiary from '../.tsbuild/workDiary.mjs';
import * as addressText from '../.tsbuild/addressText.mjs';
import * as calendarPush from '../.tsbuild/calendarPush.mjs';
import { delivered } from './calendarPhone.mjs';
import * as trNowMod from '../.tsbuild/trNow.mjs';
import * as withinMod from '../.tsbuild/within.mjs';
import { SAVE_WAIT_MS } from '../.tsbuild/statusChange.mjs';
import translations from '../.tsbuild/translations.mjs';
import { PHONE, wide } from './drawn.mjs';

const { trNow, setTrLang } = trNowMod;
const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const crossRepo = { skip: fs.existsSync(path.join(SITE, 'package.json')) ? false : `website repo not found at ${SITE}` };
const read = (rel) => fs.readFileSync(path.join(APP, rel), 'utf8');
const site = (rel) => fs.readFileSync(path.join(SITE, rel), 'utf8');
const noComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// ── Running a source file as it is ──────────────────────────────────────────

const clock = { now: 0 };
class TestDate extends Date {
  constructor(...a) { if (a.length) super(...a); else super(clock.now); }
  static now() { return clock.now; }
}
/** The file's exports, its imports answered from `mods`. */
function load(rel, mods) {
  const js = ts.transpileModule(read(rel), { fileName: rel, compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true,
  } }).outputText;
  const module = { exports: {} };
  const require = (name) => { assert.ok(name in mods, `${rel} imports ${name}: not given`); return mods[name]; };
  new Function('require', 'module', 'exports', 'Date', js)(require, module, module.exports, TestDate);
  return module.exports;
}
const settled = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };

/** Function components drawn to a tree of host elements, with the hooks this file uses. */
function renderer() {
  const cells = new Map();
  let at = ''; let i = 0; let dirty = false; let seen = new Set(); let effects = [];
  const cell = (init) => { const l = cells.get(at); const k = i; i += 1; if (!(k in l)) l[k] = init(); return l[k]; };
  const changed = (c, deps) => !c.deps || !deps || deps.length !== c.deps.length || deps.some((d, k) => !Object.is(d, c.deps[k]));
  const useMemo = (f, deps) => { const c = cell(() => ({})); if (changed(c, deps)) { c.v = f(); c.deps = deps; } return c.v; };
  const hooks = {
    useState: (init) => {
      const c = cell(() => ({ v: typeof init === 'function' ? init() : init }));
      c.set ??= (n) => { const v = typeof n === 'function' ? n(c.v) : n; if (!Object.is(v, c.v)) { c.v = v; dirty = true; } };
      return [c.v, c.set];
    },
    useMemo, useCallback: (f, deps) => useMemo(() => f, deps),
    useRef: (v) => cell(() => ({ current: v })),
    useEffect: (f, deps) => { const c = cell(() => ({})); if (changed(c, deps)) { c.deps = deps; effects.push(() => { c.off?.(); c.off = f(); }); } },
  };
  const Fragment = Symbol('Fragment');
  const createElement = (type, props, ...children) => ({ type, props: { ...props, children: children.length > 1 ? children : children[0] } });
  const draw = (n, where) => {
    if (n === null || n === undefined || typeof n === 'boolean') return [];
    if (typeof n === 'string' || typeof n === 'number') return [String(n)];
    if (Array.isArray(n)) return n.flatMap((c, k) => draw(c, `${where}/${c?.props?.key ?? k}`));
    if (n.type === Fragment) return draw(n.props.children, where);
    if (typeof n.type !== 'function') return [{ type: n.type, props: n.props, children: draw(n.props.children, `${where}/c`) }];
    const me = `${where}:${n.type.name}`;
    seen.add(me);
    if (!cells.has(me)) cells.set(me, []);
    let out; let rounds = 0;
    // A state set while drawing draws the component again at once, as React does.
    do { dirty = false; at = me; i = 0; out = n.type(n.props); rounds += 1; assert.ok(rounds < 20, 'draws for ever'); } while (dirty);
    return draw(out, me);
  };
  const mount = (el) => {
    let tree = [];
    const paint = () => {
      let rounds = 0;
      do {
        seen = new Set(); effects = [];
        tree = draw(el, '');
        // Off the screen: its state is gone with it.
        for (const [k, l] of cells) if (!seen.has(k)) { for (const c of l) c.off?.(); cells.delete(k); }
        dirty = false;
        for (const run of effects) run();
        rounds += 1; assert.ok(rounds < 50, 'paints for ever');
      } while (dirty);
      return tree;
    };
    paint();
    return { paint, set: (next) => { el = next; return paint(); }, tree: () => tree };
  };
  return { react: { __esModule: true, default: { createElement, Fragment }, ...hooks }, createElement, mount };
}

const all = (tree, is) => tree.flatMap((n) => (typeof n === 'string' ? [] : [...(is(n) ? [n] : []), ...all(n.children, is)]));
const words = (tree) => tree.flatMap((n) => (typeof n === 'string' ? [n] : words(n.children)));
const said = (tree) => words(tree).join(' | ');
const buttons = (tree) => all(tree, (n) => n.type === 'TouchableOpacity' || n.props.accessibilityRole === 'button');
const labels = (tree) => buttons(tree).map((n) => words(n.children).join(' '));
const button = (tree, label) => buttons(tree).find((n) => words(n.children).join(' ') === label);
const sheets = (tree) => all(tree, (n) => n.type === 'Modal');

// ── The card's row ──────────────────────────────────────────────────────────

const NOW = new Date(2026, 11, 23, 12, 0).getTime();
const STYLES = { blue: '#1B6FC2', white: '#fff', textDark: '#111', textSub: '#555', blueLight: '#EAF3FD', blueBorder: '#BBD6F2', blueMid: '#88f' };
const booking = (over = {}) => ({
  id: 'b1', status: 'confirmed', cleanerId: 'cleaner1', clientUid: 'client1', cleanerName: 'דנה', clientName: 'יואב',
  recurring: 'once', bookingDate: '2026-12-30', startTime: '10:00', hours: 2, ...over,
});
const request = (over = {}) => ({ key: 'q1', by: 'client', scope: 'one', date: '2026-12-31', time: '14:00', oldDate: '2026-12-30', oldTime: '10:00', ...over });

/** One card's row on one phone. `answers`: what the server says, in order. */
function card(b, forCleaner, { answers = [], busySlots = [], hers = { availabilitySet: false }, pick = 'OneOffMove', props = {}, blocked = false } = {}) {
  clock.now = NOW;
  setTrLang('he');
  const sent = []; const alerts = []; const asked = []; const lines = [];
  const r = renderer();
  const ui = load('lib/SeriesUI.tsx', {
    react: r.react,
    'react-native': {
      ActivityIndicator: 'ActivityIndicator', Modal: 'Modal', ScrollView: 'ScrollView', TouchableOpacity: 'TouchableOpacity', View: 'View',
      Linking: { openURL: async (u) => { asked.push(u); } },
      Alert: { alert: (title, text) => alerts.push(text) }, useWindowDimensions: () => PHONE,
    },
    './wide': wide,
    '@expo/vector-icons': { MaterialIcons: 'Icon' },
    'firebase/firestore': {
      doc: (_db, ...p) => p.join('/'),
      getDoc: async (ref) => { asked.push(ref); return { data: () => ({ busySlots, pendingSlots: [], ...hers }) }; },
    },
    './firebase': { db: {} },
    './LanguageContext': { T: 'T', useAppColors: () => STYLES },
    './trNow': trNowMod,
    './translations': { __esModule: true, default: translations },
    './logError': { logError: (where, err) => { throw err; } },
    './notify': { notify: async (p) => { sent.push(p); return answers.shift() ?? { ok: true, status: 200 }; } },
    './buttonStyles': load('lib/buttonStyles.ts', {}),
    './workDiary': workDiary, './recurringSeries': recurringSeries, './cleanerTraits': cleanerTraits,
    './reschedulePick': reschedulePick, './rescheduleOneOff': rescheduleOneOff, './bookingSlot': bookingSlot, './urgentRequest': urgentRequest, './bookingAmount': bookingAmount,
    './tellApproved': { tellOffered: async (b, ...a) => { lines.push(['offered', b.id, ...a]); }, tellApproved: async (b) => { lines.push(['approved', b.id, b.bookingDate, b.startTime]); } },
    './useNow': { useNow: () => clock.now }, './useBlocked': { useBlocked: () => blocked }, './within': withinMod, './statusChange': { SAVE_WAIT_MS },
  });
  const el = (bk) => r.createElement(ui[pick], pick === 'OneOffMove' ? { b: bk, forCleaner } : { visits: [bk], forCleaner, name: 'דנה', onClose() {}, ...props });
  const m = r.mount(el(b));
  return {
    sent, alerts, asked, lines, tree: m.tree, paint: m.paint,
    now: (bk) => m.set(el(bk)),
    async press(label) {
      const hit = button(m.tree(), label);
      assert.ok(hit, `no button "${label}" among: ${labels(m.tree()).join(' / ')}`);
      assert.notEqual(hit.props.disabled, true, `"${label}" is disabled`);
      hit.props.onPress();
      m.paint(); await settled(); m.paint();
    },
    /** What stands in "new day" or "new hour". */
    field: (k) => all(m.tree(), (n) => String(n.props.accessibilityLabel ?? '').startsWith(`${RS(k)}: `))[0].props.accessibilityLabel.split(': ')[1],
    /** Opens that list and presses the row that ends so. */
    pick(k, row) {
      all(m.tree(), (n) => String(n.props.accessibilityLabel ?? '').startsWith(`${RS(k)}: `))[0].props.onPress();
      m.paint();
      const hit = buttons(m.tree()).find((n) => words(n.children)[0]?.endsWith(row));
      assert.ok(hit && hit.props.disabled !== true, `no free row "${row}"`);
      hit.props.onPress();
      m.paint();
    },
    canSend: (name) => button(m.tree(), RS('rsSendFor', { name })).props.disabled !== true,
  };
}
const RS = (k, vars) => translations.he[k] && trNow(k, vars);

test('the button is on both sides’ card, and only on a booking whose time may be changed', () => {
  for (const forCleaner of [false, true]) {
    const c = card(booking(), forCleaner);
    assert.deepEqual(labels(c.tree()), [RS('rsBtn')]);
    assert.deepEqual(words(c.tree()), ['שינוי מועד'], 'a button and nothing else: no box, no heading');
    // The series strip's own small blue button.
    const { style } = button(c.tree(), RS('rsBtn')).props;
    assert.equal(style.backgroundColor, STYLES.blue);
    assert.equal(style.minHeight, 40);
    assert.equal(style.borderRadius, 12);
    // The client's card opens the booking when tapped: the row takes its own touches.
    assert.equal(c.tree()[0].props.onStartShouldSetResponder(), true);
    const none = [
      ...(forCleaner ? [] : [{ status: 'pending' }]), { status: 'onway' }, { status: 'active' }, { status: 'done' }, { status: 'cancelled' },
      { cleanerId: '', open: true, status: 'pending' }, { recurring: 'weekly' }, { seriesId: 'h1', recurring: 'weekly' },
      { extRequest: { hours: 1 } }, { bookingDate: '2026-12-22' },
    ];
    for (const over of none) assert.deepEqual(card(booking(over), forCleaner).tree(), [], JSON.stringify(over));
    // An account the management blocked: the server refuses it both the asking and the answer.
    for (const over of [{}, { reschedule: request() }]) assert.deepEqual(card(booking(over), forCleaner, { blocked: true }).tree(), [], 'blocked');
  }
});

test('the sheet: her hours are read, no "only this visit / from now on", and what is sent is this booking alone', async () => {
  // 10:00 is its own; 07:00–09:00 of that day is another job of hers.
  const c = card(booking(), false, { busySlots: [{ date: '2026-12-30', s: 420, e: 540 }, { date: '2026-12-30', s: 600, e: 720 }] });
  await c.press(RS('rsBtn'));
  assert.equal(sheets(c.tree()).length, 1);
  assert.deepEqual(c.asked, ['users/cleaner1']);
  const text = said(c.tree());
  for (const k of ['rsThisVisit', 'rsFwdWeekly', 'rsFwdMonthly', 'rsWhichVisit', 'rsNoneAhead']) assert.ok(!text.includes(RS(k)), k);
  assert.equal(all(c.tree(), (n) => n.props.accessibilityRole === 'radiogroup').length, 0);
  // It opens on the booking's own day with no hour: nobody chose one, so nothing can be sent yet.
  assert.ok(c.field('rsNewDay').endsWith('30/12'));
  assert.equal(c.field('rsNewHour'), trNow('selectTime'));
  assert.equal(c.canSend('דנה'), false);
  // Picked by hand: the old time beside the new.
  // 09:00: free of her other job — its own two hours do not stand in its way.
  c.pick('rsNewHour', '09:00');
  assert.ok(said(c.tree()).includes('30/12 · 10:00') && said(c.tree()).includes('30/12 · 09:00'), said(c.tree()));
  await c.press(RS('rsSendFor', { name: 'דנה' }));
  assert.equal(c.sent.length, 1);
  const { key, ...rest } = c.sent[0];
  assert.deepEqual(rest, { event: 'reschedule_ask', bookingId: 'b1', scope: 'one', date: '2026-12-30', time: '09:00' });
  assert.match(key, /^r[a-z0-9]+$/);
  // Sent: the sheet is gone, nothing is announced — the request itself says so on the card.
  assert.equal(sheets(c.tree()).length, 0);
  assert.deepEqual(c.alerts, []);
});

test('moved to another day the cleaning keeps its hour; taken there, the free one nearest to it', async () => {
  const c = card(booking(), false, { busySlots: [{ date: '2026-12-29', s: 600, e: 660 }] });
  await c.press(RS('rsBtn'));
  c.pick('rsNewDay', ' 31/12');
  assert.equal(c.field('rsNewHour'), '10:00');
  // 29.12 at 10:00 is another job of hers, until 11:00: two hours fit until 10:00 or from 11:00.
  c.pick('rsNewDay', ' 29/12');
  assert.equal(c.field('rsNewHour'), '11:00');
  // An hour picked by hand goes along from day to day.
  c.pick('rsNewHour', '16:00');
  c.pick('rsNewDay', ' 31/12');
  assert.equal(c.field('rsNewHour'), '16:00');
  c.pick('rsNewDay', ' 30/12');
  await c.press(RS('rsSendFor', { name: 'דנה' }));
  assert.deepEqual([c.sent[0].date, c.sent[0].time], ['2026-12-30', '16:00']);
});

test('a busy hour and a day she does not work are listed and cannot be picked', async () => {
  const day = { active: true, start: 9, end: 17 };
  const off = { ...day, active: false };
  const availability = { sun: day, mon: day, tue: day, wed: day, thu: day, fri: off, sat: off };
  const c = card(booking(), true, { busySlots: [{ date: '2026-12-30', s: 840, e: 960 }], hers: { availability, availabilitySet: true } });
  await c.press(RS('rsBtn'));
  const openList = (k) => {
    all(c.tree(), (n) => String(n.props.accessibilityLabel ?? '').startsWith(`${RS(k)}: `))[0].props.onPress();
    c.paint();
  };
  const row = (label) => buttons(c.tree()).find((n) => words(n.children)[0] === label);
  openList('rsNewHour');
  assert.equal(row('14:00').props.disabled, true);
  assert.ok(words(row('14:00').children).includes(RS('rsBusy')));
  assert.equal(row('11:00').props.disabled, false);
  assert.equal(row('16:00'), undefined, 'two hours from there end after her day');
  openList('rsNewDay');
  const friday = buttons(c.tree()).find((n) => words(n.children)[0]?.endsWith(' 25/12'));
  assert.equal(friday.props.disabled, true);
  assert.ok(words(friday.children).includes(RS('rsDayOff')));
});

test('a series visit still asks which visits move, in its own words', async () => {
  const visit = booking({ seriesId: 'h1', seriesIndex: 0, recurring: 'weekly' });
  const c = card(visit, false, { pick: 'RescheduleSheet' });
  await settled(); c.paint();
  assert.equal(all(c.tree(), (n) => n.props.accessibilityRole === 'radiogroup').length, 1);
  assert.ok(said(c.tree()).includes(RS('rsThisVisit')) && said(c.tree()).includes(RS('rsFwdWeekly')));
  const gone = card(booking({ status: 'done' }), false, { pick: 'RescheduleSheet' });
  assert.ok(said(gone.tree()).includes(RS('rsNoneAhead')));
  const one = card(booking({ status: 'done' }), false, { pick: 'RescheduleSheet', props: { single: true } });
  assert.ok(said(one.tree()).includes(RS('rsChangedOne')));
});

test('the server’s answers to asking: changed closes the sheet, taken and failed leave it open', async () => {
  const cases = [
    [{ ok: false, status: 409, why: 'booking changed' }, 'rsChangedOne', 0],
    [{ ok: false, status: 409, why: 'busy' }, 'rsTaken', 1],
    // The client's own other cleaning at that hour (23.12.2026).
    [{ ok: false, status: 409, why: 'client busy' }, 'jobDupMsg', 1],
    [{ ok: false, status: 403, why: 'no' }, 'rsFailed', 1],
    [{ ok: false, status: 0 }, 'rsFailed', 1],
  ];
  for (const [answer, text, open] of cases) {
    const c = card(booking(), false, { answers: [answer] });
    await c.press(RS('rsBtn'));
    c.pick('rsNewHour', '11:00');
    await c.press(RS('rsSendFor', { name: 'דנה' }));
    assert.deepEqual(c.alerts, [RS(text)], JSON.stringify(answer));
    assert.equal(sheets(c.tree()).length, open, JSON.stringify(answer));
    // Her hours are read again once one of them turned out taken.
    assert.equal(c.asked.length, ['rsTaken', 'jobDupMsg'].includes(text) ? 2 : 1, JSON.stringify(answer));
    // And the hour is asked for anew, never put in by itself.
    if (c.asked.length === 2) assert.equal(c.canSend('דנה'), false);
  }
});

test('pressed again when no answer came it is the same request; another day or hour is another one', async () => {
  // 24.12.2026: each press had a key of its own, so the other side was asked twice for one move.
  const c = card(booking(), false, { answers: [{ ok: false, status: 0 }, { ok: false, status: 0 }, { ok: false, status: 0 }, { ok: true }] });
  await c.press(RS('rsBtn'));
  const send = () => c.press(RS('rsSendFor', { name: 'דנה' }));
  c.pick('rsNewHour', '11:00'); await send(); await send();
  c.pick('rsNewHour', '12:00'); await send();
  c.pick('rsNewDay', ' 31/12'); await send();
  const keys = c.sent.map((e) => e.key);
  assert.equal(keys.length, 4);
  assert.equal(keys[0], keys[1]);
  assert.equal(new Set(keys).size, 3, keys.join(' '));
  assert.equal(sheets(c.tree()).length, 0, 'answered: the sheet closes');
});

test('an hour of today that goes off the list while the sheet is open is not the one sent', async () => {
  // Today at 18:00. It is 12:00, so the hours on offer begin at 13:00, and he picks that one.
  const c = card(booking({ bookingDate: '2026-12-23', startTime: '18:00' }), false);
  await c.press(RS('rsBtn'));
  c.pick('rsNewHour', '13:00');
  assert.equal(c.field('rsNewHour'), '13:00');
  // A minute later 13:00 is less than an hour away: it is gone from the field, and he is asked again.
  clock.now = NOW + 60000; c.paint();
  assert.equal(c.field('rsNewHour'), trNow('selectTime'));
  assert.ok(!said(c.tree()).includes('13:00'), said(c.tree()));
  assert.equal(c.canSend('דנה'), false);
  c.pick('rsNewHour', '13:30');
  await c.press(RS('rsSendFor', { name: 'דנה' }));
  assert.deepEqual([c.sent[0].date, c.sent[0].time], ['2026-12-23', '13:30']);
  // An hour still on the list is left alone, however many minutes go by.
  const d = card(booking(), false);
  await d.press(RS('rsBtn'));
  d.pick('rsNewHour', '07:00');
  clock.now = NOW + 3 * 3600000; d.paint();
  await d.press(RS('rsSendFor', { name: 'דנה' }));
  assert.deepEqual([d.sent[0].date, d.sent[0].time], ['2026-12-30', '07:00']);
});

test('a request waiting: the asker may take it back, the other side answers; no button beside it', async () => {
  for (const by of ['client', 'cleaner']) {
    const mine = card(booking({ reschedule: request({ by }) }), by === 'cleaner');
    const other = by === 'client' ? 'דנה' : 'יואב';
    assert.deepEqual(labels(mine.tree()), [RS('rsWithdraw')]);
    assert.ok(said(mine.tree()).includes(RS('rsWaiting', { name: other })), said(mine.tree()));
    assert.ok(said(mine.tree()).includes('30/12 · 10:00') && said(mine.tree()).includes('31/12 · 14:00'));
    await mine.press(RS('rsWithdraw'));
    assert.deepEqual(mine.sent, [{ event: 'reschedule_answer', bookingId: 'b1', ok: false, key: 'q1' }]);

    const theirs = card(booking({ reschedule: request({ by }) }), by !== 'cleaner');
    const asker = by === 'client' ? 'יואב' : 'דנה';
    assert.deepEqual(labels(theirs.tree()), [RS('rsApprove'), RS('rsCounter'), RS('rsDecline')]);
    assert.ok(said(theirs.tree()).includes(RS('rsAsks', { name: asker })), said(theirs.tree()));
    await theirs.press(RS('rsApprove'));
    await theirs.press(RS('rsDecline'));
    assert.deepEqual(theirs.sent.map((s) => [s.event, s.ok, s.key]), [['reschedule_answer', true, 'q1'], ['reschedule_answer', false, 'q1']]);
    assert.deepEqual(theirs.alerts, []);
  }
});

test('the server’s answers to answering, in the booking’s words', async () => {
  const cases = [
    [{ ok: true, status: 200, note: 'busy' }, ['rsGoneOne']],
    [{ ok: true, status: 200, note: 'gone' }, []],
    [{ ok: true, status: 200 }, []],
    [{ ok: false, status: 409, why: 'x' }, ['rsChangedOne']],
    [{ ok: false, status: 500 }, ['rsFailed']],
  ];
  for (const [answer, texts] of cases) {
    const c = card(booking({ reschedule: request() }), true, { answers: [answer] });
    await c.press(RS('rsApprove'));
    assert.deepEqual(c.alerts, texts.map((k) => RS(k)), JSON.stringify(answer));
  }
});

test('another time offered: the same sheet with no scope question, sent as an answer to that request', async () => {
  const c = card(booking({ reschedule: request() }), true);
  await c.press(RS('rsCounter'));
  assert.equal(sheets(c.tree()).length, 1);
  assert.equal(all(c.tree(), (n) => n.props.accessibilityRole === 'radiogroup').length, 0);
  assert.ok(said(c.tree()).includes(RS('rsCounter')) && !labels(c.tree()).includes(RS('rsBtn')));
  await c.press(RS('rsSendFor', { name: 'יואב' }));
  const [p] = c.sent;
  assert.deepEqual([p.event, p.bookingId, p.scope, p.counter], ['reschedule_ask', 'b1', 'one', 'q1']);
  assert.ok(!(p.date === '2026-12-31' && p.time === '14:00'), 'never the very time that was asked for');
  // Changed meanwhile: said about the booking here too.
  const d = card(booking({ reschedule: request() }), true, { answers: [{ ok: false, status: 409, why: 'request changed' }] });
  await d.press(RS('rsCounter'));
  await d.press(RS('rsSendFor', { name: 'יואב' }));
  assert.deepEqual(d.alerts, [RS('rsChangedOne')]);
});

test('its hour comes, or she is on her way: the button, the box and an open sheet go by themselves', async () => {
  const start = new Date(2026, 11, 30, 10, 0).getTime();
  const c = card(booking(), false);
  await c.press(RS('rsBtn'));
  clock.now = start - 60000; c.paint();
  assert.equal(sheets(c.tree()).length, 1);
  clock.now = start; c.paint();
  assert.deepEqual(c.tree(), []);
  const box = card(booking({ reschedule: request() }), true);
  box.now(booking({ reschedule: request(), status: 'onway' }));
  assert.deepEqual(box.tree(), []);
  // Taken back to confirmed before the hour: it shows again.
  box.now(booking({ reschedule: request() }));
  assert.equal(labels(box.tree()).length, 3);
});

test('the other side asks while the sheet is open: the request takes its place, and the sheet does not come back', async () => {
  const c = card(booking(), false);
  await c.press(RS('rsBtn'));
  c.now(booking({ reschedule: request({ by: 'cleaner' }) }));
  assert.equal(sheets(c.tree()).length, 0);
  assert.ok(button(c.tree(), RS('rsApprove')));
  // Declined: the button again, and nothing that opens by itself.
  c.now(booking({ rescheduleLast: 'q1' }));
  assert.deepEqual(labels(c.tree()), [RS('rsBtn')]);
  assert.equal(sheets(c.tree()).length, 0);
});

// Ofek, 24.12.2026: another hour for a request nobody approved yet.
const waits = (over = {}) => booking({ status: 'pending', origin: 'direct', ...over });
test('a request she has not answered: she alone may offer another hour, and the client reads it in the chat too', async () => {
  assert.deepEqual(card(waits(), false).tree(), []);
  const c = card(waits(), true);
  assert.deepEqual(labels(c.tree()), [RS('rsCounter')]);
  await c.press(RS('rsCounter'));
  assert.ok(!said(c.tree()).includes(RS('rsBtn')), 'the sheet offers an hour, and changes nothing');
  c.pick('rsNewHour', '12:00');
  await c.press(RS('rsSendFor', { name: 'יואב' }));
  assert.deepEqual([c.sent[0].event, c.sent[0].scope, c.sent[0].time, 'counter' in c.sent[0]], ['reschedule_ask', 'one', '12:00', false]);
  assert.deepEqual(c.lines, [['offered', 'b1', c.sent[0].key, '2026-12-30', '12:00']]);
  // Refused: nothing in the chat about an hour nobody was asked for.
  const no = card(waits(), true, { answers: [{ ok: false, status: 409, why: 'busy' }] });
  await no.press(RS('rsCounter'));
  no.pick('rsNewHour', '12:00');
  await no.press(RS('rsSendFor', { name: 'יואב' }));
  assert.deepEqual([no.alerts, no.lines], [[RS('rsTaken')], []]);
  // An agreed booking is moved with no line in the chat, as before.
  const agreed = card(booking(), true);
  await agreed.press(RS('rsBtn'));
  agreed.pick('rsNewHour', '12:00');
  await agreed.press(RS('rsSendFor', { name: 'יואב' }));
  assert.deepEqual([agreed.sent.length, agreed.lines], [1, []]);
});

test('an hour that was offered: the client is told what a yes does, she that it waits; and it is said when it is gone', async () => {
  const offer = request({ by: 'cleaner' });
  const his = card(waits({ reschedule: offer }), false, { answers: [{ ok: true, status: 200, note: 'busy' }] });
  assert.ok(said(his.tree()).startsWith(`${RS('rqOffers', { name: 'דנה' })} | `), said(his.tree()));
  assert.ok(said(his.tree()).includes(RS('rqOffersSub')));
  assert.deepEqual(labels(his.tree()), [RS('rsApprove'), RS('rsCounter'), RS('rsDecline')]);
  await his.press(RS('rsApprove'));
  assert.deepEqual([his.sent[0].ok, his.alerts, his.lines], [true, [RS('rqGone')], []]);
  const hers = card(waits({ reschedule: offer }), true);
  assert.ok(said(hers.tree()).includes(RS('rqWaiting', { name: 'יואב' })));
  assert.deepEqual(labels(hers.tree()), [RS('rqWithdraw')]);
  // He answered with another one: her yes closes the booking, and leaves the line every approval leaves.
  const back = card(waits({ reschedule: request({ counter: true, askedDate: '2026-12-31', askedTime: '12:00' }) }), true, { answers: [{ ok: true, status: 200, note: 'moved' }] });
  assert.ok(said(back.tree()).includes(RS('rsOffers', { name: 'יואב' })) && said(back.tree()).includes(RS('rqCounterSub')));
  await back.press(RS('rsApprove'));
  assert.deepEqual(back.lines, [['approved', 'b1', '2026-12-31', '14:00']]);
});

test('every active booking card mounts OneOffMove, for both sides', () => {
  const profile = read('app/profile.tsx');
  assert.equal(profile.split('<OneOffMove').length, 3, 'the cards, and the approval');
  // In the approval itself, or iOS opens its sheet behind that one; on the booking as the list has it. The panel that only wrote in the chat is gone (24.12.2026).
  const approval = profile.slice(profile.indexOf('visible={!!pendingConfirmBooking}'));
  assert.match(approval.slice(0, approval.indexOf('</Modal>')), /\{!notTakenYet\(pendingConfirmBooking\) && \([\s\S]{0,120}<OneOffMove b=\{incomingBks\.find\(\(x: any\) => x\.id === pendingConfirmBooking\.id\) \?\? pendingConfirmBooking\} forCleaner \/>/);
  assert.doesNotMatch(profile, /suggestTime|TimeChange|timeProposal/);
  // Under the series' box, above the buttons, on a full card: a history card is `compact`.
  // Only the small line "its day has not come" may stand between them (dayNotYet.test.mjs).
  assert.match(profile, /\n {10}\{extra\}\n(?: {10}\{\/\*[^\n]*\*\/\}\n)? {10}\{!compact && <OneOffMove b=\{b\} forCleaner=\{forCleaner\} \/>\}\n\n(?: {10}\{\/\*[^\n]*\*\/\}\n {10}\{toReplace && b\.reschedule\?\.by !== 'cleaner' && \([\s\S]{0,300}?\n {10}\)\}\n\n)?(?: {10}\{notYet && \([\s\S]{0,400}?\n {10}\)\}\n\n)?[^\n]*\n {10}<View style=\{cardActions\}>/);
  assert.match(profile, /showing\.map\(b => \(b\.id === openBookingId[\s\S]{0,160}renderBookingCard\(b, isCleaner, true\)\}<\/View>\s*: renderBookingCard\(b, isCleaner, true\)\)\)/);
  // Not on the chat's strip, the home screen or anywhere else.
  for (const f of fs.readdirSync(path.join(APP, 'app')).filter((n) => n.endsWith('.tsx') && n !== 'profile.tsx')) {
    assert.ok(!read(`app/${f}`).includes('OneOffMove'), f);
  }
});

// 24.12.2026: what a series says of itself.
const strip = (b, forCleaner, rest = []) => card(b, forCleaner, { pick: 'SeriesStrip', props: { first: b, rest, all: undefined, uid: 'cleaner1', name: undefined, visits: undefined } });
const visit = (over = {}) => booking({ recurring: 'weekly', seriesId: 'h1', seriesIndex: 1, total: 240, ...over });
test('a visit that ends past midnight says its hour, not "24:00"; and the sum is one visit\'s', () => {
  const c = strip(visit({ startTime: '22:00', hours: 4 }), false);
  assert.match(said(c.tree()), /22:00.{1,5}02:00/);
  assert.doesNotMatch(said(c.tree()), /24:00/);
  assert.ok(said(c.tree()).includes(`₪240 ${RS('serPerVisit')}`), said(c.tree()));
  assert.match(said(strip(visit({ startTime: '20:00', hours: 4 }), false).tree()), /20:00.{1,5}00:00/);
  const asked = card(visit({ status: 'pending' }), true, { pick: 'SeriesApproveBox', props: { b: visit({ status: 'pending' }), busy: [] } });
  assert.ok(said(asked.tree()).includes(`₪240 ${RS('serPerVisit')}`), said(asked.tree()));
  const none = card(visit({ status: 'pending', total: 0 }), true, { pick: 'SeriesApproveBox', props: { b: visit({ status: 'pending', total: 0 }), busy: [] } });
  assert.ok(!said(none.tree()).includes('₪'), 'no sum: nothing said');
});

test('a request to move a visit waits until the visit\'s own hour, and no longer', () => {
  const at = (startTime, over = {}) => labels(strip(visit({ bookingDate: '2026-12-23', startTime, reschedule: request({ oldDate: '2026-12-23', oldTime: startTime }), ...over }), true, [visit({ id: 'b2', bookingDate: '2026-12-30' })]).tree());
  const waits = at('13:00');                                    // now is 12:00
  assert.ok(waits.includes(RS('rsApprove')) && !waits.includes(RS('rsBtn')), waits.join(' / '));
  for (const gone of [at('11:00'), at('12:00'), at('13:00', { status: 'onway' })]) {
    assert.ok(!gone.includes(RS('rsApprove')) && gone.includes(RS('rsBtn')), gone.join(' / '));
  }
});

test('OneOffMove asks the shared rule, not its own; the sheet still sends its scope', () => {
  const ui = read('lib/SeriesUI.tsx');
  assert.match(ui, /import \{ canAskOneOffMove, canOfferHour, oneOffOpenRequest \} from '\.\/rescheduleOneOff';/);
  const body = noComments(ui.slice(ui.indexOf('export function OneOffMove('), ui.indexOf('function cancellable(')));
  assert.ok(body.length > 200);
  assert.doesNotMatch(body, /status|seriesId|recurring|Date\.now/);
  assert.match(body, /onStartShouldSetResponder=\{\(\) => true\}/);
  assert.match(ui, /\{!counter && !single && <View accessibilityRole="radiogroup"/);
  assert.match(ui, /const key = askKey\(visit\.id, scope, date, time, counter\?\.key\);\s+const r = await notify\(\{ event: 'reschedule_ask', bookingId: visit\.id, scope, date, time, key,/);
});

// ── The day-before reminder ─────────────────────────────────────────────────

/** This phone: expo-notifications' own scheduling code over a Map, and lib/dayBeforeReminder on it. */
function phone({ optedOut = false, permission = 'granted' } = {}) {
  clock.now = NOW;
  setTrLang('he');
  const pending = new Map(); const did = []; const errors = [];
  const state = { optedOut, permission, profile: true, uid: 'client1' };
  const native = {
    scheduleNotificationAsync: async (id, content, trigger) => { did.push(`set ${id}`); pending.set(id, { identifier: id, content, trigger }); return id; },
    cancelScheduledNotificationAsync: async (id) => { did.push(`cancel ${id}`); pending.delete(id); },
    getAllScheduledNotificationsAsync: async () => { did.push('list'); return [...pending.values()]; },
    cancelAllScheduledNotificationsAsync: async () => { did.push('cancel all'); pending.clear(); },
  };
  const LIB = 'node_modules/expo-notifications/build';
  const types = { SchedulableTriggerInputTypes: { CALENDAR: 'calendar', DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly', DATE: 'date', TIME_INTERVAL: 'timeInterval' } };
  const core = { Platform: { OS: 'android', select: (o) => o.android ?? o.default }, UnavailabilityError: Error, uuid: { v4: () => 'random' } };
  const scheduler = { __esModule: true, default: native };
  const { scheduleNotificationAsync } = load(`${LIB}/scheduleNotificationAsync.js`, {
    'expo-modules-core': core, './NotificationScheduler': scheduler, './Notifications.types': types,
    './hasValidTriggerObject': load(`${LIB}/hasValidTriggerObject.js`, {}),
  });
  const mods = {
    'expo-notifications': {
      ...native, scheduleNotificationAsync, ...types,
      getPermissionsAsync: async () => { did.push('permission?'); return { status: state.permission }; },
      requestPermissionsAsync: async () => { did.push('ask permission'); return { status: state.permission }; },
      getExpoPushTokenAsync: async () => ({ data: 'ExponentPushToken[x]' }),
      dismissAllNotificationsAsync: async () => { did.push('off the screen'); },
    },
    'firebase/firestore': {
      doc: (_db, ...p) => p.join('/'),
      getDoc: async (ref) => { did.push(`read ${ref}`); if (!state.profile) throw new Error('offline'); return { data: () => ({ pushOptOut: state.optedOut }) }; },
      updateDoc: async (_ref, d) => { if ('pushOptOut' in d) state.optedOut = d.pushOptOut; },
      setDoc: async () => {}, runTransaction: async () => {},
    },
    'firebase/auth': { signOut: async (a) => { did.push('signed out'); a.currentUser = null; } },
    './guestIntent': { clearIntent() {} },
    'react-native': { Platform: { OS: 'android' } },
    'expo-constants': { __esModule: true, default: { expoConfig: { extra: { eas: { projectId: 'p' } } } } },
    './firebase': { auth: { get currentUser() { return state.uid ? { uid: state.uid } : null; }, set currentUser(u) { state.uid = u?.uid ?? ''; } }, db: {} },
    './addressText': addressText, './trNow': trNowMod, './translations': { __esModule: true, default: translations },
    './logError': { logError: (where, err) => errors.push(err) },
    './pushTokenStore': { clearPhoneToken: async () => {}, keepPhoneToken: async () => {}, tokenPutHere: async () => '' },
    './phoneUnlink': { leftOn: async () => {}, unlinkPhone: async () => {}, phoneIsMine: async () => {} },
    './translateMessage': { translator: { forget: async () => {} } }, './iconBadge': { iconBadge: async () => {} },
  };
  mods['./holidays'] = load('lib/holidays.ts', {});
  const lib = load('lib/dayBeforeReminder.ts', mods);
  mods['./dayBeforeReminder'] = lib;
  return { ...lib, pending, did, errors, state, mods, scheduleNotificationAsync };
}
const HOME = 'הרצל 5, נתניה, קומה 2, דירה 4';
/** The client's booking as the bookings' listener reads it, once the provider has said yes. */
const agreed = (over = {}) => ({ id: 'b1', status: 'confirmed', cleanerName: 'דנה', bookingDate: '2026-12-30', startTime: '10:00', ...over });
/** …told to the reminder, its address read from its private half. */
const tell = (p, over = {}, address = HOME) => p.followDayBefore(agreed(over), Promise.resolve({ address }));
const at = (...d) => new Date(...d).getTime();

test('the reminder: under the booking’s own identifier, 10:00 the day before, accepted by expo-notifications', async () => {
  const p = phone();
  await tell(p);
  assert.deepEqual(p.errors, []);
  assert.deepEqual([...p.pending.keys()], ['daybefore-b1']);
  const { content, trigger } = p.pending.get('daybefore-b1');
  assert.deepEqual(trigger, { type: 'date', timestamp: at(2026, 11, 29, 10, 0), channelId: 'default' });
  assert.equal(content.title, trNow('reminderTomorrowTitle', { name: 'דנה' }));
  assert.equal(content.body, trNow('reminderTomorrowBody', { time: '10:00', address: HOME }));
  assert.deepEqual(content.data, { type: 'day_before', bookingId: 'b1', bookingDate: '2026-12-30', startTime: '10:00', name: 'דנה', address: HOME, rings: at(2026, 11, 29, 10, 0) });
  assert.ok(!p.did.includes('ask permission'), 'nobody pressed anything: the system is not asked');
  // The trigger as it was written before: the library refuses it, and an empty catch hid that.
  await assert.rejects(() => p.scheduleNotificationAsync({ content: {}, trigger: { date: new Date(2026, 11, 29, 10) } }), /`type` or `channelId`/);
});

/** What it says, "tomorrow" or "today", in the language given. */
const says = (lang, day, { name = 'דנה', time, address = HOME }) => {
  const t = (key) => translations[lang][`reminder${day}${key}`];
  return { title: t('Title').replace('{name}', name), body: t('Body').replace('{time}', time).replace('{address}', addressText.addressText(address, lang)) };
};
const shown = (p, id = 'b1') => { const n = p.pending.get(`daybefore-${id}`); return n && { at: n.trigger.timestamp, title: n.content.title, body: n.content.body }; };

// Ofek, Saturday 2.1.2027, at 10:03, of a cleaning on Sunday at 13:30: "why are there pushes on Shabbat". Then: one on
// Sunday from six to eight in the morning is told on Saturday at 20, one from nine on that Sunday at 8 in the morning.
test('a Sunday\'s cleaning: before nine, on Saturday at 20:00, "tomorrow"; from nine on, that Sunday at 08:00, "today"; another day\'s, at ten the day before', async () => {
  for (const [bookingDate, startTime, day, rings] of [
    // Itzhak and Keren.
    ['2027-01-03', '13:30', 'Today', at(2027, 0, 3, 8, 0)],
    ['2027-01-03', '09:00', 'Today', at(2027, 0, 3, 8, 0)], ['2027-01-03', '20:00', 'Today', at(2027, 0, 3, 8, 0)],
    ['2027-01-03', '06:00', 'Tomorrow', at(2027, 0, 2, 20, 0)], ['2027-01-03', '08:00', 'Tomorrow', at(2027, 0, 2, 20, 0)],
    ['2027-01-03', '8:30', 'Tomorrow', at(2027, 0, 2, 20, 0)], ['2026-12-27', '08:59', 'Tomorrow', at(2026, 11, 26, 20, 0)],
    // A Saturday's on Friday at ten, a Friday's on Thursday, a Monday's on Sunday, at whatever hour they are.
    ['2027-01-02', '11:00', 'Tomorrow', at(2027, 0, 1, 10, 0)], ['2027-01-01', '08:00', 'Tomorrow', at(2026, 11, 31, 10, 0)],
    ['2027-01-04', '07:00', 'Tomorrow', at(2027, 0, 3, 10, 0)], ['2027-01-04', '15:00', 'Tomorrow', at(2027, 0, 3, 10, 0)],
  ]) for (const lang of Object.keys(translations)) {
    const p = phone();
    setTrLang(lang);
    await tell(p, { bookingDate, startTime });
    assert.deepEqual(p.errors, []);
    assert.deepEqual(shown(p), { at: rings, ...says(lang, day, { time: startTime }) }, `${bookingDate} ${startTime} ${lang}`);
  }
  assert.equal(says('he', 'Today', { time: '13:30' }).title, 'ניקיון היום — דנה');
  assert.equal(says('he', 'Tomorrow', { time: '08:00' }).title, 'ניקיון מחר — דנה');
  // Approved on Shabbat: there is still a reminder to come.
  for (const [now, startTime, rings] of [[at(2027, 0, 2, 19, 59), '08:00', at(2027, 0, 2, 20, 0)], [at(2027, 0, 2, 20, 0), '08:00', undefined], [at(2027, 0, 2, 22, 0), '13:30', at(2027, 0, 3, 8, 0)], [at(2027, 0, 3, 8, 0), '13:30', undefined]]) {
    const p = phone();
    clock.now = now;
    await tell(p, { bookingDate: '2027-01-03', startTime });
    assert.equal(shown(p)?.at, rings, `${startTime} at ${new Date(now)}`);
  }
});

test('a reminder that an older build set for ten or for nine in the evening on Shabbat is set again, once; any other is left alone', async () => {
  /** As the builds before set it: `rings` was not written before 2.1.2027. */
  const older = (bookingDate, startTime, rang, rings) => ({ identifier: 'daybefore-b1', trigger: { type: 'date', timestamp: rang },
    content: { ...says('he', 'Tomorrow', { time: startTime }), data: { type: 'day_before', bookingId: 'b1', bookingDate, startTime, name: 'דנה', address: HOME, ...(rings ? { rings } : {}) } } });
  const [TEN, NINE] = [at(2027, 0, 2, 10, 0), at(2027, 0, 2, 21, 0)];
  for (const [bookingDate, startTime, rang, rings, day, now] of [
    ['2027-01-03', '13:30', TEN, undefined, 'Today', at(2027, 0, 3, 8, 0)], ['2027-01-03', '13:30', NINE, NINE, 'Today', at(2027, 0, 3, 8, 0)],
    ['2027-01-03', '07:00', TEN, undefined, 'Tomorrow', at(2027, 0, 2, 20, 0)], ['2027-01-03', '07:00', NINE, NINE, 'Tomorrow', at(2027, 0, 2, 20, 0)],
    ['2026-12-30', '07:00', at(2026, 11, 29, 10, 0), undefined, 'Tomorrow', null], ['2026-12-30', '13:30', at(2026, 11, 29, 10, 0), at(2026, 11, 29, 10, 0), 'Tomorrow', null],
  ]) {
    const p = phone();
    p.pending.set('daybefore-b1', older(bookingDate, startTime, rang, rings));
    await tell(p, { bookingDate, startTime });
    const what = `${bookingDate} ${startTime} ${rings ? 'nine' : 'ten'}`;
    assert.deepEqual(shown(p), { at: now ?? rang, ...says('he', day, { time: startTime }) }, what);
    // And the new one stands at the next look.
    await tell(p, { bookingDate, startTime });
    assert.equal(p.did.filter((x) => x === 'set daybefore-b1').length, now ? 1 : 0, what);
    assert.deepEqual(p.errors, []);
  }
});

test('ordering asks for permission and sets nothing: nobody has said yes yet', async () => {
  const p = phone();
  await p.askToRemind();
  assert.deepEqual(p.did, ['read users/client1', 'ask permission']);
  assert.equal(p.pending.size, 0);
  // Alerts switched off, or not known to be on: the system is not asked.
  for (const over of [{ optedOut: true }, { profile: false }]) {
    const q = phone();
    Object.assign(q.state, over);
    await q.askToRemind();
    assert.ok(!q.did.includes('ask permission'), JSON.stringify(over));
    assert.deepEqual(q.errors, []);
  }
});

test('no reminder: alerts switched off or not known to be on, no permission, or its 10:00 has already gone', async () => {
  for (const [opts, over] of [[{ optedOut: true }, {}], [{ profile: false }, {}], [{ permission: 'denied' }, {}], [{}, { bookingDate: '2026-12-24' }], [{}, { bookingDate: '2026-12-23' }], [{}, { bookingDate: 'soon' }]]) {
    const p = phone(opts);
    if (opts.profile === false) p.state.profile = false;
    await tell(p, over);
    assert.equal(p.pending.size, 0, JSON.stringify([opts, over]));
    assert.deepEqual(p.errors, []);
    // One whose morning has gone reads nothing at all: a client's old bookings are told on every launch.
    if (over.bookingDate) assert.ok(!p.did.some((d) => d.startsWith('read')), JSON.stringify(over));
  }
});

test('an approved move takes the reminder along, with the new hour', async () => {
  const p = phone();
  await tell(p);
  p.did.length = 0;
  // Nothing changed: looked at, left alone.
  await tell(p);
  assert.deepEqual(p.did, ['list']);
  await tell(p, { bookingDate: '2027-01-03', startTime: '14:30' });
  assert.equal(p.pending.size, 1);
  const { content, trigger } = p.pending.get('daybefore-b1');
  assert.equal(trigger.timestamp, at(2027, 0, 3, 8, 0));
  assert.equal(content.body, trNow('reminderTodayBody', { time: '14:30', address: HOME }));
  assert.equal(content.title, trNow('reminderTodayTitle', { name: 'דנה' }));
  assert.ok(!p.did.includes('ask permission'), 'nobody pressed anything: the system is not asked');
  // Only the hour: the same morning, the new hour in it.
  await tell(p, { bookingDate: '2027-01-03', startTime: '16:00' });
  assert.match(p.pending.get('daybefore-b1').content.body, /16:00/);
  // Moved to tomorrow, its 10:00 gone: none rings, and not the old one either.
  await tell(p, { bookingDate: '2026-12-24', startTime: '16:00' });
  assert.equal(p.pending.size, 0);
  assert.deepEqual(p.errors, []);
});

test('a booking with no reminder on this phone gets one: ordered too late for one and moved on, rung and moved on, alerts off and on', async () => {
  // Ordered for tomorrow in the afternoon: no reminder. Moved to the 31st: one on the 30th.
  const p = phone();
  await tell(p, { bookingDate: '2026-12-24' });
  assert.equal(p.pending.size, 0);
  await tell(p, { bookingDate: '2026-12-31' });
  assert.equal(p.pending.get('daybefore-b1').trigger.timestamp, at(2026, 11, 30, 10, 0));
  // It rang, and the client, reminded, moved it a week on.
  p.pending.delete('daybefore-b1');
  clock.now = at(2026, 11, 30, 10, 5);
  await tell(p, { bookingDate: '2027-01-07' });
  assert.equal(p.pending.get('daybefore-b1').trigger.timestamp, at(2027, 0, 6, 10, 0));
  // Alerts off took every reminder away (app/profile.tsx switchPushOff); back on, they are back at once.
  p.pending.clear(); p.state.optedOut = true;
  await tell(p, { bookingDate: '2027-01-07' });
  assert.equal(p.pending.size, 0, 'off means off');
  assert.equal(await load('lib/pushSwitch.ts', p.mods).turnPushOn('client1'), 'on');
  await settled(); await settled();
  assert.equal(p.pending.get('daybefore-b1').trigger.timestamp, at(2027, 0, 6, 10, 0));
  assert.deepEqual(p.errors, []);
});

test('several bookings at once: the phone’s list and the profile are read once for all of them', async () => {
  const p = phone();
  for (const [id, bookingDate] of [['b1', '2026-12-30'], ['b2', '2027-01-06'], ['b3', '2026-12-01']]) void tell(p, { id, bookingDate });
  await tell(p, { id: 'b4', bookingDate: '2027-01-13' });
  assert.deepEqual([...p.pending.keys()], ['daybefore-b1', 'daybefore-b2', 'daybefore-b4']);
  assert.deepEqual(p.did.filter((d) => d === 'list' || d.startsWith('read')), ['list', 'read users/client1']);
});

test('an address that could not be read: the hour alone, and the address once it is known', async () => {
  const p = phone();
  await p.followDayBefore(agreed(), Promise.reject(new Error('offline')));
  const body = () => p.pending.get('daybefore-b1').content.body;
  assert.equal(body(), trNow('reminderTomorrowBody', { time: '10:00', address: 'X' }).replace(' · X', ''));
  await tell(p);
  assert.ok(body().includes(HOME));
  assert.deepEqual(p.errors, []);
});

test('moved twice in a row: it ends on the last one; alerts switched off meanwhile: none', async () => {
  const p = phone();
  void tell(p);
  void tell(p, { bookingDate: '2027-01-03', startTime: '14:30' });
  await tell(p, { bookingDate: '2027-01-05', startTime: '09:00' });
  assert.equal(p.pending.get('daybefore-b1').trigger.timestamp, at(2027, 0, 4, 10, 0));
  p.state.optedOut = true;
  await tell(p, { bookingDate: '2027-01-06', startTime: '09:00' });
  assert.equal(p.pending.size, 0);
});

test('a cancelled booking’s reminder does not ring, and other bookings keep theirs', async () => {
  const p = phone();
  await tell(p);
  await tell(p, { id: 'b2' });
  p.did.length = 0;
  // A history of cancelled bookings, on every launch: the phone's list is read once for all of them.
  for (const id of ['x1', 'x2', 'b1', 'x3']) void p.dropDayBefore(id);
  await tell(p, { id: 'b2' });
  assert.deepEqual(p.did, ['list', 'cancel daybefore-b1']);
  assert.deepEqual([...p.pending.keys()], ['daybefore-b2']);
  // Called off while its address was still being read: it is not left set.
  let found;
  const set = p.followDayBefore(agreed({ id: 'b9' }), new Promise((r) => { found = r; }));
  await settled();
  const off = p.dropDayBefore('b9');
  found({ address: HOME });
  await set; await off;
  assert.deepEqual([...p.pending.keys()], ['daybefore-b2']);
});

test('a booking that cannot be read changes nothing, nor is another notification touched', async () => {
  const p = phone();
  await tell(p);
  for (const b of [{ id: 'b1' }, { id: 'b1', bookingDate: 'x', startTime: '10:00' }, { id: 'b1', bookingDate: '2027-01-03' }, {}]) await p.followDayBefore(b, Promise.resolve({}));
  assert.equal(p.pending.get('daybefore-b1').trigger.timestamp, at(2026, 11, 29, 10, 0));
  // Another notification of the phone's is never touched.
  p.pending.set('other', { identifier: 'other', content: {}, trigger: null });
  await tell(p, { bookingDate: '2027-01-03', startTime: '14:30' });
  assert.ok(p.pending.has('other'));
});

test('signed out: none of this account’s reminders is left, and the next account gets its own', async () => {
  const p = phone();
  await tell(p);
  await tell(p, { id: 'b2', bookingDate: '2027-01-06' });
  await load('lib/signOutDevice.ts', p.mods).signOutOfDevice();
  assert.equal(p.pending.size, 0);
  assert.ok(p.did.indexOf('cancel all') < p.did.indexOf('signed out'), 'while the account is still here');
  assert.ok(p.did.includes('off the screen') && p.did.indexOf('off the screen') < p.did.indexOf('signed out'), 'what rang for this account is not left on the screen');
  p.state.uid = 'client2';
  await tell(p, { id: 'c1', cleanerName: 'קרן' }, 'ויצמן 1, חריש');
  assert.deepEqual([...p.pending.keys()], ['daybefore-c1'], 'nothing of the first account’s comes back with it');
  assert.deepEqual(p.errors, []);
});

test('the app closed: the push of a cancellation or of an approved move takes the wrong day off', async () => {
  /** lib/calendarTask as the phone runs it, on this phone's reminders. */
  const woken = (p) => {
    let run; const removed = []; const went = [];
    load('lib/calendarTask.ts', {
      ...p.mods, 'expo-task-manager': { defineTask: (_name, f) => { run = f; } }, './calendarPush': calendarPush,
      './calendarSync': { removeBookingFromCalendar: async (id) => { removed.push(id); throw new Error('no calendar access'); }, moveInCalendar: async (m) => { went.push(m.map((x) => x.bookingId)); } },
    });
    return { push: (data) => run({ data: delivered('android', data, { words: true }) }), removed, went };
  };
  const p = phone();
  setTrLang('ru');
  await tell(p);
  await tell(p, { id: 'b2', bookingDate: '2027-01-06' });
  await tell(p, { id: 'b3', bookingDate: '2027-01-13' });
  const was = p.pending.get('daybefore-b1').content;
  setTrLang('he');   // a fresh start in the background: the screen's language has not been read
  p.state.profile = false;   // nor is anybody signed in yet
  const t = woken(p);
  // As the server writes it (reschedule_answer): two visits moved, each to its day.
  await t.push({ type: 'booking_confirmed', bookingId: 'b1', moved: 'b1 2027-01-05,b2 2027-01-12,b8 2027-01-19', startTime: '14:30' });
  const now = p.pending.get('daybefore-b1');
  assert.equal(now.trigger.timestamp, at(2027, 0, 4, 10, 0));
  assert.equal(now.content.title, was.title);
  assert.equal(now.content.body, was.body.replace('10:00', '14:30'));
  assert.match(now.content.body, /Завтра в 14:30/, 'in the language it was set in');
  assert.equal(p.pending.get('daybefore-b2').trigger.timestamp, at(2027, 0, 11, 10, 0));
  assert.ok(!p.pending.has('daybefore-b8'), 'none here to move: none is set');
  assert.deepEqual([t.removed, t.went], [[], [['b1', 'b2', 'b8']]], 'a move is not a cancellation: the events go along (test/calendarOne.test.mjs)');
  // The app opens and hears the same: nothing to do.
  p.state.profile = true; p.did.length = 0;
  await tell(p, { bookingDate: '2027-01-05', startTime: '14:30' });
  assert.deepEqual(p.did, ['list']);
  // Called off — several visits in one push: their reminders go, though the calendar is refused.
  await t.push({ type: 'booking_cancelled', bookingId: 'b2', bookingIds: 'b2,b3', uid: 'client1' });
  assert.deepEqual([...p.pending.keys()], ['daybefore-b1']);
  assert.deepEqual(t.removed, ['b2', 'b3']);
  // An ordinary confirmation, a decline, a chat: nothing of the reminder's.
  for (const data of [{ type: 'booking_confirmed', bookingId: 'b1' }, { type: 'message', bookingId: 'b1', moved: 'b1 2027-02-01', startTime: '09:00' }]) await t.push(data);
  assert.equal(p.pending.get('daybefore-b1').trigger.timestamp, at(2027, 0, 4, 10, 0));
});

// Ofek, 2.1.2027, of holidays and their eves: "yes, let it be quiet as to pushes".
test('a cleaning by a holiday: nothing rings from the eve at 16:00 until 20:00 on it; of the day after, on the holiday at 20:00 before nine, and that morning at 08:00 from nine on', async () => {
  for (const [now, bookingDate, startTime, day, rings] of [
    // Passover is Thursday 22.4.2027: its own cleaning, on the eve at ten; Friday's, after it.
    [at(2027, 3, 19, 9, 0), '2027-04-22', '11:00', 'Tomorrow', at(2027, 3, 21, 10, 0)],
    [at(2027, 3, 19, 9, 0), '2027-04-23', '07:00', 'Tomorrow', at(2027, 3, 22, 20, 0)], [at(2027, 3, 19, 9, 0), '2027-04-23', '08:45', 'Tomorrow', at(2027, 3, 22, 20, 0)],
    [at(2027, 3, 19, 9, 0), '2027-04-23', '09:00', 'Today', at(2027, 3, 23, 8, 0)], [at(2027, 3, 19, 9, 0), '2027-04-24', '11:00', 'Tomorrow', at(2027, 3, 23, 10, 0)],
    // Shavuot is a Friday: the Saturday after it.
    [at(2027, 5, 8, 9, 0), '2027-06-12', '07:30', 'Tomorrow', at(2027, 5, 11, 20, 0)], [at(2027, 5, 8, 9, 0), '2027-06-12', '11:00', 'Today', at(2027, 5, 12, 8, 0)],
    // Rosh Hashana, Saturday and Sunday: of its second day none; of the Monday after it.
    [at(2027, 8, 28, 9, 0), '2027-10-03', '07:00', null], [at(2027, 8, 28, 9, 0), '2027-10-03', '11:00', null],
    [at(2027, 8, 28, 9, 0), '2027-10-04', '08:00', 'Tomorrow', at(2027, 9, 3, 20, 0)], [at(2027, 8, 28, 9, 0), '2027-10-04', '12:00', 'Today', at(2027, 9, 4, 8, 0)],
  ]) {
    const p = phone(); clock.now = now;
    // As a build before this one set it: at ten on the day before.
    await tell(p, { bookingDate: '2027-11-10', startTime: '10:00' });
    await tell(p, { bookingDate, startTime });
    assert.deepEqual(p.errors, []);
    assert.deepEqual(shown(p), day ? { at: rings, ...says('he', day, { time: startTime }) } : undefined, `${bookingDate} ${startTime}`);
  }
  // Every day of four years: none rings in a holiday's silence.
  const { HOLIDAYS, holidaySilence } = load('lib/holidays.ts', {});
  let rang = 0;
  for (const holiday of HOLIDAYS.filter((d) => d < '2031')) for (const after of [0, 1, 2, 3]) for (const startTime of ['07:00', '12:00']) {
    const d = new Date(`${holiday}T12:00:00`); d.setDate(d.getDate() + after);
    const p = phone(); clock.now = d.getTime() - 9 * 86400000;
    await tell(p, { bookingDate: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, startTime });
    const rings = shown(p)?.at; if (!rings) continue;
    rang++;
    const r = new Date(rings);
    assert.equal(holidaySilence(Date.UTC(r.getFullYear(), r.getMonth(), r.getDate()) / 86400000, r.getHours()), false, `${holiday} +${after} ${startTime}: ${r}`);
  }
  assert.ok(rang > 200, String(rang));
});

test('the app closed: an approved move to a Sunday and away from one changes the day it says, in its own language', async () => {
  const [SUNDAY, TUESDAY] = ['2027-01-10', '2027-01-05'];
  for (const lang of Object.keys(translations)) {
    const p = phone();
    setTrLang(lang);
    await tell(p, { bookingDate: TUESDAY });
    setTrLang(lang === 'he' ? 'en' : 'he');   // a fresh start in the background: the screen's language has not been read
    p.state.profile = false;
    for (const [bookingDate, startTime, day, rings] of [
      [SUNDAY, '13:30', 'Today', at(2027, 0, 10, 8, 0)], [SUNDAY, '07:00', 'Tomorrow', at(2027, 0, 9, 20, 0)], [SUNDAY, '09:00', 'Today', at(2027, 0, 10, 8, 0)],
      [TUESDAY, '13:30', 'Tomorrow', at(2027, 0, 4, 10, 0)], ['2027-01-09', '13:30', 'Tomorrow', at(2027, 0, 8, 10, 0)],
    ]) {
      await p.moveDayBefore({ bookingId: 'b1', bookingDate, startTime });
      assert.deepEqual(shown(p), { at: rings, ...says(lang, day, { time: startTime }) }, `${lang} ${bookingDate} ${startTime}`);
    }
    assert.deepEqual(p.errors, []);
  }
  // One that the last build set of a Sunday's, "tomorrow", and that was never looked at since: by its new day as well.
  const p = phone();
  p.pending.set('daybefore-b1', { identifier: 'daybefore-b1', trigger: { type: 'date', timestamp: at(2027, 0, 2, 21, 0) },
    content: { ...says('ru', 'Tomorrow', { time: '13:30' }), data: { type: 'day_before', bookingId: 'b1', bookingDate: '2027-01-03', startTime: '13:30', name: 'דנה', address: HOME, rings: at(2027, 0, 2, 21, 0) } } });
  await p.moveDayBefore({ bookingId: 'b1', bookingDate: SUNDAY, startTime: '13:30' });
  assert.deepEqual(shown(p), { at: at(2027, 0, 10, 8, 0), ...says('ru', 'Today', { time: '13:30' }) });
  // With words nobody knows any more: the app's language, and the right day.
  p.pending.get('daybefore-b1').content.title = '?';
  await p.moveDayBefore({ bookingId: 'b1', bookingDate: TUESDAY, startTime: '13:30' });
  assert.deepEqual(shown(p), { at: at(2027, 0, 4, 10, 0), ...says('he', 'Tomorrow', { time: '13:30' }) });
  assert.deepEqual(p.errors, []);
});

test('what a move’s push may say: bookings and days that read as such, and nothing else', () => {
  const read = (over) => calendarPush.readBookingMoves({ type: 'booking_confirmed', bookingId: 'b1', moved: 'b1 2027-01-05', startTime: '14:30', ...over });
  assert.deepEqual(read({}), [{ bookingId: 'b1', bookingDate: '2027-01-05', startTime: '14:30' }]);
  assert.deepEqual(read({ moved: 'b1 2027-01-05, b2 2027-1-5,../x 2027-01-05,b3,b4 2027-01-06' }).map((m) => m.bookingId), ['b1', 'b4']);
  assert.equal(read({ moved: Array.from({ length: 40 }, (_, i) => `v${i} 2027-01-05`).join(',') }).length, 30);
  for (const over of [{ type: 'booking_cancelled' }, { moved: undefined }, { moved: 7 }, { startTime: undefined }, { startTime: 'x' }]) assert.deepEqual(read(over), [], JSON.stringify(over));
  assert.deepEqual(calendarPush.readBookingMoves(null), []);
});

/** `const <name> = (…) => { … };` cut out of a file as it is, its free names answered from `scope`. */
function cut(rel, name, scope) {
  const src = read(rel);
  const from = src.search(new RegExp(`^( *)const ${name} = \\(`, 'm'));
  assert.ok(from >= 0, `${rel} has no ${name}`);
  const pad = /^ */.exec(src.slice(from))[0];
  const end = src.indexOf(`\n${pad}};`, from);
  const js = ts.transpile(`${src.slice(from, end)}\n};`, { target: ts.ScriptTarget.ES2022 });
  return new Function(...Object.keys(scope), `${js}\nreturn ${name};`)(...Object.values(scope));
}

test('the bookings’ listener: nothing for an order still waiting, a reminder once the provider approves, gone when it is cancelled', async () => {
  const p = phone();
  const sync = cut('app/_layout.tsx', 'sync', {
    followDayBefore: p.followDayBefore, dropDayBefore: p.dropDayBefore, warned: false, removedCancelled: new Set(),
    fetchDetailsWhenReadable: async (b) => ({ address: `${HOME} (${b.id})` }), lastDocs: { client: [], cleaner: [] },
    addBookingToCalendar: async () => 'added', removeBookingFromCalendar: async () => {}, calendarSyncMessage: () => '',
    hasWarnedCalendar: async () => false, markCalendarWarned: async () => {}, Alert: {}, logError: (w, e) => p.errors.push(e),
  });
  const heard = async (over, role = 'client') => { sync(agreed(over), role); await settled(); await settled(); };
  await heard({ status: 'pending' });
  assert.equal(p.pending.size, 0, 'nobody has said yes yet');
  await heard({});
  assert.match(p.pending.get('daybefore-b1').content.body, /10:00.*\(b1\)/);
  await heard({ bookingDate: '2027-01-05', startTime: '09:00' });
  assert.equal(p.pending.get('daybefore-b1').trigger.timestamp, at(2027, 0, 4, 10, 0));
  // Her side of a job is no "cleaning tomorrow" of hers.
  await heard({ id: 'b2' }, 'cleaner');
  assert.deepEqual([...p.pending.keys()], ['daybefore-b1']);
  await heard({ status: 'cancelled' }, 'cleaner');
  assert.equal(p.pending.size, 1);
  const again = cut('app/_layout.tsx', 'sync', {
    followDayBefore: p.followDayBefore, dropDayBefore: p.dropDayBefore, removedCancelled: new Set(), removeBookingFromCalendar: async () => {}, logError() {},
  });
  again(agreed({ status: 'cancelled' }), 'client');
  await settled();
  assert.equal(p.pending.size, 0);
  assert.deepEqual(p.errors, []);
});

test('a tap on the reminder opens the bookings', () => {
  const went = [];
  const asked = [];
  const nav = cut('app/_layout.tsx', 'navForNotification', {
    router: { push: (to) => went.push(to), dismissTo: (to) => went.push(['back to', to]) }, auth: { currentUser: { uid: 'c1' } }, askRate: (id) => asked.push(id), jobAskOf: () => null,
  });
  nav({ type: 'day_before', bookingId: 'b1' });
  assert.deepEqual(went, [{ pathname: '/profile', params: { section: 'active' } }]);
  assert.deepEqual(asked, [], 'only the end of a cleaning asks for its rating');
});

test('one place schedules, and ordering only asks for permission', () => {
  assert.match(read('app/home.tsx'), /\n {6}await askToRemind\(\);\n/);
  const others = ['app', 'lib'].flatMap((dir) => fs.readdirSync(path.join(APP, dir)).map((f) => `${dir}/${f}`))
    .filter((f) => /\.tsx?$/.test(f) && noComments(read(f)).includes('scheduleNotificationAsync'));
  assert.deepEqual(others, ['lib/dayBeforeReminder.ts']);
});

// ── The website, side by side ───────────────────────────────────────────────

test('the website mounts the same component on both cards and passes `single` to the same two components', crossRepo, () => {
  assert.match(site('src/components/ClientBookings.tsx'), /\{extra\}\n(?:\s*\{\/\*[^\n]*\*\/\}\n)?\s*\{rich && <OneOffMove b=\{b\} forCleaner=\{false\} \/>\}/);
  assert.match(site('src/components/CleanerDashboard.tsx'), /\{extra\}\n(?:\s*\{\/\*[^\n]*\*\/\}\n)?\s*\{!inChat && <OneOffMove b=\{b\} forCleaner \/>\}/);
  const host = (src) => {
    const from = src.indexOf('export function OneOffMove(');
    return noComments(src.slice(from, src.indexOf('\nfunction cancellable(', from)));
  };
  const [a, w] = [host(read('lib/SeriesUI.tsx')), host(site('src/components/SeriesUI.tsx'))];
  for (const src of [a, w]) {
    assert.match(src, /const open = oneOffOpenRequest\(b, now\);\s+const offers = forCleaner && canOfferHour\(b, now\);\s+const can = offers \|\| canAskOneOffMove\(b, now\);\s+if \(sheet && !can\) setSheet\(false\);\s+if \(!open && !can\) return null;/);
    assert.match(src, /<RescheduleRequest visit=\{b\} visits=\{\[b\]\} forCleaner=\{forCleaner\} name=\{name\} single \/>/);
    assert.match(src, /\{sheet && can && <RescheduleSheet visits=\{\[b\]\} forCleaner=\{forCleaner\} name=\{name\} single onClose=/);
    assert.match(src, /trNow\(offers \? 'rsCounter' : 'rsBtn'\)/);
  }
  for (const src of [read('lib/SeriesUI.tsx'), site('src/components/SeriesUI.tsx')]) {
    for (const said of ["trNow(single ? 'rsChangedOne' : 'rsNoneAhead')", "trNow(asked ? 'rqGone' : single ? 'rsGoneOne' : 'rsGone')"]) assert.ok(src.includes(said), said);
    assert.equal(src.split("single ? 'rsChangedOne' : 'rsChanged'").length, 3, 'asking and answering both speak of the booking');
    assert.equal(src.split('!counter && !single &&').length, 2);
    assert.equal(src.split('single={single}').length, 2, 'the offer it opens is a one-off’s too');
  }
});

test('the sheet’s day-and-hour rule and its answers to a refusal are the same on the website', crossRepo, () => {
  const [a, w] = [read('lib/SeriesUI.tsx'), site('src/components/SeriesUI.tsx')].map(noComments);
  // Both ask lib/reschedulePick, which is one file in the two repositories
  // (scripts/shared-hash.mjs): no rule of their own is left in either sheet.
  for (const src of [a, w]) {
    for (const ask of ['openingMove(days', 'movedHour(on', 'movedHour(d']) assert.ok(src.includes(ask), ask);
    assert.ok(!/freeHour|firstFree/.test(src));
    assert.ok(src.includes("r.why !== 'busy' && r.why !== 'client busy'"));
    assert.ok(src.includes("trNow(r.why === 'client busy' ? 'jobDupMsg' : 'rsTaken')"));
  }
});

test('the reschedule texts are the same table in both products', crossRepo, () => {
  const table = (src) => {
    const from = src.indexOf('const RESCHED_TEXT');
    const lit = src.slice(src.indexOf('= {', from) + 2, src.indexOf('\n};', from) + 2);
    assert.ok(from > 0 && lit.length > 1000);
    return new Function(`return ${lit}`)();
  };
  const app = table(read('lib/translations.ts'));
  assert.deepEqual(Object.keys(app).sort(), ['ar', 'en', 'fr', 'he', 'hi', 'ru', 'uk']);
  for (const L of Object.keys(app)) assert.ok(app[L].rsChangedOne && app[L].rsGoneOne, L);
  assert.deepEqual(app, table(site('src/lib/translations.ts')));
  // Said to the side that asks as well, who was answering nothing (23.12.2026).
  assert.equal(app.ru.rsChangedOne, 'Заказ тем временем изменился. Попробуйте ещё раз.');
});

test('the booking form: a regular cleaning says the client may become an employer, with the authority\'s page, day chosen or not', async () => {
  const line = 'ניקיון קבוע עשוי להפוך את הלקוח למעסיק. כל צד אחראי לחובות שלו מול הביטוח הלאומי ורשויות המס.';
  for (const [recurring, date, shown] of [['weekly', '2026-12-30', true], ['monthly', '', true], ['once', '2026-12-30', false]]) {
    const it = card(booking(), false, { pick: 'SeriesPreview', props: { date, startTime: '10:00', hours: 2, recurring } });
    assert.equal(words(it.tree()).includes(line), shown, `${recurring} ${date}: ${said(it.tree())}`);
    if (!shown) continue;
    all(it.tree(), (n) => n.props.accessibilityRole === 'link')[0].props.onPress();
    assert.deepEqual(it.asked, [recurringSeries.EMPLOYER_INFO_URL]);
  }
  assert.match(recurringSeries.EMPLOYER_INFO_URL, /^https:\/\/www\.btl\.gov\.il\//);
});

// ── "From now on": the visits that stay where they are ──────────────────────
// Ofek, 2.1.2027: one that would land on another cleaning of the client's stays at its old
// hour, as one that lands on a job of hers does, and both sides read which, and whose hour it is.
test('a regular cleaning moved "from now on": each side reads which visits stay, and by whose other cleaning', () => {
  const series = (r) => booking({ id: 's1-s2', recurring: 'weekly', seriesId: 's1', seriesIndex: 2, reschedule: request({ scope: 'forward', n: 7, ...r }) });
  const lines = (r, forCleaner) => said(card(series(r), forCleaner, { pick: 'RescheduleRequest', props: { visit: series(r), name: forCleaner ? 'יואב' : 'דנה' } }).tree()).replace(/[\u2066-\u2069\u200e\u200f]/g, '');
  const mine = (dates) => trNowMod.trNow('rsSkipMe', { dates, name: 'דנה' }), other = (dates, name) => trNowMod.trNow('rsSkip', { dates, name });
  const clean = (s) => s.replace(/[\u2066-\u2069\u200e\u200f]/g, '');
  const r = { skip: ['2027-01-14', '2027-01-21'], skipHis: ['2027-01-14'] };
  const her = lines(r, true), him = lines(r, false);
  assert.ok(her.includes(clean(mine('21/1'))) && her.includes(clean(other('14/1', 'יואב'))), her);
  assert.ok(him.includes(clean(mine('14/1'))) && him.includes(clean(other('21/1', 'דנה'))), him);
  // As the server before this one writes it: all of them hers.
  const old = { skip: ['2027-01-21'] };
  assert.ok(lines(old, true).includes(clean(mine('21/1'))) && !lines(old, true).includes(clean(other('21/1', 'יואב'))));
  assert.ok(lines(old, false).includes(clean(other('21/1', 'דנה'))));
  // None, and a move of one visit alone.
  for (const none of [{}, { skip: [] }, { scope: 'one', skip: ['2027-01-14'], skipHis: ['2027-01-14'] }]) for (const c of [true, false]) assert.doesNotMatch(lines(none, c), /14\/1|21\/1/);
});

test('a visit that stays for a cleaning booked after the request was made: whoever approves is told which, and whose cleaning it is', async () => {
  const visit = booking({ id: 's1-s2', recurring: 'weekly', seriesId: 's1', seriesIndex: 2, reschedule: request({ scope: 'forward', n: 7, skip: [] }) });
  for (const [note, forCleaner, says] of [
    ['moved:2027-01-14h', true, [['rsSkip', '14/1']]], ['moved:2027-01-14h', false, [['rsSkipMe', '14/1']]],
    ['moved:2027-01-14,2027-01-21h', true, [['rsSkipMe', '14/1'], ['rsSkip', '21/1']]],
    ['moved', true, []], ['moved:', true, []], ['moved:14/1', true, []], [undefined, true, []],
  ]) {
    const name = forCleaner ? 'יואב' : 'דנה';
    const theirs = { ...visit, reschedule: { ...visit.reschedule, by: forCleaner ? 'client' : 'cleaner' } };
    const c = card(theirs, forCleaner, { pick: 'RescheduleRequest', props: { visit: theirs, name }, answers: [{ ok: true, status: 200, note }] });
    await c.press(RS('rsApprove'));
    assert.deepEqual(c.alerts.map((x) => (Array.isArray(x) ? x.at(-1) : x)), says.length ? [says.map(([k, dates]) => trNowMod.trNow(k, { dates, name })).join('\n')] : [], `${note} ${forCleaner}`);
  }
});
