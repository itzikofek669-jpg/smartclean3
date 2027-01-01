// Words dark enough to read (Ofek, 24.12.2026, decision 8): the light blue, the blue
// and the green of texts, and the green under white words. The same table as on the
// website; the website's test measures its drawn screens.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TEXT } from '../.tsbuild/textColors.mjs';
import { contrast } from './contrast.mjs';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const FILES = ['app', 'lib'].flatMap((d) => fs.readdirSync(new URL(`../${d}/`, import.meta.url)).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`));
const GROUNDS = ['#FFFFFF', '#F4F8FD', '#FAF7F2', '#F1F5F9', '#F3F6FA', '#F0F4FF', '#E6F1FB', '#D1FAE5'];

test('every colour of the table reads on every ground, and white on its green', () => {
  assert.ok(contrast('#6B9DC2', '#FFFFFF') < 3, 'the measure itself: the old light blue is too pale');
  for (const [name, c] of Object.entries(TEXT)) for (const g of GROUNDS) assert.ok(contrast(c, g) >= 4.5, `${name} ${c} on ${g}: ${contrast(c, g).toFixed(2)}`);
  assert.ok(contrast('#FFFFFF', TEXT.green) >= 4.5);
  const teal = read('lib/FreeSlotSheet.tsx').match(/FREE_TEAL = '(#\w+)'/)[1];
  assert.ok(contrast('#FFFFFF', teal) >= 4.5, 'white on the turquoise of "התפנה לי מקום"');
});

// 1.1.2027: "מחק" and "דיווח" on their pale red, the price of a service on its pale orange.
test('red and amber words read on their own pale grounds, and no words in the old ones', () => {
  for (const g of ['#FEE2E2', '#FEF2F2']) assert.ok(contrast(TEXT.red, g) >= 4.5, g);
  for (const g of ['#FFF4E5', '#FEF3C7']) assert.ok(contrast(TEXT.amber, g) >= 4.5, g);
  const error = read('lib/LanguageContext.tsx').match(/const NORMAL_COLORS: AppColors = \{[\s\S]*?\berror:\s+'(#\w+)'/)[1];
  assert.ok(contrast(error, '#FFFFFF') >= 4.5, `${error}: words on white, and white words on it`);
  const lines = FILES.flatMap((f) => read(f).split('\n').map((l) => [f, l]));
  const old = lines.filter(([, l]) => /(?:[^a-zA-Z]color|[tT]extColor): ?[^,}]*?#(?:EF4444|C2660A)\b/i.test(l) || (/#(?:EF4444|F59E0B)\b/i.test(l) && /<T\b|[^a-zA-Z]color: ?'#fff'/i.test(l)));
  assert.deepEqual(old.map(([f, l]) => `${f}: ${l.trim().slice(0, 110)}`), []);
  // The red of words on white is too pale on the pale red.
  const pale = lines.filter(([, l]) => /#FEE2E2|#FEF2F2/i.test(l) && /[^a-zA-Z]color: ?[^,}]*?(?:#DC2626|[cC]\.error)\b/.test(l));
  assert.deepEqual(pale.map(([f, l]) => `${f}: ${l.trim().slice(0, 110)}`), []);
});

test('the palettes of the screens use the table, and high contrast keeps its own', () => {
  const palettes = read('lib/LanguageContext.tsx');
  const [normal, high] = ['NORMAL_COLORS', 'HC_COLORS'].map((n) => palettes.match(new RegExp(`const ${n}: AppColors = \\{([\\s\\S]*?)\\n\\};`))[1]);
  for (const [k, v] of [['textSub', 'lightBlue'], ['sub', 'lightBlue'], ['textMid', 'midBlue'], ['greenText', 'green']]) assert.match(normal, new RegExp(`\\b${k}:\\s+TEXT\\.${v},`), k);
  assert.match(high, /greenText:\s+'#005C00'/);
  for (const f of ['app/admin.tsx', 'app/support.tsx']) assert.match(read(f), /sub:\s+TEXT\.grey,/, f);
  assert.match(read('app/admin.tsx'), /red:\s+TEXT\.red,/);
});

/** A control that is off: "מחק" with nothing marked. */
const OFF = ["selectedMsgs.size > 0 ? '#fff' : '#94A3B8'"];
const OLD = '#(?:6B9DC2|5B8DB8|5C7A99|7A93B3|7C93AB|9AAFC4|7D97B2|378ADD|10B981|059669|16A34A|9CA3AF|94A3B8|3B82F6)\\b';

test('no words in the old pale colours', () => {
  const pale = new RegExp(`(?:[^a-zA-Z]color: ?|placeholderTextColor=)[^,}]*?(?:${OLD}|\\b[Cc](?:_DEFAULT)?\\.green\\b)`, 'i');
  const found = FILES.flatMap((f) => read(f).split('\n').filter((l) => pale.test(OFF.reduce((s, x) => s.replace(x, ''), l))).map((l) => `${f}: ${l.trim().slice(0, 110)}`));
  assert.deepEqual(found, []);
});

test('white words stand on the dark green; the bright one is for dots and switches', () => {
  const bright = /backgroundColor: ?(?:[^,}'"]*\? ?)?(?:'#(?:10B981|16A34A|059669|0E9F6E)'|\b[Cc](?:_DEFAULT)?\.green\b)/i;
  const found = FILES.flatMap((f) => read(f).split('\n').filter((l) => bright.test(l)).map((l) => l.trim().match(/^\w+/)?.[0] ?? l.trim()));
  // The two "on" dots and the switch of the profile.
  assert.deepEqual(found.sort(), ['dashLiveDot', 'onlineDot', 'statusToggleOn']);
});
