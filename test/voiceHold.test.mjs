import test from 'node:test';
import assert from 'node:assert/strict';
import { MIN_VOICE_MS, heldLongEnough, stopFailed, failureCode } from '../.tsbuild/voiceHold.mjs';

test('a tap is not a voice note; a real hold is', () => {
  const t0 = 1_000_000;
  assert.equal(heldLongEnough(t0, t0 + 150), false);
  assert.equal(heldLongEnough(t0, t0 + MIN_VOICE_MS - 1), false);
  assert.equal(heldLongEnough(t0, t0 + MIN_VOICE_MS), true);
  assert.equal(heldLongEnough(t0, t0 + 5000), true);
  // Never started: not long enough, whatever the clock says.
  assert.equal(heldLongEnough(0, Date.now()), false);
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
