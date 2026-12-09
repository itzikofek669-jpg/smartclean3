import test from 'node:test';
import assert from 'node:assert/strict';
import { nextJob, dayWord } from '../.tsbuild/nextJob.mjs';

// 9.12.2026, 10:30 on the device's own clock.
const NOW = new Date(2026, 11, 9, 10, 30).getTime();
const job = (id, status, bookingDate, startTime, hours = 2) => ({ id, status, bookingDate, startTime, hours });

test('the next job is the earliest committed one that has not ended', () => {
  const list = [
    job('later', 'confirmed', '2026-12-12', '08:00'),
    job('tomorrow', 'confirmed', '2026-12-10', '14:00'),
    job('ended', 'confirmed', '2026-12-09', '07:00'),          // 07:00–09:00, over
    job('asked', 'pending', '2026-12-09', '12:00'),            // not hers yet
    job('dropped', 'cancelled', '2026-12-09', '11:00'),
    job('done', 'done', '2026-12-09', '11:00'),
    job('noTime', 'confirmed', '2026-12-09', ''),
  ];
  assert.equal(nextJob(list, NOW)?.id, 'tomorrow');
  // Running now (09:30–11:30) is still the next one, on her way or not.
  assert.equal(nextJob([...list, job('now', 'onway', '2026-12-09', '09:30')], NOW)?.id, 'now');
  assert.equal(nextJob([], NOW), null);
});

test('a job she started stays next past its hours, but not for days', () => {
  const started = job('started', 'active', '2026-12-09', '06:00', 2);   // booked to 08:00
  assert.equal(nextJob([job('x', 'confirmed', '2026-12-09', '15:00'), started], NOW)?.id, 'started');
  // Started last week and never closed: tomorrow's job is the next one.
  const forgotten = job('forgotten', 'active', '2026-12-01', '09:00', 3);
  assert.equal(nextJob([forgotten, job('tomorrow', 'confirmed', '2026-12-10', '14:00')], NOW)?.id, 'tomorrow');
  // Last night's, ended at 23:00 — still within the half day after.
  assert.equal(nextJob([job('late', 'active', '2026-12-08', '21:00', 2)], NOW)?.id, 'late');
});

test('no stated length counts as the booking default, not zero', () => {
  // 09:00 with no hours: the default two hours run to 11:00 — still on.
  assert.equal(nextJob([{ id: 'h', status: 'confirmed', bookingDate: '2026-12-09', startTime: '09:00' }], NOW)?.id, 'h');
});

test('today and tomorrow by the calendar, otherwise neither', () => {
  assert.equal(dayWord(job('a', 'confirmed', '2026-12-09', '23:00'), NOW), 'today');
  assert.equal(dayWord(job('b', 'confirmed', '2026-12-10', '00:00'), NOW), 'tomorrow');
  assert.equal(dayWord(job('c', 'confirmed', '2026-12-11', '08:00'), NOW), null);
  assert.equal(dayWord(job('d', 'confirmed', 'soon', '08:00'), NOW), null);
});
