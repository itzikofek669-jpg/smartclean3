// The sign-in server that never answers (lib/authWait, shared with the website).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AUTH_WAIT_MS, fetchWithAuthLimit, limitAuthWait } from '../.tsbuild/authWait.mjs';

const LOOKUP = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=k';
const TOKEN = 'https://securetoken.googleapis.com/v1/token?key=k';
const LOCAL = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=k';
/** A server that takes the request and never answers. */
const silent = (_url, init) => new Promise((_, no) => init?.signal?.addEventListener('abort', () => no(new Error('aborted'))));
const outcome = (p, ms) => Promise.race([p.then(() => 'answered', () => 'gave up'), new Promise((r) => setTimeout(() => r('waiting'), ms))]);

test('the two questions asked at every start are given up on; nothing else is', async () => {
  const f = fetchWithAuthLimit(silent, 20);
  for (const url of [LOOKUP, TOKEN, LOCAL, new URL(LOOKUP), { url: TOKEN }]) assert.equal(await outcome(f(url, { method: 'POST' }), 300), 'gave up', String(url.url ?? url));
  for (const url of [
    'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=k', 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=k',
    'https://identitytoolkit.googleapis.com/v1/accounts:update?key=k', 'https://firestore.googleapis.com/google.firestore.v1.Firestore/Listen/channel',
    'https://am-clean-notify.amclean.workers.dev/notify', '/profile?next=/accounts:lookup-page',
  ]) assert.equal(await outcome(f(url), 60), 'waiting', url);
});

test('an answer comes back as it is, with what was asked', async () => {
  const seen = [];
  const f = fetchWithAuthLimit(async (url, init) => { seen.push([url, init]); return 'the answer'; }, 20);
  assert.equal(await f(LOOKUP, { method: 'POST', headers: { a: '1' }, body: '{}' }), 'the answer');
  assert.equal(await f('/x'), 'the answer');
  const [[url, init], other] = seen;
  assert.equal(url, LOOKUP);
  assert.deepEqual([init.method, init.headers, init.body], ['POST', { a: '1' }, '{}']);
  assert.ok(init.signal);
  assert.deepEqual(other, ['/x', undefined]);
  const own = new AbortController();
  await f(TOKEN, { signal: own.signal });
  assert.equal(seen[2][1].signal, own.signal);   // a limit of its caller's stays
});

test('it is put in once, and before sign-in starts', async () => {
  const before = globalThis.fetch;
  limitAuthWait(); const once = globalThis.fetch;
  limitAuthWait();
  assert.notEqual(once, before);
  assert.equal(globalThis.fetch, once);
  globalThis.fetch = before; delete globalThis.authWaitLimited;
  assert.ok(AUTH_WAIT_MS >= 8000 && AUTH_WAIT_MS <= 15000);
  const setup = readFileSync(new URL('../lib/firebase.ts', import.meta.url), 'utf8');
  assert.ok(setup.indexOf('\nlimitAuthWait();') > 0);
  assert.ok(setup.indexOf('\nlimitAuthWait();') < setup.indexOf('export const auth ='));
});
