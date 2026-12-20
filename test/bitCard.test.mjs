import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('a Bit payment line has no text: every chat that draws m.text draws the card first', () => {
  for (const f of ['app/home.tsx', 'app/profile.tsx', 'app/messages.tsx']) {
    const src = read(f);
    const bubbles = (src.match(/<T[^\n]*>\{(m|item)\.text\}<\/T>/g) ?? []).length;
    const cards = (src.match(/<BitCard /g) ?? []).length;
    assert.ok(bubbles > 0, f); assert.ok(cards >= bubbles, `${f}: ${bubbles} text bubbles, ${cards} Bit cards`);
  }
});
test('the pay button is the payer\'s, and only for a real Bit link', () => {
  const src = read('lib/BitCard.tsx');
  assert.match(src, /const pay = mine && isBitLink\(m\.bitLink\)/);
  assert.match(src, /Linking\.openURL\(BIT_URL\)/);
  for (const f of ['app/home.tsx', 'app/profile.tsx', 'app/messages.tsx']) assert.doesNotMatch(read(f), /bitpay\.co\.il\/\?/, f);
});
