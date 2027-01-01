// What Android alone does otherwise (24.12.2026): the room under the clock when the
// code was woken by an alert before any screen was open, a map pin that keeps its
// old picture, and the sound of a notification channel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import { cut } from './miniReact.mjs';
import { compileTsx, h, loadLib, mount } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const SCREENS = fs.readdirSync(new URL('../app', import.meta.url)).filter((f) => f.endsWith('.tsx')).map((f) => `app/${f}`);

test('the room under the clock: the inset, or the constant where there is none; on an iPhone the inset', () => {
  const room = (OS, inset, constant) => loadLib('lib/topInset.ts', { 'react-native': { Platform: { OS }, StatusBar: { currentHeight: constant } } }).topInset({ top: inset });
  assert.equal(room('android', 24, 0), 24, 'woken by an alert: the constant is 0 for good');
  assert.equal(room('android', 0, 24), 24, 'the window does not go under the bar');
  assert.equal(room('android', 24, 24), 24, 'once, not twice');
  assert.equal(room('android', 28, 70.5), 28, 'a tablet opened standing and turned: the constant is of the standing one for good (1.1.2027)');
  assert.equal(room('android', 70.5, 28), 70.5, 'and opened lying');
  assert.equal(room('android', 0, undefined), 0);
  assert.equal(room('ios', 47, undefined), 47);
});

test('…on every screen: none reads the constant by itself, for the bar above or for the buttons below', () => {
  for (const f of SCREENS) assert.doesNotMatch(read(f), /StatusBar\.currentHeight|get\('screen'\)\.height/, f);
  for (const f of ['home', 'profile', 'messages', 'diary', 'support', 'admin', 'providers', 'login']) assert.match(read(`app/${f}.tsx`), /[ (?]topInset\(insets\)/, f);
});

test('a provider\'s pin: blue for everyone while a day is chosen, and drawn again when its colour changes', () => {
  const home = read('app/home.tsx');
  const src = cut(home, 'function CleanerMapMarker(', '\n}\n', 'the pin');
  const timers = [];
  const pin = mount((hooks) => new Function('React', 'useAppColors', 'Marker', 'View', 'setTimeout', 'clearTimeout', 'h', `${compileTsx(src, ts.ModuleKind.ESNext)} return CleanerMapMarker;`)(
    hooks, () => ({ blue: 'blue', white: 'white' }), 'Marker', 'View', (fn) => timers.push(fn), (id) => { timers[id - 1] = null; }, h,
  ), { c: { lat: 1, lng: 2, available: false }, free: false, isSel: false, onPress() {} });
  const looks = () => { const all = pin.all(); return [all.find((e) => e.type === 'View').props.style.backgroundColor, all.find((e) => e.type === 'Marker').props.tracksViewChanges]; };
  const time = () => { timers.splice(0).forEach((fn) => fn?.()); pin.draw(); };
  assert.deepEqual(looks(), ['#EF4444', true]);
  time();
  assert.deepEqual(looks(), ['#EF4444', false], 'drawn, and left alone');
  pin.set({ free: true });
  assert.deepEqual(looks(), ['blue', true], 'a day is chosen: he is free then');
  pin.set({ free: false });
  assert.deepEqual(looks(), ['#EF4444', true], 'and back, before the blue was drawn');
  time();
  pin.set({ c: { lat: 1, lng: 2, available: true } });
  assert.deepEqual(looks(), ['blue', true], 'his job is over while the map is open');
  time();
  pin.set({ c: { lat: 1, lng: 2, available: true } });
  assert.deepEqual(looks(), ['blue', false], 'nothing on it changed');
  assert.match(home, /<CleanerMapMarker\s+key=\{c\.id\}\s+c=\{c\}\s+free=\{whenOn\}/);
});

test('a pin on the map is named: a provider by name and price, a job by its town and pay, never its address', () => {
  const home = read('app/home.tsx');
  const drawn = (name, props) => {
    const src = name === 'JobMapMarker' ? cut(home, 'const JobMapMarker = React.memo(', '\n});\n', name) : cut(home, `function ${name}(`, '\n}\n', name);
    const pin = mount((hooks) => new Function('React', 'useAppColors', 'Marker', 'View', 'setTimeout', 'clearTimeout', 'h', 'JOB_SELECTED', 'JOB_SELECTED_HALO', `${compileTsx(src, ts.ModuleKind.ESNext)} return ${name};`)(
      { ...hooks, memo: (f) => f }, () => ({}), 'Marker', 'View', () => 1, () => {}, h, '', '',
    ), props);
    return pin.all().find((e) => e.type === 'Marker').props.accessibilityLabel;
  };
  assert.equal(drawn('CleanerMapMarker', { c: { lat: 1, lng: 2 }, free: true, isSel: false, label: 'דנה · ₪70/שעה', onPress() {} }), 'דנה · ₪70/שעה');
  assert.equal(drawn('JobMapMarker', { id: 'j', lat: 1, lng: 2, urgent: false, isSel: false, label: 'חיפה · ₪300', onPick() {} }), 'חיפה · ₪300');
  const jobPinLabel = new Function('cityShown', 'cityFromAddress', 'CITY_COORDS', 'trLang', `${compileTsx(cut(home, 'function jobPinLabel(', '\n}\n', 'the words'), ts.ModuleKind.ESNext)} return jobPinLabel;`)(
    (x) => x, (x) => x.split(', ').pop(), {}, () => 'he');
  assert.equal(jobPinLabel({ address: 'הרצל 5, חיפה', total: 300, pricePerHour: 75 }), 'חיפה · ₪300');
  assert.equal(jobPinLabel({ addrCity: 'חיפה', maxPrice: 80 }), 'חיפה · ₪80');
  // Both are given theirs where the map is drawn, and the pictures of a job have a name each.
  assert.match(cut(home, '<JobMapMarker', '/>', 'the pin'), /label=\{jobPinLabel\(j\)\}/);
  assert.match(cut(home, '<CleanerMapMarker', '/>', 'the pin'), /label=\{`\$\{c\.name/);
  assert.match(home, /onPress=\{\(\) => setEnlargedPhoto\(uri\)\} accessibilityRole="button" accessibilityLabel=\{`\$\{t\.viewPhotos\} \$\{pi \+ 1\}`\}/);
});

test('the channels ring with the phone\'s own sound: none is named, and none is silent', () => {
  const made = {};
  loadLib('lib/notifChannels.ts', {
    'react-native': { Platform: { OS: 'android' } },
    'expo-notifications': { AndroidImportance: { DEFAULT: 5, HIGH: 6, MAX: 7 }, setNotificationChannelAsync: async (id, c) => { made[id] = c; } },
  }).setupNotificationChannels('he');
  assert.deepEqual(Object.keys(made).sort(), ['default', 'messages', 'urgent']);
  for (const [id, c] of Object.entries(made)) {
    assert.ok(!('sound' in c), id);
    assert.ok(c.importance >= 6, id);
  }
});

test('the two buttons of a job on the board: a long word gets smaller, and is not cut', () => {
  const texts = SCREENS.flatMap((f) => [...read(f).matchAll(/<T style=\{s\.jobBtn(?:Primary|Ghost)Text\}[^>]*>/g)].map((m) => m[0]));
  assert.ok(texts.length >= 2, `${texts.length} found`);
  for (const x of texts) assert.match(x, /numberOfLines=\{1\} adjustsFontSizeToFit minimumFontScale=\{0\.\d+\}/, x);
});
