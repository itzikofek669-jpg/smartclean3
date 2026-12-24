#!/usr/bin/env node
/**
 * Did the tests of this commit pass? The first question of the Android build
 * (.github/workflows/build-android.yml), 24.12.2026: it is started by hand and
 * never looked, so an APK could be handed out from a commit whose tests had
 * failed, or were still running. One still running is waited for; one that did
 * not end well, or was never started, stops the build and says so.
 *
 *   GITHUB_SHA=… GITHUB_REPOSITORY=… GH_TOKEN=… node scripts/tests-passed.mjs
 */
import { spawnSync } from 'node:child_process';

const sha = process.env.GITHUB_SHA ?? '';
const repo = process.env.GITHUB_REPOSITORY ?? '';
/** test.yml may take 15 minutes, and waits for a machine first. */
const WAIT_MS = 20 * 60_000;
const EVERY_MS = Number(process.env.TESTS_PASSED_EVERY_MS) || 20_000;
/** How many answers in a row may be none at all: the build may be started in the moment after the push. */
const MISSES = 5;

const stop = (why) => { console.log(`::error::${why}`); process.exit(1); };

const until = Date.now() + WAIT_MS;
let misses = 0;
for (;;) {
  const r = spawnSync('gh', ['run', 'list', '--repo', repo, '--workflow', 'test.yml', '--commit', sha, '--limit', '1', '--json', 'status,conclusion,url'], { encoding: 'utf8', timeout: 60_000 });
  let run;
  try { run = r.status === 0 ? JSON.parse(r.stdout)[0] ?? 'none' : undefined; } catch { /* no answer */ }
  if (run?.status === 'completed') {
    if (run.conclusion !== 'success') stop(`The tests of ${sha.slice(0, 7)} ended in "${run.conclusion}", so no APK is built from it: ${run.url}`);
    console.log(`The tests of ${sha.slice(0, 7)} passed: ${run.url}`);
    break;
  }
  if (run?.status) misses = 0;
  else if (++misses > MISSES) stop(run ? `No tests ran for ${sha.slice(0, 7)}. Start them (gh workflow run test.yml --ref <the branch>) and build again when they pass.` : `GitHub did not say how the tests of ${sha.slice(0, 7)} went. ${(r.stderr ?? '').trim().slice(0, 300)}`);
  if (Date.now() > until) stop(`The tests of ${sha.slice(0, 7)} are still running after 20 minutes: ${run?.url ?? ''}`);
  console.log(run?.status ? `The tests of ${sha.slice(0, 7)} are still running: ${run.url}` : 'No answer yet, asking again.');
  await new Promise((done) => setTimeout(done, EVERY_MS));
}
