// A phone with a calendar, for test/calendarOne.test.mjs: the app's own
// lib/calendarSync on expo-calendar's own code, over a calendar and a small store
// that behave as the native side does (node_modules/expo-calendar,
// EventRepository.kt and CalendarModule.swift, read 24.12.2026):
//
//   Android  an update of an event that is not there succeeds; an update takes
//            every reminder off and puts back only those it was given; an event
//            that is not there cannot be deleted; a look in the calendar answers
//            with the events that lie wholly inside, in the calendars shown.
//   iPhone   an update of an event that is not there fails; an update blanks the
//            title, the place, the notes and the alarms it was not given;
//            deleting an event that is not there succeeds.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import assert from 'node:assert/strict';
import ts from 'typescript';
import * as bookingSlot from '../.tsbuild/bookingSlot.mjs';
import * as calendarPush from '../.tsbuild/calendarPush.mjs';
import { listAnswer } from '../.tsbuild/listAnswer.mjs';
import { shapeJob } from '../.tsbuild/docShape.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.isAbsolute(p) ? p : path.join(APP, p), 'utf8');
const LIB = 'node_modules/expo-calendar/build';

/** The tests' clock: the morning of the day it was reported. */
export const clock = { now: new Date(2026, 11, 24, 7, 0).getTime() };
class PhoneDate extends Date {
  constructor(...a) { if (a.length) super(...a); else super(clock.now); }
  static now() { return clock.now; }
}

const compiled = new Map();
/** A source file's exports, its imports answered from `mods`; a wait is over at once. */
export function load(file, mods, DateHere = Date) {
  if (!compiled.has(file)) {
    compiled.set(file, ts.transpileModule(read(file), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, allowJs: true } }).outputText);
  }
  const module = { exports: {} };
  const require = (m) => { assert.ok(m in mods, `${file} imports ${m}`); return mods[m]; };
  new Function('require', 'module', 'exports', 'Date', 'setTimeout', compiled.get(file))(require, module, module.exports, DateHere, (fn) => setImmediate(fn));
  return module.exports;
}
export const settled = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };

export function phone({ os = 'android' } = {}) {
  const events = new Map();
  let next = 100;
  const p = {
    os, events, updates: [], writes: [], kept: {}, access: 'granted', calls: {}, errors: [],
    calendars: [{ id: 'c1', allowsModifications: true, isVisible: true, isPrimary: true, ownerAccount: 'me', source: { type: 'com.google', name: 'me' } }],
    /** Faults: each is asked with the key or the event id. */
    fault: { read: () => false, write: () => false, get: () => false, update: () => false, stay: () => false, remove: () => false },
    /** An event somebody else put there: the website's file, another phone of the same calendar. */
    put(e) { const id = String(next++); events.set(id, { id, calendarId: 'c1', title: '', location: '', notes: '', alarms: [{ relativeOffset: -60, method: 'alert' }], ...e }); return id; },
    /** What its owner sees: when, what and where, soonest first. */
    seen: () => [...events.values()].sort((a, z) => a.start - z.start || a.id - z.id).map((e) => `${stamp(e.start)}-${stamp(e.end).slice(11)} ${e.title}`),
  };
  const count = (k) => { p.calls[k] = (p.calls[k] ?? 0) + 1; };
  const allowed = () => { if (p.access !== 'granted') throw new Error('CALENDAR permission is required to do this operation.'); };
  const ms = (v) => { assert.equal(typeof v, 'string', 'a time crosses to the native side as text'); return new Date(v).getTime(); };
  const none = (id) => new Error(`Event with id ${id} could not be found`);
  const out = (e) => ({
    ...e, start: undefined, end: undefined, startDate: new Date(e.start).toISOString(), endDate: new Date(e.end).toISOString(), alarms: e.alarms.map((a) => ({ ...a })),
    ...(os === 'ios' && !e.alarms.length ? { alarms: undefined } : {}),
  });
  const native = {
    async getCalendarPermissionsAsync() { return { status: p.access, canAskAgain: true }; },
    async requestCalendarPermissionsAsync() { return { status: p.access, canAskAgain: true }; },
    async getCalendarsAsync() { count('calendars'); allowed(); return p.calendars; },
    async getDefaultCalendarAsync() { return p.calendars[0]; },
    async getEventByIdAsync(id) {
      count('get'); allowed();
      if (p.fault.get(id)) throw new Error('the calendar did not answer');
      if (!events.has(id)) throw none(id);
      return out(events.get(id));
    },
    async getEventsAsync(from, to, ids) {
      count('events'); allowed();
      const [a, z] = [ms(from), ms(to)];
      return [...events.values()].filter((e) => ids.includes(e.calendarId) && p.calendars.find((c) => c.id === e.calendarId)?.isVisible !== false
        && (os === 'android' ? e.start >= a && e.end <= z : e.start < z && e.end > a)).map(out);
    },
    async saveEventAsync(d) {
      allowed();
      if (!d.id) {
        count('create');
        assert.ok(p.calendars.some((c) => c.id === d.calendarId));
        const id = String(next++);
        events.set(id, { id, calendarId: d.calendarId, title: d.title ?? '', location: d.location ?? '', notes: d.notes ?? '', start: ms(d.startDate), end: ms(d.endDate), alarms: (d.alarms ?? []).map((a) => ({ method: 'default', ...a })) });
        return id;
      }
      count('update');
      p.updates.push(d.id);
      if (p.fault.update(d.id)) throw new Error('the calendar refused');
      const e = events.get(d.id);
      if (!e) { if (os === 'ios') throw none(d.id); return d.id; }
      if (p.fault.stay(d.id)) return d.id;
      const words = os === 'ios'
        ? { title: d.title ?? '', location: d.location ?? '', notes: d.notes ?? '' }
        : { title: d.title ?? e.title, location: d.location ?? e.location, notes: d.notes ?? e.notes };
      Object.assign(e, words, { start: d.startDate ? ms(d.startDate) : e.start, end: d.endDate ? ms(d.endDate) : e.end, alarms: (d.alarms ?? []).map((a) => ({ method: 'default', ...a })) });
      return d.id;
    },
    async deleteEventAsync({ id }) {
      count('delete'); allowed();
      if (p.fault.remove(id)) throw new Error(`Event with id '${id}' could not be deleted`);
      if (!events.delete(id) && os === 'android') throw new Error(`Event with id '${id}' could not be deleted`);
    },
  };
  p.store = {
    async getItemAsync(k) { count('read'); if (p.fault.read(k)) throw new Error('Could not decrypt the value'); return p.kept[k] ?? null; },
    async setItemAsync(k, v) { count('write'); p.writes.push(k); assert.equal(typeof v, 'string'); assert.match(k, /^[\w.-]+$/); if (p.fault.write(k)) throw new Error('Could not encrypt the value'); p.kept[k] = v; },
    async deleteItemAsync(k) { delete p.kept[k]; },
  };
  const Platform = { OS: os, select: (o) => o[os] };
  p.calendar = load(`${LIB}/legacy/Calendar.js`, {
    expo: { createPermissionHook: () => () => null }, 'expo-modules-core': { UnavailabilityError: Error }, 'react-native': { Platform, processColor: (x) => x },
    './ExpoCalendar': { __esModule: true, default: native }, '../utils': load(`${LIB}/utils.js`, {}),
  });
  return p;
}
const two = (n) => String(n).padStart(2, '0');
const stamp = (t) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`; };

const say = (k) => translations.he[k] ?? k;

/**
 * The app started on this phone: a fresh run of its code over whatever the
 * phone keeps. `uid`: who is signed in. `src`, `layout`: other sources than
 * today's (an earlier build, to see what it left behind). `slow`: asked before
 * an address is answered; what it returns is waited for.
 */
export function start(p, uid, { src = 'lib/calendarSync.ts', layout = 'app/_layout.tsx', addresses = {}, slow = () => null } = {}) {
  const auth = { currentUser: uid ? { uid } : null };
  const appState = [];
  const logError = (where, err) => p.errors.push(`${where}: ${err?.message ?? err}`);
  const details = async (b) => { await slow(b); return addresses[b.id] ? { address: addresses[b.id] } : {}; };
  const lib = load(src, {
    'expo-calendar/legacy': p.calendar, 'expo-secure-store': p.store, react: { useEffect() {}, useState: (v) => [v, () => {}] },
    'react-native': { Alert: {}, AppState: { addEventListener: (_k, f) => { appState.push(f); return { remove() {} }; } }, Linking: {}, Platform: { OS: p.os } },
    './logError': { logError }, './firebase': { auth }, './bookingSlot': bookingSlot, './bookingDetails': { fetchDetailsWhenReadable: details },
    './trNow': { trNow: say, trLang: () => 'he' }, './translations': { __esModule: true, default: translations }, './jobUtils': { stripEmoji: (x) => x.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').trim() },
  }, PhoneDate);
  const app = { lib, auth, back: async () => { appState.forEach((f) => f('active')); await settled(); } };

  /** The bookings the whole app listens to (app/_layout.tsx), on this calendar. */
  app.listen = () => {
    const lists = {};
    let signed;
    const code = read(layout);
    const end = /return \(\) => \{ offGranted\(\);[^\n]*unsubCleaner\?\.\(\); \};/.exec(code)[0];
    const js = ts.transpileModule(cut(code, 'let unsubClient: (() => void) | undefined;', end, 'the bookings'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
    const env = {
      auth, db: {}, SecureStore: p.store, logError, trNow: say, listAnswer, shapeJob, ...lib,
      readCancelSeen: () => [], addCancelSeen: (x) => x ?? [], cancelSeenKey: (u) => `seen_${u}`, missedCancels: () => ({ tell: [], seen: [], more: 0 }),
      Alert: { alert() {} }, alertQueue: () => ({ add() {}, clear() {} }), formatCancelDate: (x) => x,
      AppState: { addEventListener: () => ({ remove() {} }) }, neverSent: async () => [], dropUnsent() {},
      onAuthStateChanged: (_a, f) => { signed = f; return () => {}; },
      collection: () => 'bookings', where: (f) => f, query: (_c, f) => f,
      onSnapshot: (field, a, b) => { lists[field] = typeof a === 'function' ? a : b; return () => { delete lists[field]; }; },
      fetchDetailsWhenReadable: details, followDayBefore: async () => {}, dropDayBefore: async () => {}, tellBlocks() {}, tellCleanings() {},
    };
    new Function(...Object.keys(env), js)(...Object.values(env));
    signed(auth.currentUser);
    /** The server's answer to both lists: all of the account's bookings as they are now. */
    app.hear = async (rows, { cache = false, only = ['clientUid', 'cleanerId'] } = {}) => {
      for (const field of only) {
        const mine = rows.filter((r) => r[field] === auth.currentUser?.uid);
        lists[field]?.({
          empty: !mine.length, size: mine.length, metadata: { fromCache: cache }, docs: mine.map(({ id, ...d }) => ({ id, data: () => d })),
          docChanges: () => mine.map((r) => ({ type: 'modified', doc: { id: r.id } })),
        });
      }
      await settled(40);
    };
    app.signIn = (who) => { auth.currentUser = who ? { uid: who } : null; signed(auth.currentUser); };
    return app;
  };
  return app;
}

/**
 * What the installed library hands the background task for a push with this in
 * its `data` (expo-notifications 57, read 24.12.2026): RemoteMessageSerializer.java
 * — the message's own strings, what our server sent being the text in `body`,
 * and once more in `dataString` — and BackgroundEventTransformer.swift — all but
 * `aps`, with the same `dataString`. `words`: one that is shown; without, only
 * its data ("headless").
 */
export function delivered(os, data, { words = false } = {}) {
  const about = { experienceId: '@owner/app', scopeKey: '@owner/app' };
  const shown = { title: 'המועד השתנה', body: 'יום א׳ 13:30' };
  if (os === 'ios') {
    return {
      data: { ...about, body: data, dataString: JSON.stringify(data) },
      notification: words ? shown : null,
      aps: { 'content-available': 1, ...(words ? { alert: shown } : {}) },
    };
  }
  const fcm = { ...about, body: JSON.stringify(data), ...(words ? { title: shown.title, message: shown.body, channelId: 'default' } : {}) };
  return {
    collapseKey: null, data: { dataString: fcm.body, ...fcm }, from: '1', messageId: '0:1', messageType: null, notification: null,
    originalPriority: 1, priority: 1, sentTime: 1, to: null, ttl: 2419200,
  };
}

/**
 * The background task (lib/calendarTask.ts) as a push wakes it: nobody signed in
 * yet, nothing in memory — or, with `app`, in the app as it runs. `as`: handed
 * over exactly so.
 */
export async function wake(p, data, { task = 'lib/calendarTask.ts', src, push = calendarPush, words, app, as = delivered(p.os, data, { words }) } = {}) {
  let run;
  const { lib } = app ?? start(p, null, src ? { src } : {});
  load(task, {
    'expo-task-manager': { defineTask: (_n, f) => { run = f; } }, 'expo-notifications': {}, './calendarSync': lib, './calendarPush': push,
    './dayBeforeReminder': { moveDayBefore: async () => {}, dropDayBefore: async () => {} }, './logError': { logError: (w, e) => p.errors.push(`${w}: ${e?.message ?? e}`) },
  });
  await run({ data: as });
  await settled();
}
