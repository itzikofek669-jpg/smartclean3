// A window wider than a phone (Ofek's decision 43, 25.12.2026: iPhone, iPad and
// computer): lib/wide, the app's own window (lib/AppWindow), and the lines of the
// screens that go by them, run as they are. Under 560 all of it is the phone's
// layout of before: said here as it was written then, number by number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';
import * as retention from '../.tsbuild/retention.mjs';
import * as providerPrice from '../.tsbuild/providerPrice.mjs';
import * as traits from '../.tsbuild/cleanerTraits.mjs';
import * as wide from '../.tsbuild/wide.mjs';
import * as textColors from '../.tsbuild/textColors.mjs';
import * as accessibilityStatement from '../.tsbuild/accessibilityStatement.mjs';
import { stripEmoji } from '../.tsbuild/jobUtils.mjs';
import { trNow } from '../.tsbuild/trNow.mjs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { elements, h, loadLib, mount, parts, screenPart } from './drawn.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const SITE = process.env.SITE_REPO ?? path.resolve(APP, '..', 'A-M-Clean');
const read = (p) => fs.readFileSync(path.join(APP, p), 'utf8');
const FILES = ['app', 'lib'].flatMap((d) => fs.readdirSync(path.join(APP, d), { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
const home = read('app/home.tsx');
const profile = read('app/profile.tsx');
const flat = (s) => Object.assign({}, ...[s].flat(9).filter(Boolean));
const PHONES = [320, 360, 375, 393, 440, 559];
const INSETS = { top: 59, bottom: 34, left: 0, right: 0 };
const COLORS = new Proxy({}, { get: (_t, k) => `c.${String(k)}` });

/** An expression of a screen, on `env`. */
const run = (code, env) => new Function(...Object.keys(env), ts.transpileModule(`const out = (${code}\n);`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText + 'return out;')(...Object.values(env));
/** The opening of every <tag> in a file, and what its `name` is given. */
function* openings(file, tag) {
  const src = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const walk = function* (n) { if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && n.tagName.getText() === tag) yield n; for (const c of n.getChildren()) yield* walk(c); };
  yield* walk(src);
}
const attr = (open, name) => {
  const a = open.attributes.properties.find((p) => p.name?.getText() === name);
  return a && (a.initializer ? a.initializer.getText().replace(/^\{([\s\S]*)\}$/, '$1') : 'true');
};

// ── The numbers ─────────────────────────────────────────────────────────────

test('the numbers: a phone has the whole window, a tablet one column, a wide window three cards', () => {
  const at = (w, height = 1000) => [wide.columnWidth(w), wide.windowColumn(w), wide.cardColumns(w), wide.mapHeight(w, height, false), wide.mapHeight(w, height, true)];
  assert.deepEqual(Object.fromEntries([320, 375, 440, 559, 560, 744, 820, 1023, 1024, 1180, 1376].map((w) => [w, at(w)])), {
    320: [320, 320, 1, 205, 205], 375: [375, 375, 1, 205, 205], 440: [440, 440, 1, 205, 205], 559: [559, 559, 1, 205, 205],
    560: [540, 540, 1, 205, 205], 744: [540, 540, 1, 205, 205], 820: [540, 540, 1, 205, 205], 1023: [540, 540, 1, 205, 205],
    1024: [1024, 760, 3, 240, 200], 1180: [1080, 760, 3, 240, 200], 1376: [1080, 760, 3, 240, 200],
  });
  assert.deepEqual([wide.mapHeight(1180, 820, false), wide.mapHeight(1180, 820, true)], [820 * 0.26, 820 * 0.24], 'a low window: a share of it');
  for (const w of PHONES) for (const height of [568, 667, 844, 932]) assert.equal(wide.mapHeight(w, height, false), height * 0.205, 'as it was: H * 0.205');
  // Three cards, the two gaps and the edges fill the column and never pass it, or the row would wrap.
  for (const w of [1024, 1100, 1180, 1376]) {
    const row = 3 * wide.cardWidth(w) + 2 * wide.CARD_GAP + 2 * wide.LIST_EDGE;
    assert.ok(row <= wide.columnWidth(w) && row > wide.columnWidth(w) - 3, `${w}: ${row}`);
  }
});

test('under 560 a phone\'s sheet, form and card are given nothing', () => {
  for (const w of PHONES) {
    assert.deepEqual([wide.sheetBox(w), wide.formCol(w), wide.smallCard(w)], [null, null, null], String(w));
    assert.deepEqual([wide.sheetHost(w), wide.sheetAway(w)], [{ justifyContent: 'flex-end' }, { flex: 1 }], 'as they were written in each sheet');
  }
  // The pages' column is there on every width: 100% of a phone, and no margin of its own.
  assert.deepEqual(wide.PAGE_COL, { width: '100%', maxWidth: 760, alignSelf: 'center' });
  assert.deepEqual(wide.sheetHost(560), { justifyContent: 'center' });
  assert.equal(wide.sheetBox(560).maxWidth, 480);
  // Every corner by its name: a sheet names its two upper ones, and a named corner wins over `borderRadius`.
  assert.deepEqual(Object.entries(wide.sheetBox(820)).filter(([k]) => /Radius/.test(k)), ['TopStart', 'TopEnd', 'BottomStart', 'BottomEnd'].map((k) => [`border${k}Radius`, 24]));
});

test('the same numbers as the website\'s own stylesheet', { skip: fs.existsSync(path.join(SITE, 'package.json')) ? false : `website repo not found at ${SITE}` }, () => {
  const css = fs.readFileSync(path.join(SITE, 'src/styles/global.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  /** What `selector` says of `prop` inside a rule that starts so. */
  const says = (media, selector, prop) => {
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const found = [...css.matchAll(new RegExp(`${esc(media)} \\{([\\s\\S]*?)\\n\\}|${esc(media)} \\{([^\\n]*)\\}\\n`, 'g'))].map((m) => m[1] ?? m[2])
      .flatMap((body) => [...body.matchAll(new RegExp(`(?:^|[\\s,}])${esc(selector)}(?:,[^{]*)? \\{([^}]*)\\}`, 'g'))].map((m) => m[1].match(new RegExp(`(?:^|[;\\s])${prop}: ([^;]+)`))?.[1])).filter(Boolean);
    return found[0];
  };
  const mid = `@media (min-width: ${wide.MID}px)`, big = `@media (min-width: ${wide.WIDE}px)`;
  assert.equal(says(mid, '.app-content', 'max-width'), `${wide.columnWidth(820)}px`);
  assert.equal(says(big, '.app-content', 'max-width'), `${wide.columnWidth(1376)}px`);
  assert.equal(says(big, '.home-map', 'height'), 'min(26vh, 240px)');
  assert.equal(says(big, '.jobs-map', 'height'), 'min(24vh, 200px)');
  assert.equal(says(`${big} and (not (pointer: coarse))`, '.cprof-scroll > .cprof-card', 'max-width'), `${wide.windowColumn(1376)}px`);
  assert.equal(css.match(/\.profile-stats, \.profile-body \{ max-width: (\d+)px/)?.[1], String(wide.PAGE_COL.maxWidth));
  assert.equal(css.match(/\n\.sheet \{[^}]*max-width: (\d+)px/)?.[1], String(wide.sheetBox(820).maxWidth));
  assert.equal(css.match(/max-width: 460px/g)?.length > 0 && wide.FORM_COL.maxWidth, 460);
  assert.equal(says(mid, '.app-content', 'border-inline') ?? css.match(/border-inline: (1px solid #\w+)/)?.[1], '1px solid #B9D2EA');
  assert.match(css, /#CBDFF2/i, 'the colour beside the column');
});

// ── Read as it is now, never once ───────────────────────────────────────────

test('no file reads the window once, when it is loaded', () => {
  // Not the file whose work is to correct it, at every layout, nor the one that reads the screen beside it at every drawing.
  for (const f of FILES.filter((x) => !['lib/realWindow.ts', 'lib/ownWindow.ts'].includes(x))) assert.doesNotMatch(read(f), /Dimensions\.get\(|\bDimensions\b(?=[,\s]*[^}]*\} from 'react-native')/, f);
});

test('the menu stands at the window\'s edge also after an iPad is turned', () => {
  let win = { width: 1180, height: 820 };
  let flipSide = false;
  const src = cut(home, 'function DrawerMenu(', '\n}\n', 'the menu');
  const style = new Proxy({}, { get: (_t, k) => ({ at: String(k) }) });
  const names = ['Modal', 'ModalBackHandler', 'TouchableOpacity', 'View', 'T', 'Image', 'ScrollView', 'MaterialIcons', 'SoundToggle', 'AlertsSwitch'];
  const env = {
    PANEL_W: Number(home.match(/const PANEL_W = (\d+);/)[1]), useWindowDimensions: () => win, Animated: { View: 'Animated.View', spring: () => ({ start() {} }), timing: () => ({ start() {} }) },
    useAnimatedValue: () => ({ setValue() {} }), useLanguage: () => ({ t: translations.he, lang: 'he', setLang() {}, flipSide, setFlipSide() {}, isRTL: true }),
    useAppColors: () => COLORS, createS: () => style, createDS: () => style, rtlRows: (x) => x, useSafeAreaInsets: () => INSETS, Platform: { OS: 'ios' }, trNow: (k) => k, require: () => 1,
    ...Object.fromEntries(names.map((n) => [n, n])),
  };
  const menu = mount((hooks) => screenPart(src, 'DrawerMenu', { ...env, ...hooks }), { visible: true, onClose() {}, visitor: true });
  const at = () => flat(menu.all().find((e) => e.type === 'Animated.View').props.style).start;
  assert.equal(at(), 910);
  win = { width: 820, height: 1180 };
  menu.draw();
  assert.equal(at(), 550, 'turned');
  for (const w of PHONES) { win = { width: w, height: 800 }; menu.draw(); assert.equal(at(), w - 270, 'a phone: W - PANEL_W, as it was'); }
  flipSide = true;
  assert.equal((menu.draw(), at()), 0);
});

test('an iPad turned while an alert closes: the width that was laid out is the one every screen hears', async () => {
  const room = (OS = 'ios', state = 'active') => {
    let win = { width: 834, height: 1194, scale: 2, fontScale: 1 };
    const sets = [];
    const Dimensions = { get: (k) => (k === 'window' ? win : { width: 834, height: 1194, screen: true }), set: (d) => { sets.push(d); win = d.window; } };
    const app = { currentState: state };
    const rig = mount((hooks) => {
      const { useRealWindow } = loadLib('lib/realWindow.ts', { react: { __esModule: true, default: {}, ...hooks }, 'react-native': { AppState: app, Dimensions, Platform: { OS }, useWindowDimensions: () => win } });
      return () => h('Root', { onLayout: useRealWindow() });
    }, {});
    const laid = (width, height) => rig.all()[0].props.onLayout({ nativeEvent: { layout: { width, height } } });
    return { rig, sets, laid, app, late: (w) => { win = { ...win, width: w }; rig.draw(); }, now: () => win };
  };
  const it = room();
  it.laid(834, 1194);
  assert.equal(it.sets.length, 0, 'they agree: nothing is said');
  it.laid(1194, 834);
  assert.deepEqual(it.now(), { width: 1194, height: 834, scale: 2, fontScale: 1 }, 'turned and not heard: told, with the scale and the text size as they were');
  // The old width once more, late, after the layout.
  it.late(834);
  await new Promise((r) => setTimeout(r, 450));
  assert.equal(it.now().width, 1194, 'a late old word does not stay');
  const android = room('android');
  android.laid(1194, 834);
  assert.equal(android.sets.length, 0, 'Android hears the turn, and its root also shrinks for the keyboard');
  const away = room('ios', 'background');
  away.laid(1194, 834);
  assert.equal(away.sets.length, 0, 'the pictures iOS takes in the background are not a turn');
});

// ── The column of the screens ───────────────────────────────────────────────

test('the screens stand in a column, in the same two views at every width: nothing is drawn anew when an iPad turns', () => {
  const layout = read('app/_layout.tsx');
  let width = 375, highContrast = false;
  const heard = () => {};
  const styles = run(`{${layout.match(/\n(  around: [^\n]*\n  column: [^\n]*\n)/)[1]}}`, {});
  const rig = mount(() => screenPart(cut(layout, 'function Column(', '\n}\n', 'the column'), 'Column', {
    ...wide, useWindowDimensions: () => ({ width, height: 800 }), useLanguage: () => ({ highContrast }), useAppColors: () => COLORS, View: 'View', ls: styles, useRealWindow: () => heard, Platform: { OS: 'ios' }, SafeAreaProvider: 'SafeAreaProvider',
  }), { children: h('Stack', {}) });
  const seen = (w) => { width = w; rig.draw(); const all = rig.all(); return { tree: all.map((e) => [e.type, e.key, e.props.collapsable]), outer: flat(all[0].props.style), inner: flat(all[1].props.style) }; };
  const phone = seen(375);
  assert.deepEqual(phone.outer, { flex: 1 });
  assert.equal(rig.all()[0].props.onLayout, heard, 'the root view tells its real width (lib/realWindow)');
  assert.deepEqual(phone.inner, { flex: 1, width: '100%', alignSelf: 'center' }, 'the whole window, and no line');
  assert.deepEqual(phone.tree, [['View', null, false], ['View', null, false], ['Stack', null, undefined]]);
  for (const [w, col] of [[559, undefined], [560, 540], [820, 540], [1023, 540], [1024, 1024], [1180, 1080]]) {
    const it = seen(w);
    assert.deepEqual(it.tree, phone.tree, `${w}: the same views`);
    assert.equal(it.inner.maxWidth, col, String(w));
    assert.equal(it.outer.backgroundColor, col && '#CBDFF2');
    assert.equal(Object.keys(it.inner).some((k) => /^(border|padding|margin)/.test(k)), false, 'nothing that takes from the width');
  }
  highContrast = true;
  const dark = seen(1180);
  assert.deepEqual([dark.outer.backgroundColor, dark.inner.outlineColor], ['c.bg', 'c.blueBorder']);
  // Around the screens alone: the locks after it cover the whole window.
  assert.match(layout, /<Column>\s*<Stack screenOptions=\{stackLook\} \/>\s*<\/Column>/);
  for (const gate of ['LocationGate', 'EmailVerifyGate', 'VersionGate']) assert.ok(layout.indexOf(`<${gate}`) > layout.indexOf('</Column>'), gate);
});

test('the clock is white over a phone\'s blue header, and dark over the pale sides of a column', () => {
  let width = 375;
  const clock = mount(() => loadLib('lib/HeaderClock.tsx', { react: {}, 'react-native': parts({ useWindowDimensions: () => ({ width, height: 800 }) }) }).default, { color: 'blue' });
  const at = (w) => { width = w; clock.draw(); const { children: _c, ...p } = clock.all()[0].props; return p; };
  for (const w of [...PHONES, 1024, 1080]) assert.deepEqual(at(w), { barStyle: 'light-content', backgroundColor: 'blue' }, String(w));
  for (const w of [560, 820, 1180, 1376]) assert.equal(at(w).barStyle, 'dark-content', String(w));
  for (const f of ['profile', 'messages', 'diary', 'support', 'admin']) assert.match(read(`app/${f}.tsx`), /<HeaderClock color=\{C\.blueDark\} \/>/, f);
});

// ── The home list ───────────────────────────────────────────────────────────

const LIST = [...openings('app/home.tsx', 'FlatList')].find((o) => attr(o, 'ref') === 'flatListRef');
const listAt = (cols, over = {}) => {
  const env = { cols, CARD_GAP: wide.CARD_GAP, LIST_EDGE: wide.LIST_EDGE, CardRow: 'CardRow', drawerRoom: 0, visitor: false, insets: INSETS, TAB_BAR_CONTENT_HEIGHT: 60, ...over };
  return Object.fromEntries(['key', 'numColumns', 'columnWrapperStyle', 'CellRendererComponent', 'contentContainerStyle', 'removeClippedSubviews'].map((k) => [k, run(attr(LIST, k), env)]));
};

test('the list: one card in a row as it was; three from 1024, on a new list, with their rows not clipped', () => {
  const { key, ...one } = listAt(1);
  assert.deepEqual(one, {
    numColumns: 1, columnWrapperStyle: undefined, CellRendererComponent: undefined, removeClippedSubviews: true,
    contentContainerStyle: { padding: 10, gap: 10, paddingBottom: 34 + 60 + 16 },
  }, 'as it was');
  const three = listAt(3, { drawerRoom: 200 });
  assert.notEqual(three.key, key, 'react-native throws when the number of columns changes on a live list');
  assert.deepEqual([three.numColumns, three.CellRendererComponent, three.removeClippedSubviews], [3, 'CardRow', false]);
  assert.deepEqual(three.columnWrapperStyle, { flexDirection: 'row-reverse', gap: 14 }, 'the first card right in Hebrew');
  assert.equal(three.contentContainerStyle.paddingBottom, 200 + 34 + 60 + 16);
  // A card is its own width in the row, also alone in the last one.
  const inRow = (cols, winW) => run(cut(home, 'const inRow = ', ';\n', 'a card in its row').replace('const inRow = ', '').replace(/;\s*$/, '').replace(/<View style=\{\{ width: cardWidth\(winW\) \}\}>\{card\}<\/View>/, "h('View', { style: { width: cardWidth(winW) } }, card)"), { cols, winW, h, cardWidth: wide.cardWidth });
  const card = h('Card', {});
  assert.equal(inRow(1, 375)(card), card, 'a phone: the card itself, in no view of ours');
  assert.deepEqual(inRow(3, 1180)(card).props.style, { width: Math.floor((1080 - 20 - 28) / 3) });
  assert.match(home, /const cols = cardColumns\(winW\);/);
});

test('a card is scrolled to by its row, everywhere, and a row that is gone does not throw', () => {
  const asked = [];
  const list = { scrollToIndex: (x) => { asked.push(x); if (x.index > 9) throw new Error('scrollToIndex out of range'); } };
  const src = `function Lines() { ${cut(home, 'const scrollToRow = ', '}, []);', 'the row')} ${cut(home, 'const scrollToCard = ', '\n', 'the card')} keep({ scrollToRow, scrollToCard }); return null; }`;
  const lines = (cols) => {
    let out;
    mount((hooks) => screenPart(src, 'Lines', { React: hooks, cols, flatListRef: { current: list }, keep: (x) => { out = x; } }), {});
    return out;
  };
  lines(3).scrollToCard(20, 0.15);
  assert.deepEqual(asked.pop(), { index: 6, animated: true, viewPosition: 0.15 });
  lines(1).scrollToCard(7, 0);
  assert.deepEqual(asked.pop(), { index: 7, animated: true, viewPosition: 0 }, 'a phone: the card is the row');
  lines(1).scrollToCard(20, 0);
  assert.equal(asked.length, 1, 'past the end: asked, and nothing falls');
  assert.equal(home.split('scrollToIndex(').length, 2, 'nobody else asks for a place by itself');
  assert.equal(home.match(/scrollToCard\((?:idx)/g).length, 3, 'the chosen card, the chosen job, the pin');
  // The failure says a row already.
  assert.match(attr(LIST, 'onScrollToIndexFailed'), /scrollToRow\(info\.index, 0\.15\)/);
});

test('the open card of three reaches over the row below: that row under it, and room under the last ones', () => {
  let open = 'c4';
  const row = (item) => mount(() => screenPart(cut(home, 'function CardRow(', '\n}\n', 'a row'), 'CardRow', { React: { useContext: () => open }, OpenCard: {}, View: 'View' }), { item, cellKey: 'k', index: 1, style: { gap: 1 }, onLayout: 'l', children: 'x' });
  const above = (item) => flat(row(item).all()[0].props.style).zIndex;
  assert.equal(above([{ id: 'c3' }, { id: 'c4' }]), 1);
  assert.equal(above([{ id: 'c5' }]), undefined);
  assert.equal(row([{ id: 'c5' }]).all()[0].props.onLayout, 'l', 'what the list measures by is passed on');
  open = null;
  assert.equal(above([{ _id: 'job' }]), undefined, 'a job has no id, and none is open');
  const room = (cols, selected, n, myRole = 'client') => screenPart(`function Room() { ${cut(home, 'const openRow = ', ';', 'its row')} ${cut(home, 'const drawerRoom = ', ';', 'the room')} return drawerRoom; }`, 'Room',
    { cols, selected, myRole, filtered: Array.from({ length: n }, (_, i) => ({ id: `c${i}` })), drawerH: 180, CARD_GAP: 14 })();
  assert.deepEqual([room(3, 'c8', 9), room(3, 'c4', 9), room(3, 'c0', 9), room(3, null, 9), room(3, 'gone', 9)], [194, 194, 0, 0, 0], 'the last row and the one before it');
  assert.deepEqual([room(1, 'c8', 9), room(3, 'c8', 9, 'cleaner')], [0, 0], 'a phone, and the board of jobs: none');
});

/** The provider's card, with the styles the screen itself gives it. */
function card(props, { highContrast = false } = {}) {
  const blank = new Proxy({}, { get: () => ({}) });
  const own = cut(home, 'function createS(c: AppColors) {', '\n}\n', 'the styles');
  const S = new Proxy(run(`{${[...own.matchAll(/\n( {2}(?:card|cardSel|cardExpanded|cardEdge|cardDrawer): [^\n]*)/g)].map((m) => m[1]).join('\n')}}`, { c: COLORS }), { get: (o, k) => o[k] ?? {} });
  const rig = mount((hooks) => screenPart(cut(home, 'function CleanerCardInner(', '\n}\n', 'the card'), 'CleanerCardInner', {
    ...retention, ...providerPrice, ...traits, ...hooks, useAvatar: () => null, cityNameOf: (x) => x.city, stripEmoji, trNow, trLang: () => 'he', cityOf: (_t, x) => x, shownRating: (c) => String(c.rating), servicesAsked: () => [],
    useLanguage: () => ({ t: translations.he, lang: 'he', isRTL: true, flipSide: true, highContrast, textScale: 1 }), useAppColors: () => COLORS, createS: () => S, TEXT: blank, HC: { card: '#000', border: '#fff' },
    FREE_TEAL: '', FREE_TEAL_BG: '', FREE_TEAL_TEXT: '', NO_TYPES: [],
    ...Object.fromEntries(['View', 'T', 'TouchableOpacity', 'LinearGradient', 'Image', 'ServiceInfoBtn', 'HeaderButton', 'Stars'].map((x) => [x, x])),
  }), { cleaner: { id: 'c1', uid: 'c1', name: 'דנה לוי', initials: 'דל', city: 'חיפה', types: ['ניקיון רגיל'], price: 90, rating: 5, reviews: 3, available: true, languages: [], payment: [] }, onSelect() {}, ...props });
  const all = rig.all();
  const at = all.find((e) => [e.props.style].flat(9).includes(S.cardExpanded));
  return { rig, box: flat(all[0].props.style), S, open: at && flat(at.props.style), openEl: at, edge: all.find((e) => [e.props.style].flat(9).includes(S.cardEdge)) };
}

test('the provider\'s card: on a phone as it was, open and closed; one of three opens as a drawer under itself', () => {
  for (const isSel of [false, true]) {
    const it = card({ isSel });
    assert.deepEqual(it.box, { ...it.S.card, ...(isSel ? it.S.cardSel : {}) }, 'its own two styles and nothing else');
    assert.equal(!!it.open, isSel);
    if (isSel) {
      assert.deepEqual(it.open, { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderColor: 'c.blueBorder' }, 'the lower part, as it was');
      assert.equal(it.openEl.props.onLayout, undefined);
      assert.equal(it.edge, undefined, 'nothing around it on a phone');
    }
  }
  let told = 0;
  const three = card({ isSel: true, wide: true, onDrawer: (n) => { told = n; } });
  assert.equal(three.box.flexGrow, 1, 'as high as its neighbours');
  assert.deepEqual([three.box.borderBottomStartRadius, three.box.borderBottomEndRadius], [0, 0], 'one shape with the drawer');
  assert.deepEqual([three.open.position, three.open.top, three.open.start, three.open.end, three.open.borderTopWidth, three.open.borderColor], ['absolute', 0, -1.5, -1.5, 0, 'c.blue']);
  // A percent would be of the card without its padding, and cover the services (an iPad, 25.12.2026).
  assert.deepEqual(flat(three.edge.props.style), { position: 'absolute', bottom: 0, start: 0, end: 0, height: 0 }, 'it hangs from the bottom edge of the card');
  assert.equal(three.edge.props.children, three.openEl);
  three.openEl.props.onLayout({ nativeEvent: { layout: { height: 171.6 } } });
  assert.equal(told, 172, 'the list learns how far it reaches');
  assert.equal(card({ isSel: false, wide: true }).open, undefined);
  const dark = card({ isSel: true, wide: true }, { highContrast: true });
  assert.deepEqual([dark.open.backgroundColor, dark.open.borderColor, dark.open.borderWidth, dark.box.borderWidth], ['#000', '#fff', 2, 2], 'high contrast: the drawer as its card');
});

// ── A window of the app's own ───────────────────────────────────────────────

const quiet = { './realWindow': { tellWindow() {} } };
const AREA = { useSafeAreaInsets: () => INSETS, SafeAreaView: 'SafeAreaViewCtx' };
/** `screen`: of a tablet whose app has only a part of it; without it the window is the screen. */
function appWindow(props, width, OS = 'ios', screen = null) {
  const win = { width, height: 900 };
  const native = parts({ Platform: { OS }, useWindowDimensions: () => win, Dimensions: { get: (k) => (k === 'screen' && screen) || win }, Keyboard: { addListener() {} }, StatusBar: 'StatusBar' });
  const topOf = { modalTop: (i) => (OS === 'android' ? { paddingTop: i.top } : null) };
  const rig = mount((hooks) => loadLib('lib/AppWindow.tsx', {
    react: { __esModule: true, default: {}, ...hooks, createContext: () => ({ Provider: 'Provider' }), useContext: () => 0 }, 'react-native': native, 'react-native-safe-area-context': AREA, './modalTop': topOf, './ownWindow': loadLib('lib/ownWindow.ts', { 'react-native': native }), ...quiet,
  }).AppWindow, { visible: true, color: 'ground', onRequestClose() {}, children: h('Content', {}), over: h('Over', {}), ...props });
  const seen = () => {
    const all = rig.all();
    const modal = all.find((e) => e.type === 'Modal'), kb = all.find((e) => e.type === 'Provider');
    const frame = kb.props.children[0];
    return { style: modal.props.presentationStyle, sides: modal.props.backdropColor, slide: modal.props.animationType, kb: kb.props.value, frame: frame.type, box: flat(frame.props.style), inside: [...elements(frame.props.children)].map((e) => e.type), clock: all.find((e) => e.type === 'StatusBar')?.props.barStyle, after: kb.props.children.filter(Boolean).slice(1).map((e) => e.type) };
  };
  return { rig, now: seen, to(w) { win.width = w; rig.draw(); return seen(); } };
}

test('a full window on a phone is the one it was: a sheet under the clock on an iPhone, the whole of an Android', () => {
  for (const w of PHONES) {
    assert.deepEqual(appWindow({}, w).now(), { style: 'pageSheet', sides: undefined, slide: 'slide', kb: 59, frame: 'SafeAreaView', box: { flex: 1, backgroundColor: 'ground' }, inside: ['Content'], clock: undefined, after: ['Over'] }, String(w));
    assert.deepEqual(appWindow({}, w, 'android').now().box, { flex: 1, backgroundColor: 'ground', paddingTop: 59 });
    assert.equal(appWindow({}, w, 'android').now().kb, 0);
    const own = appWindow({ frame: 'SafeAreaViewCtx' }, w, 'android').now();
    assert.deepEqual([own.frame, own.box], ['SafeAreaViewCtx', { flex: 1, backgroundColor: 'ground' }], 'that view pads by itself');
    const chat = appWindow({ kind: 'fullScreen' }, w).now();
    assert.deepEqual([chat.style, chat.kb, chat.frame, chat.clock, chat.box], ['fullScreen', 0, 'View', undefined, { flex: 1, backgroundColor: 'ground' }]);
  }
});

test('from 560 it is a whole window with its content in a column, and the keyboard is measured from the top of it', () => {
  const it = appWindow({}, 820).now();
  assert.deepEqual([it.style, it.sides, it.kb, it.frame, it.clock], ['fullScreen', 'ground', 0, 'SafeAreaView', 'dark-content']);
  assert.deepEqual(it.box, { flex: 1, backgroundColor: 'ground', width: '100%', maxWidth: 540, alignSelf: 'center' });
  assert.deepEqual(it.after, ['StatusBar', 'Over'], 'another window stands beside the column, not in it');
  assert.equal(appWindow({}, 1180).now().box.maxWidth, 760);
  assert.equal(appWindow({}, 820, 'android').now().box.paddingTop, 59, 'the clock\'s room on Android');
  assert.equal(appWindow({ kind: 'fullScreen' }, 1180).now().box.maxWidth, 760);
});

test('sheet or whole is decided when it opens, and stays while it is up', () => {
  const it = appWindow({}, 820);
  assert.deepEqual([it.to(400).style, it.to(400).kb, it.to(400).box.maxWidth], ['fullScreen', 0, 400], 'split in two under it');
  it.rig.set({ visible: false });
  assert.equal(it.now().style, 'fullScreen', 'also on its way out');
  it.rig.set({ visible: true });
  assert.deepEqual([it.now().style, it.now().kb], ['pageSheet', 59], 'opened again: by the window as it is now');
  const phone = appWindow({}, 400);
  assert.deepEqual([phone.to(820).style, phone.to(820).kb, phone.to(820).sides], ['pageSheet', 59, undefined]);
});

test('every full window goes through it, and what the keyboard pushes is measured by it', () => {
  for (const f of FILES) if (f !== 'lib/AppWindow.tsx') assert.doesNotMatch(read(f), /presentationStyle|pageSheet"/, f);
  const windows = ['app/home.tsx', 'app/profile.tsx', 'app/messages.tsx', 'app/register.tsx'].flatMap((f) => [...openings(f, 'AppWindow')].map((o) => [f, attr(o, 'kind')?.replace(/["']/g, '') ?? 'sheet']));
  assert.equal(windows.filter(([, k]) => k === 'sheet').length, 14);
  assert.equal(windows.filter(([, k]) => k === 'fullScreen').length, 3);
  for (const f of ['app/home.tsx', 'app/messages.tsx']) {
    const src = read(f);
    // Under an iPhone's sheet the offset is the inset, in a whole window it is 0: only the window knows which.
    assert.doesNotMatch(src, /keyboardVerticalOffset=\{[^}]*insets/, f);
    assert.match(src, /<WindowKeys /, f);
  }
  const keys = mount(() => loadLib('lib/AppWindow.tsx', { react: { __esModule: true, default: {}, createContext: () => ({ Provider: 'P' }), useContext: () => 59, useState: () => [] }, 'react-native': parts(), 'react-native-safe-area-context': AREA, './modalTop': {}, ...quiet }).WindowKeys, { behavior: 'padding', children: 'x' });
  assert.deepEqual(keys.all()[0].props, { behavior: 'padding', keyboardVerticalOffset: 59, children: 'x' });
});

// ── An iPad's app in a window of its own ─────────────────────────────────────
const IPAD = { width: 1032, height: 1376 };
const ownAt = (win, screen, OS = 'ios', heard = {}) => loadLib('lib/ownWindow.ts', { 'react-native': {
  Platform: { OS }, useWindowDimensions: () => win, Dimensions: { get: (k) => (k === 'screen' ? screen : win) }, Keyboard: { addListener: (name, f) => { heard[name] = f; } },
} });

test('the room of the window buttons: in half an iPad and in a floating window, and nowhere else', () => {
  const bar = (width, height, screen = { width, height }, OS) => { const it = ownAt({ width, height }, screen, OS); assert.equal(it.useWindowBar(), it.useOwnWindow() ? it.WINDOW_BAR : 0); return it.useWindowBar(); };
  // Sizes measured on an iPad Pro 13 (31.12.2026).
  for (const [w, h2, screen] of [[511, 1253, IPAD], [375, 1042, IPAD], [690, 1000, IPAD], [1133, 744, { width: 1376, height: 1032 }], [1338.5, 1000, { width: 1376, height: 1032 }]]) assert.equal(bar(w, h2, screen), 30, `${w}x${h2}`);
  assert.equal(bar(1032, 1376), 0);
  assert.equal(bar(1376, 1032, IPAD), 0, 'turned, and the screen has not heard of it yet');
  for (const w of PHONES) assert.equal(bar(w, 800), 0, 'a phone');
  assert.equal(bar(500, 1200, { width: 800, height: 1280 }, 'android'), 0, 'half an Android tablet has no such buttons');
});

test('the keyboard, in a window that fills the screen under the status bar: counted from the window, and only there', () => {
  const LYING = { width: 1376, height: 1032 };
  const kbY = (win, screen, top, kb, OS = 'ios') => {
    const heard = {}; ownAt(win, screen, OS, heard).tellSystemTop(top);
    assert.deepEqual(Object.keys(heard), OS === 'ios' ? ['keyboardWillShow', 'keyboardDidShow'] : []);
    const e = { endCoordinates: { ...kb } };
    heard.keyboardWillShow?.(e);
    return e.endCoordinates.screenY;
  };
  // Every report here was read on an iPad Pro 13, iPadOS 26.5.
  assert.equal(kbY({ width: 1338.5, height: 1000 }, LYING, 10, { screenY: 534, height: 498 }), 502);
  assert.equal(kbY({ width: 1316.5, height: 1000 }, LYING, 10, { screenY: 502, height: 498 }), 502, 'told right already');
  assert.equal(kbY({ width: 1034.5, height: 675 }, LYING, 10, { screenY: 339.5, height: 498 }), 339.5);
  assert.equal(kbY({ width: 511, height: 1253 }, IPAD, 32, { screenY: 973, height: 403 }), 973, 'half of it starts at the very top');
  assert.equal(kbY(IPAD, IPAD, 32, { screenY: 973, height: 403 }), 973, 'full screen');
  assert.equal(kbY({ width: 390, height: 844 }, { width: 390, height: 844 }, 47, { screenY: 509, height: 335 }), 509, 'a phone');
  assert.equal(kbY({ width: 500, height: 1200 }, { width: 800, height: 1280 }, 0, { screenY: 900, height: 380 }, 'android'), 900);
});

test('every screen reads that room in its safe area, and in full screen the numbers of the system themselves', () => {
  const layout = read('app/_layout.tsx');
  const told = [];
  const area = (bar) => mount((hooks) => screenPart(cut(layout, 'function WindowInsets(', '\n}\n', 'the safe area'), 'WindowInsets', { ...hooks, useMemo: (f) => f(), useSafeAreaInsets: () => INSETS, useWindowBar: () => bar, tellSystemTop: (y) => told.push(y), SafeAreaInsetsContext: { Provider: 'Provider' } }), { children: h('Column', {}) }).all();
  assert.deepEqual(area(30).map((e) => e.type), ['Provider', 'Column']);
  assert.deepEqual(area(30)[0].props.value, { ...INSETS, top: 89 });
  assert.equal(area(0)[0].props.value, INSETS);
  assert.deepEqual([...new Set(told)], [INSETS.top], 'and the keyboard is told the system\'s own');
  assert.match(layout, /<WindowInsets>\s*<Column>\s*<Stack /);
  // The two that start at the system's own safe area leave the room themselves.
  for (const f of ['login', 'register']) {
    const src = read(`app/${f}.tsx`);
    assert.match(src, /const bar = useWindowBar\(\);/, f);
    assert.match(src.slice(src.search(/<SafeAreaView style=\{s\.wrap\}>/), src.indexOf('label={trNow(\'wordBack\')}')), /style=\{\{ flex: 1, paddingTop: bar \}\}/, `${f}: above "back"`);
  }
});

test('"close" on a photo stands under the window buttons too', () => {
  let seen = 0;
  for (const f of FILES.filter((x) => x.endsWith('.tsx'))) for (const o of openings(f, 'HeaderButton')) {
    const style = attr(o, 'style');
    if (!/position: 'absolute'/.test(style)) continue;
    seen++;
    assert.deepEqual([0, 30].map((windowBar) => run(style, { windowBar }).top), [50, 80], f);
    assert.match(read(f), /const windowBar = useWindowBar\(\);/, f);
  }
  assert.equal(seen, 5);
});

test('in half an iPad, narrow as it is, a window is a whole one, under the window buttons', () => {
  const half = appWindow({}, 511, 'ios', IPAD).now();
  assert.deepEqual([half.style, half.kb, half.frame, half.box.maxWidth, half.inside], ['fullScreen', 0, 'SafeAreaView', 511, ['View', 'Content']]);
  const rig = appWindow({}, 511, 'ios', IPAD).rig;
  assert.deepEqual(rig.all().find((e) => e.type === 'View').props.style, { height: 30 });
  assert.deepEqual(appWindow({ kind: 'fullScreen' }, 511, 'ios', IPAD).now().inside, ['Content'], 'its header makes the room, from the safe area');
  assert.deepEqual(appWindow({}, 820).now().inside, ['Content'], 'full screen: none');
  assert.deepEqual(appWindow({}, 511, 'android', IPAD).now().inside, ['Content']);
  assert.equal(appWindow({}, 511, 'android', IPAD).now().style, 'pageSheet', 'Android as it was');
});

test('an iPad\'s app made smaller under an open chat: the chat hears of it and leaves the room of the window buttons (1.1.2027)', async () => {
  const room = (width, height, OS = 'ios') => {
    let win = { width, height, scale: 2, fontScale: 1 };
    const sets = [];
    const native = parts({
      Platform: { OS }, AppState: { currentState: 'active' }, StatusBar: 'StatusBar', Keyboard: { addListener() {} }, useWindowDimensions: () => win,
      Dimensions: { get: (k) => (k === 'screen' ? { width, height } : win), set: (d) => { sets.push(d.window.width); win = d.window; } },
    });
    const own = loadLib('lib/ownWindow.ts', { 'react-native': native });
    let real;
    // The root and the window over it, on one lib/realWindow, as in the app.
    const root = mount((hooks) => { real = loadLib('lib/realWindow.ts', { react: hooks, 'react-native': native }); return () => h('Root', { onLayout: real.useRealWindow() }); }, {});
    const chat = mount((hooks) => loadLib('lib/AppWindow.tsx', {
      react: { __esModule: true, default: {}, ...hooks, createContext: () => ({ Provider: 'Provider' }), useContext: () => 0 }, 'react-native': native,
      'react-native-safe-area-context': AREA, './modalTop': { modalTop: () => null }, './ownWindow': own, './realWindow': real,
    }).AppWindow, { visible: true, color: 'ground', children: h('Content', {}) });
    const e = (w, t) => ({ nativeEvent: { layout: { width: w, height: t } } });
    root.all()[0].props.onLayout(e(width, height));
    const probe = () => chat.all().find((x) => x.type === 'View' && x.props.onLayout);
    return {
      sets, chat, probe, shown() { chat.all().find((x) => x.type === 'Modal').props.onShow(); chat.draw(); },
      laid(w, t) { probe().props.onLayout(e(w, t)); chat.draw(); root.draw(); }, heard(w, t) { win = { ...win, width: w, height: t }; root.draw(); chat.draw(); },
      bar: () => chat.all().filter((x) => x.type === 'View' && x.props.style?.height === own.WINDOW_BAR).length, now: () => win,
    };
  };
  const ipad = room(1032, 1376);
  assert.equal(ipad.probe(), undefined, 'on its way up it is laid out at the size of the screen: not asked');
  ipad.shown();
  ipad.laid(1032, 1376);
  assert.deepEqual([ipad.sets, ipad.bar()], [[], 0], 'the whole screen: as it was');
  // React Native says nothing, or says it right; the root under the chat still has the old size.
  ipad.laid(375, 1369);
  assert.deepEqual([ipad.now().width, ipad.bar()], [375, 1], 'smaller: told, and the room is there');
  await new Promise((r) => setTimeout(r, 450));
  assert.equal(ipad.now().width, 375, 'the covered root does not undo it');
  ipad.laid(1032, 1376);
  assert.deepEqual([ipad.now().width, ipad.bar()], [1032, 0], 'and large again');
  const said = room(1032, 1376);
  said.shown(); said.laid(1032, 1376); said.heard(511, 1253); said.laid(511, 1253);
  await new Promise((r) => setTimeout(r, 450));
  assert.deepEqual([said.now().width, said.bar(), said.sets], [511, 1, []]);
  // Closed and opened again: asked anew only when it stands.
  ipad.chat.set({ visible: false }); ipad.chat.set({ visible: true });
  assert.equal(ipad.probe(), undefined);
  for (const [w, t, OS] of [[390, 844, 'ios'], [1280, 800, 'android']]) { const other = room(w, t, OS); other.shown(); assert.equal(other.probe(), undefined, `${OS} ${w}`); }
});

// ── Android tablets (31.12.2026) ─────────────────────────────────────────────

test('on Android the edges of the screen are measured on the column, in the same views at every width', () => {
  const draw = (width) => mount(() => screenPart(cut(read('app/_layout.tsx'), 'function Column(', '\n}\n', 'the column'), 'Column', {
    ...wide, useWindowDimensions: () => ({ width, height: 800 }), useLanguage: () => ({ highContrast: false }), useAppColors: () => COLORS, View: 'View', ls: {}, useRealWindow: () => () => {}, Platform: { OS: 'android' }, SafeAreaProvider: 'SafeAreaProvider',
  }), { children: h('Stack', {}) }).all().map((e) => e.type);
  for (const w of [360, 600, 800, 1280]) assert.deepEqual(draw(w), ['View', 'View', 'SafeAreaProvider', 'Stack'], String(w));
});

test('an urgent request ended under its form: the form is still the one he changed, and leaving it is asked', () => {
  // "edit" turned into "new" while it stood there, and what it was compared with was forgotten.
  assert.match(read('app/home.tsx'), /useLeaveAsk\(urgentFormUp \? 'open' : '', urgentForm\);/);
});

test('the hint of an empty field outlives a turn of an Android tablet in Hebrew: the field is laid out again (1.1.2027)', () => {
  const field = (OS, rtl, [width, height], more = {}) => mount(() => loadLib('lib/DirTextInput.tsx', {
    react: { __esModule: true, default: {}, forwardRef: (f) => (p) => f(p, null) }, './trNow': { isRtlNow: () => rtl },
    'react-native': { Platform: { OS }, TextInput: 'RNTextInput', StyleSheet: { flatten: flat, hairlineWidth: 0.5 }, useWindowDimensions: () => ({ width, height }) },
  }).default, { style: { padding: 12, textAlign: 'right', ...more }, placeholder: 'x' }).all()[0].props;
  const stands = [600, 960], lies = [960, 600];
  assert.deepEqual(flat(field('android', true, stands).style), { padding: 12, textAlign: 'right' }, 'standing, and a phone: as it is written');
  assert.deepEqual(flat(field('android', true, lies).style), { padding: 12, textAlign: 'right', marginRight: 0.5 }, 'lying: one pixel narrower, and so measured again');
  assert.equal(flat(field('android', true, lies, { marginHorizontal: 6 }).style).marginRight, 6.5, 'beside the margin of its own');
  assert.deepEqual(flat(field('ios', true, lies).style), { padding: 12, textAlign: 'right' });
  assert.deepEqual([flat(field('android', false, lies).style), field('android', false, lies).textAlign], [{ padding: 12, textAlign: 'left' }, 'left'], 'from the left the hint never left');
  // Every field there is goes by it, but the management's: the lines of the chats and the report took React Native's own.
  for (const f of FILES.filter((x) => x.endsWith('.tsx') && !/DirTextInput|admin/.test(x))) assert.doesNotMatch(read(f), /import \{[^}]*\bTextInput\b[^}]*\} from 'react-native'/, f);
});

test('no window goes by its height when the keyboard comes: turned with the keyboard up, it swung without end on Android', () => {
  for (const f of FILES.filter((x) => x.endsWith('.tsx'))) assert.doesNotMatch(read(f), /behavior=(\{[^}]*)?["']height["']/, f);
  // …and on Android too the line one writes in stands on the keyboard.
  for (const f of ['app/support.tsx', 'app/diary.tsx', 'lib/ReportSheet.tsx']) assert.match(read(f), /<KeyboardAvoidingView[^>]*behavior="padding"/, f);
});

test('the windows "approved" and "called off" have round corners on Android as well: its scroll view knows left and right only', () => {
  const home = read('app/home.tsx');
  assert.equal(home.split('<ScrollView style={[NEWS_SHEET(C), sheetBox(winW), newsCorners(winW)]}').length, 4);
  assert.match(home, /const newsCorners = \(w: number\) => \(w < MID \? \{ borderTopLeftRadius: 28, borderTopRightRadius: 28 \} : \{ borderTopLeftRadius: 24, borderTopRightRadius: 24, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 \}\)/);
});

// ── The sheets, the pages and the forms ─────────────────────────────────────

test('every sheet that slides up from below is a card in the middle from 560', () => {
  const sheets = [];
  for (const f of FILES.filter((x) => x.endsWith('.tsx'))) {
    for (const o of openings(f, 'Modal')) {
      if (!attr(o, 'transparent') || !/slide/.test(attr(o, 'animationType') ?? '')) continue;
      const body = o.parent.getText();
      assert.match(body, /sheetBox\(winW\)(, newsCorners\(winW\))?\]/, `${f}: ${attr(o, 'visible')}`);
      if (f !== 'lib/AccessibilityModal.tsx') assert.match(body, /\.\.\.sheetHost\(winW\)/, `${f}: ${attr(o, 'visible')}`);
      assert.doesNotMatch(body, /justifyContent: 'flex-end', backgroundColor: 'rgba|'rgba\(0,0,0,0\.\d+\)', justifyContent: 'flex-end'/, f);
      sheets.push(f);
    }
  }
  assert.equal(sheets.length, 12, sheets.join());
});

test('the accessibility window: at the bottom of a phone, in the middle from 560, framed all round in high contrast', () => {
  const at = (width, highContrast) => {
    const rig = mount((hooks) => loadLib('lib/AccessibilityModal.tsx', {
      react: { __esModule: true, default: {}, ...hooks }, 'react-native': parts({ StyleSheet: { create: (x) => x }, useWindowDimensions: () => ({ width, height: 900 }) }), 'react-native-safe-area-context': AREA,
      './LanguageContext': { T: 'T', HC: {}, useLanguage: () => ({ t: translations.he, flipSide: false, setFlipSide() {}, highContrast, setHighContrast() {}, textScale: 1, setTextScale() {} }) },
      './trNow': { trLang: () => 'he' }, './buttonStyles': { BTN: {}, BTN_SM: {} }, './textColors': textColors, './accessibilityStatement': accessibilityStatement,
    }).default, { visible: true, onClose() {} });
    return flat(rig.all().find((e) => e.props.accessibilityViewIsModal).props.style);
  };
  const phone = at(375, false);
  assert.deepEqual([phone.position, phone.bottom, phone.start, phone.end, phone.maxHeight, phone.maxWidth, phone.marginVertical, phone.borderBottomStartRadius, phone.borderWidth], ['absolute', 0, 0, 0, '80%', undefined, undefined, undefined, undefined]);
  assert.equal(at(375, true).borderTopWidth, 2);
  const mid = at(820, false);
  assert.deepEqual([mid.position, mid.marginVertical, mid.maxWidth, mid.alignSelf, mid.borderBottomStartRadius], ['relative', 'auto', 480, 'center', 24]);
  assert.equal(at(820, true).borderWidth, 2);
});

test('pages of 760 and forms of 460; and a booking is still scrolled to from the top of the page', () => {
  for (const f of ['diary', 'admin']) assert.match(read(`app/${f}.tsx`), /<ScrollView[^<]*>\s*(?:\{\/\*.*\*\/\}\s*)?<View style=\{\{ \.\.\.PAGE_COL, /, f);
  assert.match(read('app/messages.tsx'), /convCol: +\{ \.\.\.PAGE_COL, paddingHorizontal: 12 \}/);
  assert.match(read('app/support.tsx'), /<KeyboardAvoidingView[\s\S]{0,200}style=\{\{ \.\.\.PAGE_COL, flex: 1/, 'the writing line too');
  for (const f of ['app/login.tsx', 'app/register.tsx', 'app/onboarding.tsx']) assert.match(read(f), /formCol\(winW\)/, f);
  for (const f of ['LocationGate', 'EmailVerifyGate', 'VersionGate']) {
    const src = read(`lib/${f}.tsx`);
    assert.match(src, /const col = formCol\(useWindowDimensions\(\)\.width\);/, f);
    assert.ok(src.indexOf('const col = ') < src.search(/\n {2}if \([^\n]*return null;/), `${f}: read before any way out`);
  }
  // The profile's page starts under the blue: what is measured inside it is counted from there.
  const lines = cut(profile, 'const pageTopRef = useRef(0);', 'animated: false });', 'the way to a booking');
  assert.equal((lines.match(/pageTopRef\.current \+ /g) ?? []).length, 2);
  assert.match(profile, /<View style=\{PAGE_COL\} onLayout=\{e => \{ pageTopRef\.current = e\.nativeEvent\.layout\.y; \}\}>/);
});

test('no scroll is given a column on its own content: mirrored for English, an iPad put it at one side', () => {
  let seen = 0;
  for (const f of FILES.filter((x) => x.endsWith('.tsx'))) for (const tag of ['ScrollView', 'FlatList', 'SectionList']) for (const o of openings(f, tag)) {
    // Side padding on the scroll itself narrows its content just the same: her chat, in the approval window, stood 12 to the side.
    assert.doesNotMatch(attr(o, 'style') ?? '', /padding(Horizontal|Left|Right|Start|End)?:/, f);
    let style = attr(o, 'contentContainerStyle');
    if (!style) continue;
    seen++;
    for (const [, name] of [...style.matchAll(/\b(?:s|cs|ms|styles)\.(\w+)/g)]) style += read(f).match(new RegExp(`\\n +${name}: +\\{[^\\n]*`))?.[0] ?? '';
    assert.doesNotMatch(style, /PAGE_COL|FORM_COL|formCol|smallCard|sheetBox|\bcol\b|maxWidth|alignSelf/, `${f}: ${attr(o, 'contentContainerStyle')}`);
  }
  assert.ok(seen > 30, String(seen));
});

test('the filter: "show" stands under the list and not at its end, with the room it had', () => {
  const [win] = [...openings('app/home.tsx', 'Modal')].filter((o) => attr(o, 'visible') === 'filterVisible');
  const all = []; const walk = (n, inScroll) => { if (ts.isJsxElement(n)) { const tag = n.openingElement.tagName.getText(); all.push({ tag, n, inScroll }); inScroll ||= tag === 'ScrollView'; } ts.forEachChild(n, (c) => walk(c, inScroll)); };
  walk(win.parent, false);
  const show = all.filter((e) => e.tag === 'TouchableOpacity' && /showLabel/.test(e.n.getText()));
  assert.deepEqual(show.map((e) => e.inScroll), [false]);
  const inside = run(attr(all.find((e) => e.tag === 'ScrollView').n.openingElement, 'contentContainerStyle'), {}), foot = run(attr(show[0].n.parent.openingElement, 'style'), {});
  assert.deepEqual([inside.paddingBottom + foot.paddingTop, foot.paddingBottom, foot.paddingHorizontal], [inside.gap, 16, inside.paddingHorizontal], 'where all of it fits, as it was');
});

test('"apartment" and "private house": the word in the middle of its button, as on the website', () => {
  let seen = 0;
  for (const f of ['app/home.tsx', 'app/profile.tsx']) for (const o of openings(f, 'TouchableOpacity')) {
    if (o.parent.getText().length > 1200 || !/>\{t\.(apartmentLabel|privateHouseLabel)\}</.test(o.parent.getText())) continue;
    seen++;
    assert.match(attr(o, 'style'), /alignItems: 'center', justifyContent: 'center'/, f);
  }
  assert.equal(seen, 4);
});

test('sign-in: the logo makes room only with the keyboard up on a window wider than it is tall', () => {
  const login = read('app/login.tsx');
  const [hero] = [...openings('app/login.tsx', 'View')].filter((o) => attr(o, 'style')?.startsWith('[s.hero'));
  const logo = [...openings('app/login.tsx', 'Image')].map((o) => attr(o, 'style')).find((x) => x.includes('noLogo'));
  const at = (kbOpen, winW, winH) => {
    const noLogo = run(cut(login, 'const noLogo = ', ';', 'when').slice(15, -1), { kbOpen, winW, winH });
    return [flat(run(attr(hero, 'style'), { s: { hero: { minHeight: 'own' } }, noLogo })).minHeight, run(logo, { noLogo })];
  };
  const as = ['own', { width: 300, height: 300, marginBottom: -45 }];
  assert.deepEqual(at(false, 375, 812), as);
  assert.deepEqual(at(true, 375, 812), as, 'a phone: as it was, with the keyboard too');
  assert.deepEqual(at(false, 1180, 820), as);
  assert.deepEqual(at(true, 820, 1180), as);
  assert.deepEqual(at(true, 1180, 820), [64, { width: 0, height: 0 }]);
});

// ── A computer with no camera ───────────────────────────────────────────────

test('the camera is opened in one place, and where there is none it is said and nothing falls', async () => {
  assert.deepEqual(FILES.filter((f) => read(f).includes('launchCameraAsync(')), ['lib/JobPhotos.tsx']);
  assert.equal(read('lib/JobPhotos.tsx').split('launchCameraAsync(').length, 2);
  assert.equal(['app/profile.tsx', 'app/register.tsx', 'lib/JobPhotos.tsx'].map((f) => read(f).match(/await takePhoto\(/g)?.length).join(), '3,1,2');
  const said = [], logged = [], got = [];
  let camera = async (opts) => { got.push(opts); return { canceled: false, assets: [{ uri: 'x' }] }; };
  const { takePhoto } = loadLib('lib/JobPhotos.tsx', {
    react: {}, 'react-native': parts({ Alert: { alert: (...a) => said.push(a) } }), 'react-native-safe-area-context': {}, 'expo-image': {}, './trNow': { trNow: (k) => translations.he[k] },
    './logError': { logError: (w) => logged.push(w) }, 'expo-image-picker': { launchCameraAsync: (o) => camera(o) }, 'expo-image-manipulator': {}, './jobPhotoRoom': {}, './LanguageContext': {}, './afterJob': {},
  });
  assert.equal((await takePhoto({ quality: 1 })).assets[0].uri, 'x');
  assert.deepEqual([got, said], [[{ quality: 1 }], []]);
  camera = async () => { throw new Error('Camera not available'); };
  assert.deepEqual(await takePhoto({}), { canceled: true, assets: null }, 'as if it was cancelled');
  assert.deepEqual([said, logged], [[[translations.he.error, 'לא נמצאה מצלמה במכשיר הזה. אפשר לבחור תמונה מהגלריה.']], ['takePhoto']]);
  for (const lang of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) assert.ok(translations[lang].noCamera, lang);
});
