import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// React Compiler takes trNow('closeBtn') for a pure call and keeps its first
// result for as long as the component lives: after a switch to English the close
// button of the terms still said "סגור" (found 20.12.2026, in 42 places). A
// component that reads the language through these helpers while rendering opts
// out with 'use no memo', or takes its texts from useLanguage().
const require = createRequire(import.meta.url);
const babel = require('@babel/core');
const compiler = require.resolve('babel-plugin-react-compiler');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HELPERS = new Set(['trNow', 'isRtlNow', 'chevron', 'trLang', 'pinDirection']);

function cachedCalls(src, filename) {
  const { ast } = babel.transformSync(src, {
    filename, babelrc: false, configFile: false, ast: true, code: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: [[compiler, { panicThreshold: 'none' }]],
  });
  const found = new Set();
  // The compiler's own blocks: if ($[0] !== x) { … } — their test reads the cache array.
  const readsCache = (n) => !!n && typeof n === 'object' && (
    (n.type === 'MemberExpression' && n.computed && n.object.type === 'Identifier'
      && /^\$\d*$/.test(n.object.name) && n.property.type === 'NumericLiteral')
    || readsCache(n.left) || readsCache(n.right));
  babel.traverse(ast, {
    IfStatement(p) {
      if (!readsCache(p.node.test)) return;
      p.get('consequent').traverse({
        Function(q) { q.skip(); }, // a handler runs when it is pressed, in the language of that moment
        CallExpression(q) {
          const c = q.node.callee;
          if (c.type === 'Identifier' && HELPERS.has(c.name)) found.add(`${c.name}(${q.node.arguments[0]?.value ?? ''}) line ${q.node.loc?.start.line}`);
        },
      });
    },
  });
  return [...found];
}

test('the check itself sees a cached text', () => {
  const src = "import { trNow } from './trNow';\nexport function A({ onClose }) { return <B label={trNow('closeBtn')} onPress={onClose} />; }";
  assert.equal(cachedCalls(src, ROOT + 'lib/A.tsx').length, 1);
});

test('no component keeps a text of the previous language', () => {
  const bad = [];
  for (const dir of ['app', 'lib']) {
    for (const f of readdirSync(ROOT + dir).filter((n) => n.endsWith('.tsx'))) {
      const src = readFileSync(`${ROOT}${dir}/${f}`, 'utf8');
      if (!/trNow|isRtlNow|chevron|trLang|pinDirection/.test(src)) continue;
      for (const hit of cachedCalls(src, `${ROOT}${dir}/${f}`)) bad.push(`${dir}/${f}: ${hit}`);
    }
  }
  assert.deepEqual(bad, []);
});
