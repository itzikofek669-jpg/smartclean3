import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';
import * as voiceHold from '../.tsbuild/voiceHold.mjs';

const { MIN_VOICE_MS, heldLongEnough, stopFailed, failureCode, secondsHeld, voiceClock } = voiceHold;
const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
const MAX = Number(/export const MAX_VOICE_SECONDS = (\d+);/.exec(read('lib/voiceNotes.ts'))[1]);

/**
 * The hook every chat records with (lib/useHoldToRecord), run as it is on a
 * recorder that only counts. Its timers and its clock are node's own mocks.
 */
function holding(t) {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1_000_000 });
  const cells = []; let i = 0; let effects = [];
  const cell = (init) => { if (!(i in cells)) cells[i] = init(); i += 1; return cells[i - 1]; };
  const react = {
    useState: (v) => { const c = cell(() => ({ v })); c.set ??= (n) => { c.v = n; }; return [c.v, c.set]; },
    useRef: (v) => cell(() => ({ current: v })),
    useEffect: (f, deps) => { const c = cell(() => ({})); if (!c.deps || deps.some((d, k) => d !== c.deps[k])) { c.deps = deps; effects.push(() => { c.off?.(); c.off = f(); }); } },
  };
  const alerts = []; const sent = []; let file = 0; let running = false;
  const recorder = {
    uri: null,
    prepareToRecordAsync: async () => {},
    record: () => { running = true; },
    stop: async () => { if (!running) return undefined; running = false; file += 1; recorder.uri = `file:///${file}.m4a`; return undefined; },
  };
  const mods = {
    react,
    'react-native': { Alert: { alert: (...a) => alerts.push(a) } },
    'expo-audio': {
      useAudioRecorder: () => recorder, setAudioModeAsync: async () => {},
      AudioModule: { getRecordingPermissionsAsync: async () => ({ granted: true }), requestRecordingPermissionsAsync: async () => ({ granted: true }) },
    },
    './voiceNotes': { MAX_VOICE_SECONDS: MAX, VOICE_RECORDING: {}, readVoiceNote: async (uri) => `note:${uri}` },
    './voiceHold': voiceHold, './trNow': { trNow: (k) => k }, './logError': { logError: () => {} },
  };
  const js = ts.transpileModule(read('lib/useHoldToRecord.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', js)((n) => { assert.ok(n in mods, n); return mods[n]; }, module, module.exports);
  let chat = 'chat:a'; let hook;
  const draw = () => { i = 0; effects = []; hook = module.exports.useHoldToRecord(async (x) => { sent.push([chat, x]); }, 'test', chat); effects.forEach((f) => f()); return hook; };
  const settle = async () => { for (let k = 0; k < 20; k += 1) await Promise.resolve(); draw(); };
  draw();
  return {
    alerts, sent,
    press: async () => { void hook.start(); await settle(); },
    lift: async () => { void hook.stop(); await settle(); },
    wait: async (ms) => { t.mock.timers.tick(ms); await settle(); },
    open: async (c) => { chat = c; draw(); await settle(); },
    hook: () => hook,
  };
}

test('a tap is not a voice note; a real hold is', () => {
  const t0 = 1_000_000;
  assert.equal(heldLongEnough(t0, t0 + 150), false);
  assert.equal(heldLongEnough(t0, t0 + MIN_VOICE_MS - 1), false);
  assert.equal(heldLongEnough(t0, t0 + MIN_VOICE_MS), true);
  assert.equal(heldLongEnough(t0, t0 + 5000), true);
  // Never started: not long enough, whatever the clock says.
  assert.equal(heldLongEnough(0, Date.now()), false);
});

test('the seconds in the pill: whole ones, up to the limit, the two times in one order in every language', () => {
  assert.equal(secondsHeld(0, 5000, 30), 0);
  assert.equal(secondsHeld(1000, 13_999, 30), 12);
  assert.equal(secondsHeld(1000, 99_000, 30), 30);
  assert.equal(voiceClock(12, 30), '\u20660:12 / 0:30\u2069');
  assert.equal(voiceClock(65, 90), '\u20661:05 / 1:30\u2069');
});

test('at the limit the note is sent by itself, once: the lift after it sends nothing', async (t) => {
  const h = holding(t);
  await h.press();
  assert.equal(h.hook().recording, true);
  await h.wait(12_000);
  assert.equal(h.hook().clock, voiceClock(12, MAX));
  await h.wait(MAX * 1000);
  assert.equal(h.sent.length, 1, 'sent at the limit, the finger still down');
  assert.deepEqual([h.hook().recording, h.hook().clock], [false, '']);
  await h.wait(5000);
  await h.lift();
  assert.equal(h.sent.length, 1);
  assert.deepEqual(h.alerts, []);
  // And the next note starts from zero.
  await h.press();
  assert.equal(h.hook().clock, voiceClock(0, MAX));
  await h.wait(3000);
  await h.lift();
  assert.equal(h.sent.length, 2);
});

test('let go before the limit: one note; the chat closed or changed meanwhile: none', async (t) => {
  const h = holding(t);
  await h.press();
  await h.wait(4000);
  await h.lift();
  await h.wait(MAX * 2000);
  assert.equal(h.sent.length, 1);
  await h.press();
  await h.wait(4000);
  await h.open('chat:b');
  await h.wait(MAX * 2000);
  await h.lift();
  assert.equal(h.sent.length, 1);
  await h.open('');
  await h.wait(MAX * 1000);
  assert.equal(h.sent.length, 1);
});

test("Android's stop without a file is a failed stop; iOS's empty answer is not", () => {
  assert.equal(stopFailed({ canRecord: false, isRecording: false, durationMillis: 120 }), true);
  assert.equal(stopFailed({ canRecord: false, isRecording: false, durationMillis: 3000, url: 'file:///x.m4a' }), false);
  assert.equal(stopFailed(undefined), false);
  assert.equal(stopFailed(null), false);
  assert.equal(stopFailed({}), false);
});

test('the alert ends with the reason, short', () => {
  assert.equal(failureCode({ code: 'permission-denied', name: 'FirebaseError', message: 'Missing or insufficient permissions.' }), ' (permission-denied)');
  assert.equal(failureCode({ code: 'ERR_AUDIO_RECORDER_ALREADY_PREPARED' }), ' (ERR_AUDIO_RECORDER_ALREADY_PREPARED)');
  assert.equal(failureCode({ code: 'no-file' }), ' (no-file)');
  // A plain Error has no code: its message says what happened.
  assert.equal(failureCode(new Error('readVoiceNote: empty recording')), ' (readVoiceNote: empty recording)');
  // A named error without a code: the name.
  const named = new Error('x'); named.name = 'NotAllowedError';
  assert.equal(failureCode(named), ' (NotAllowedError)');
  // Long reasons are cut, so the alert stays an alert.
  assert.equal(failureCode({ code: 'x'.repeat(100) }).length, 43);
  // Nothing known: nothing added.
  assert.equal(failureCode(undefined), '');
  assert.equal(failureCode({}), '');
  assert.equal(failureCode('boom'), ' (boom)');
});
