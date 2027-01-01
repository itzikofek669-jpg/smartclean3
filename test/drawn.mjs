// The app's own windows (lib/*.tsx), run as they are on the stand-in hooks of
// miniReact: drawn to a tree of plain objects, read by their words and pressed by
// the test. What they import is real where the tests compile it, a stand-in where not.
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { miniReact } from './miniReact.mjs';

const APP = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');

/** What JSX becomes here. */
export const h = (type, props, ...kids) => ({ type, props: { ...props, children: kids.length > 1 ? kids : kids[0] }, key: props?.key ?? null });
h.Fragment = 'Fragment';
const JSX = { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, jsxFactory: 'h', jsxFragmentFactory: 'h.Fragment', esModuleInterop: true };
export const compileTsx = (src, module, as = 'h') => ts.transpileModule(src, { fileName: 'x.tsx', compilerOptions: { ...JSX, jsxFactory: as, jsxFragmentFactory: `${as}.Fragment`, module } }).outputText;

/** The window a part is drawn in, unless the test gives another: a phone's (lib/wide goes by its width). */
export const PHONE = { width: 390, height: 844, scale: 3, fontScale: 1 };
/** A module of native parts: each component is its own name, each function of `fns` the test's. */
export const parts = (fns = {}) => new Proxy({ __esModule: true, useWindowDimensions: () => PHONE, ...fns }, { get: (o, k) => (k in o ? o[k] : String(k)), has: () => true });

/** lib/ownWindow for an app that has the whole screen, unless the test gives another. */
const FULL_SCREEN = { WINDOW_BAR: 30, useOwnWindow: () => false, useWindowBar: () => 0 };
/** lib/<file>, with `has` for what it imports. A name that is not there fails the test. */
export function loadLib(file, has) {
  const mod = { exports: {} };
  // Not as `h`: a file may have an `h` of its own (the hours of the diary).
  new Function('require', 'module', 'exports', 'drawnAs', compileTsx(fs.readFileSync(path.join(APP, file), 'utf8'), ts.ModuleKind.CommonJS, 'drawnAs'))(
    (m) => { if (/^\.\.?\/(lib\/)?wide$/.test(m) && !(m in has)) return wide; if (/^\.\.?\/(lib\/)?ownWindow$/.test(m) && !(m in has)) return FULL_SCREEN; assert.ok(m in has, `${file} imports ${m}`); return has[m]; }, mod, mod.exports, h,
  );
  return mod.exports;
}
/** lib/wide itself: numbers alone, so every file that asks gets the real one. */
export const wide = loadLib('lib/wide.ts', {});
/** What a screen cut out of its file needs of the window it is in, with the app's own window (lib/AppWindow) and clock as names. */
export const windowParts = { ...wide, useWindowDimensions: () => PHONE, PixelRatio: { getFontScale: () => PHONE.fontScale }, priceChipBox: loadLib('lib/buttonStyles.ts', {}).priceChipBox, AppWindow: 'AppWindow', WindowKeys: 'WindowKeys', HeaderClock: 'HeaderClock' };

/** lib/clientClash on a test's database (`api`: collection, query, where with its operator, getDocs), its texts in Hebrew. */
export async function clashLib(api, logError = (_w, err) => { throw err; }) {
  const built = (name) => import(`../.tsbuild/${name}.mjs`);
  const { default: { he } } = await built('translations');
  return loadLib('lib/clientClash.ts', {
    'firebase/firestore': api, './firebase': { db: {} }, './logError': { logError }, './bookingSlot': await built('bookingSlot'),
    './urgentRequest': await built('urgentRequest'), './workDiary': await built('workDiary'),
    './trNow': { trNow: (k, v) => Object.entries(v ?? {}).reduce((s, [n, x]) => s.split(`{${n}}`).join(x), he[k]) },
  });
}
/** lib/herHours on a test's database (`api`: doc, collection, query, where, getDocsFromServer), with all it reads as it is. */
export async function hoursLib(api, logError = () => {}) {
  const built = async (...names) => Object.fromEntries(await Promise.all(names.map(async (n) => [`./${n}`, await import(`../.tsbuild/${n}.mjs`)])));
  const has = await built('bookingActions', 'bookingAmount', 'bookingSlot', 'recurringSeries', 'statusChange', 'workDiary');
  const around = loadLib('lib/bookingsAround.ts', { 'firebase/firestore': api, './firebase': { db: {} }, './workDiary': has['./workDiary'] });
  return loadLib('lib/herHours.ts', { 'firebase/firestore': api, './firebase': { db: {} }, './logError': { logError }, './bookingsAround': around, ...has });
}
/** A stored value against one filter, `==` or `in`. */
export const fits = (x, op, v) => (op === 'in' ? v.includes(x) : x === v);

/** `name` out of a screen's own lines (`src`), on `env`. A name that is not there fails the test. */
export function screenPart(src, name, env) {
  const names = new Proxy({ h, useWindowBar: FULL_SCREEN.useWindowBar, ...env }, {
    has: (o, k) => typeof k === 'string' && (k in o || !(k in globalThis)),
    get: (o, k) => { if (typeof k !== 'string') return undefined; assert.ok(k in o, `the screen uses ${k}`); return o[k]; },
  });
  return new Function('names', `with (names) { ${compileTsx(`${src}\nreturn ${name};`, ts.ModuleKind.ESNext)} }`)(names);
}

/** Every element under `node`, parents first; a component of the file itself is drawn in place. */
export function* elements(node) {
  if (Array.isArray(node)) { for (const x of node) yield* elements(x); return; }
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'function') { yield node; yield* elements(node.type(node.props)); return; }
  yield node;
  yield* elements(node.props.children);
}
export const wordsOf = (node) => {
  if (Array.isArray(node)) return node.map(wordsOf).join('');
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  return typeof node === 'object' ? wordsOf(node.props.children) : String(node);
};

/** The keyboard of a phone, under the real lib/useFieldOnTop on a screen's `hooks`: it comes and goes when the test says. */
export function keyboard(hooks) {
  const on = { keyboardDidShow: new Set(), keyboardDidHide: new Set() };
  let up = false;
  const turn = (to) => { up = to; for (const f of [...on[to ? 'keyboardDidShow' : 'keyboardDidHide']]) f(); };
  const Keyboard = { isVisible: () => up, addListener: (e, f) => { on[e].add(f); return { remove: () => on[e].delete(f) }; } };
  return { ...loadLib('lib/useFieldOnTop.ts', { react: hooks, 'react-native': { Keyboard } }), Keyboard, comes: () => turn(true), goes: () => turn(false) };
}

/**
 * One window on screen. `make(hooks)`: its component, loaded on these hooks.
 * `rig.set(props)` draws it again with new props; `rig.gone` once `leave`d.
 */
export function mount(make, props) {
  const R = miniReact();
  const Component = make(R.hooks);
  let tree;
  let now = props;
  const rig = {
    get props() { return now; },
    draw() { tree = R.flush(() => Component(now)); return rig; },
    set(more) { now = { ...now, ...more }; return rig.draw(); },
    get dirty() { return R.dirty; },
    leave: R.leave,
    all: () => [...elements(tree)],
    /** Every text on it, as it reads. */
    texts: () => rig.all().filter((e) => typeof e.type === 'string' && /^(T|Text|Animated\.Text)$/.test(e.type)).map((e) => wordsOf(e)),
    says: (words) => rig.texts().includes(words),
    /** What can be pressed and says `words`, by its text or its spoken name. */
    button: (words) => rig.all().find((e) => e.props.onPress && (wordsOf(e.props.children) === words || e.props.accessibilityLabel === words)),
    press(words) {
      const b = rig.button(words);
      assert.ok(b, `a button "${words}" among: ${rig.texts().join(' | ')}`);
      assert.ok(!b.props.disabled, `"${words}" can be pressed`);
      b.props.onPress();
      return rig.draw();
    },
    /** The answers that were on their way have come. */
    async answered() { for (let n = 0; n < 12; n++) await null; return rig.draw(); },
  };
  return rig.draw();
}
