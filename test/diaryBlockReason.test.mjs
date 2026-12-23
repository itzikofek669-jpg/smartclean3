// What a blocked time is for is written on it in the work diary (Ofek,
// 23.12.2026): on a block of half an hour the hours took the only line, and the
// reason was drawn under them, cut off.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../app/diary.tsx', import.meta.url), 'utf8');

/** The height the diary gives a block, and how it is drawn, with the file's own lines. */
const drawn = (hours, kind = 'private', k = 1) => {
  const line = (re) => { const m = src.match(re); assert.ok(m, String(re)); return m[1]; };
  const HOUR_H = Number(line(/const HOUR_H = (\d+);/));
  const h = new Function('top', 's', 'shown', `return ${line(/const h = (Math\.max\(26, top\(shown\) - top\(s\) - 4\));/)};`)((m) => (m / 60) * HOUR_H, 0, hours * 60);
  const tall = new Function('h', `return ${line(/const tall = (h >= \d+);/)};`)(h);
  const short = new Function('h', `return ${line(/const short = (h < \d+);/)};`)(h);
  const lines = new Function('it', 'h', 'tall', 'k', `return ${line(/const titleLines = (it\.kind === 'private' && tall \? .*?);\n/)};`)({ kind }, h, tall, k);
  return { h, tall, short, lines };
};

test('half an hour: the hours and the reason share its one line', () => {
  assert.equal(drawn(0.5).short, true);
  assert.equal(drawn(0.5).tall, false);
  // The reason is in the hours' own row then, and the second row is not drawn.
  const row = src.slice(src.indexOf('`\\u202A${it.startTime}–${end}\\u202C`}'));
  assert.match(row, /^[^\n]*\n\s*<\/T>\s*\{short && <T [^>]*numberOfLines=\{1\}>\{title\}<\/T>\}/);
  assert.match(row, /\{!short && <View [\s\S]*?numberOfLines=\{titleLines\}>\{title\}<\/T>/);
});

test('from an hour up it has a line of its own, and a long reason more of them', () => {
  assert.deepEqual([1, 1.5, 2, 3, 6].map((x) => drawn(x).short), [false, false, false, false, false]);
  assert.deepEqual([1, 1.5, 2, 3, 6].map((x) => drawn(x).lines), [1, 1, 2, 3, 3]);
  // A client's job keeps one line: her name and town.
  assert.equal(drawn(6, 'app').lines, 1);
  // Larger text, the app's or the phone's: only the lines that fit whole.
  assert.match(src, /const k = textScale \* PixelRatio\.getFontScale\(\);/);
  assert.deepEqual([1, 2, 3, 6].map((x) => drawn(x, 'private', 1.3).lines), [1, 1, 3, 3]);
  assert.deepEqual([1, 2, 3, 6].map((x) => drawn(x, 'private', 1.69).lines), [1, 1, 2, 3]);
});

test('two in one half hour: the reason is there, the hours only for a screen reader', () => {
  assert.match(src, /const noHours = short && n > 1 && it\.kind === 'private';/);
  assert.match(src, /accessibilityLabel=\{noHours \? `\$\{it\.startTime\}–\$\{end\} \$\{title\}` : undefined\}/);
});
