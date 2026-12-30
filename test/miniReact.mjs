// For the tests that run a screen's own lines instead of only reading them:
// they are cut out of the source and run on a few stand-in hooks, on a clock of
// the test's own (test/urgentWait.test.mjs, test/clientBanner.test.mjs).
import assert from 'node:assert/strict';

/** The lines of a screen from `from` to the end of the first `to` after it. */
export function cut(src, from, to, what) {
  const a = src.indexOf(from);
  assert.ok(a > 0, `${what}: where it starts`);
  const b = src.indexOf(to, a);
  assert.ok(b > a, `${what}: where it ends`);
  return src.slice(a, b + to.length);
}

/** useState, useRef, useCallback, useMemo and useEffect, as much of them as these lines use. */
export function miniReact() {
  const slots = [];
  let at = 0;
  let dirty = false;
  const differ = (a, b) => !a || !b || a.length !== b.length || a.some((x, i) => !Object.is(x, b[i]));
  const next = (make) => { const k = at++; if (!slots[k]) slots[k] = make(); return slots[k]; };
  const hooks = {
    useState(init) {
      const s = next(() => {
        const st = { v: typeof init === 'function' ? init() : init };
        st.set = (x) => { const n = typeof x === 'function' ? x(st.v) : x; if (!Object.is(n, st.v)) { st.v = n; dirty = true; } };
        return st;
      });
      return [s.v, s.set];
    },
    useRef: (init) => next(() => ({ current: init })),
    useCallback(fn, deps) { const s = next(() => ({})); if (differ(s.deps, deps)) { s.deps = deps; s.fn = fn; } return s.fn; },
    useMemo(make, deps) { const s = next(() => ({})); if (differ(s.deps, deps)) { s.deps = deps; s.v = make(); } return s.v; },
    useEffect(fn, deps) { const s = next(() => ({ effect: true })); if (differ(s.deps, deps)) { s.deps = deps; s.run = fn; } },
  };
  // Render, then the effects whose inputs changed (their clean-ups first), and
  // again for as long as one of them set something: every change made in one
  // go is drawn together, as React draws it.
  const flush = (component) => {
    for (let n = 0; ; n++) {
      assert.ok(n < 200, 'the renders settle');
      dirty = false;
      at = 0;
      const out = component();
      const due = slots.filter((s) => s.effect && s.run);
      for (const s of due) { s.cleanup?.(); s.cleanup = undefined; }
      for (const s of due) { const fn = s.run; s.run = null; const c = fn(); s.cleanup = typeof c === 'function' ? c : undefined; }
      if (!dirty) return out;
    }
  };
  /** Off the screen: every effect cleans up. */
  const leave = () => { for (const s of slots) { s.cleanup?.(); s.cleanup = undefined; } };
  return { hooks, flush, leave, get dirty() { return dirty; } };
}
