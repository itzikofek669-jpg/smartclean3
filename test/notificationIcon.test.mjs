// The small icon Android puts beside every notification: it keeps only the
// picture's transparency and paints the rest white. The app's own icon has a
// full background, so every notification showed a white square (23.12.2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const root = new URL('../', import.meta.url);
const { expo } = JSON.parse(readFileSync(new URL('app.json', root), 'utf8'));
const plugin = expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-notifications');

/** The share of see-through pixels in an 8-bit RGBA picture. */
function seeThrough(png) {
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  assert.equal(png[24], 8, '8 bits a channel');
  assert.equal(png[25], 6, 'a picture with transparency (RGBA)');
  const parts = [];
  for (let at = 8; at < png.length;) {
    const size = png.readUInt32BE(at);
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT') parts.push(png.subarray(at + 8, at + 8 + size));
    at += size + 12;
  }
  const raw = inflateSync(Buffer.concat(parts)), row = width * 4;
  const px = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const how = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const left = x >= 4 ? px[y * row + x - 4] : 0;
      const up = y ? px[(y - 1) * row + x] : 0;
      const corner = x >= 4 && y ? px[(y - 1) * row + x - 4] : 0;
      const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
      const add = [0, left, up, (left + up) >> 1, a <= b && a <= c ? left : b <= c ? up : corner][how];
      px[y * row + x] = (raw[y * (row + 1) + 1 + x] + add) & 255;
    }
  }
  let clear = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 16) clear++;
  return clear / (width * height);
}

test('notifications have an icon of their own, drawn on a see-through ground', () => {
  assert.ok(plugin, 'expo-notifications is set up in app.json');
  assert.notEqual(plugin[1].icon, expo.icon);
  const clear = seeThrough(readFileSync(new URL(plugin[1].icon, root)));
  assert.ok(clear > 0.4 && clear < 0.95, `${Math.round(clear * 100)}% of the icon is see-through`);
});
