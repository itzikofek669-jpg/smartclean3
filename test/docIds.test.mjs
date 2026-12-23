/**
 * A document's own id wins over an `id` stored inside it (23.12.2026).
 *
 * A Firestore document became an object as `{ id: d.id, ...d.data() }` nearly
 * everywhere, and there a field named `id` INSIDE the document replaced the
 * real one. The rules hold no list of allowed fields on bookings, messages or
 * urgent requests, so the other side can store such a field in a document this
 * user reads: her "approve", "cancel" or "take" then went to another document,
 * or to one that is not there, and two rows with one id broke a keyed list. The
 * admin's reports and claims were put right first; this holds every other place,
 * in both products: the id goes AFTER the data.
 *
 * The same file runs in both repositories: the website's src/ and the
 * notification server's worker/, the app's app/ and lib/.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import ts from 'typescript';
import * as docShape from '../.tsbuild/docShape.mjs';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const DIRS = fs.existsSync(path.join(ROOT, 'src/lib')) ? ['src', 'worker'] : ['app', 'lib'];

/**
 * The places where an id stands before a spread and may stay. `call`: the call
 * (or the literal itself) as it reads, with its spaces collapsed.
 */
const ALLOWED = [
  {
    // Website. Not a document: what follows the new request's id is the count
    // of the providers notified, which the function above it builds itself.
    file: 'src/lib/urgentActions.ts',
    call: '{ id: ref.id, ...(await notifyCleaners(ref.id, p, at, dateStr, edit)) }',
  },
  {
    // App. The client's own open requests, read by that client: nobody else can
    // put a field in one (firestore.rules, urgentRequests: a provider's claim
    // and release may change the claim's own fields only). Left on 23.12.2026
    // because the line was being moved by other work that day; the id belongs
    // last here too, and this entry goes with it.
    file: 'app/home.tsx',
    call: 'urgentWaitOf(snap.docs.map(d => ({ id: d.id, ...(d.data() as any) })), new Date())',
  },
];

const isId = (name) => name === 'id' || name === 'uid';
const nameOf = (p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : '');

/** Through brackets, `as X` and `!`. */
const bare = (e) => (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isNonNullExpression(e) ? bare(e.expression) : e);

/** `d.data()`, as it is or shaped (lib/docShape shapeJob(d.data())), or the server's decodeFields(d.fields): the document it is read from, or null. */
function docOf(e) {
  const x = bare(e);
  if (!ts.isCallExpression(x)) return null;
  if (ts.isIdentifier(x.expression) && x.expression.text === 'decodeFields') return x.arguments[0];
  if (ts.isIdentifier(x.expression) && /^shape[A-Z]/.test(x.expression.text) && x.arguments.length === 1) return docOf(x.arguments[0]);
  return ts.isPropertyAccessExpression(x.expression) && x.expression.name.text === 'data' && !x.arguments.length
    ? x.expression.expression : null;
}

/** A spread whose fields are all written out here (`cond ? { a } : {}`), none of them an id: it can replace nothing. */
function harmless(e) {
  const x = bare(e);
  if (ts.isConditionalExpression(x)) return harmless(x.whenTrue) && harmless(x.whenFalse);
  return ts.isObjectLiteralExpression(x) && x.properties.every((p) => !ts.isSpreadAssignment(p) && !isId(nameOf(p)));
}

/** Is this the id of a document: `d.id`, `snap.id`, or `id` / `uid` by itself? */
const isDocId = (p) => ts.isShorthandPropertyAssignment(p)
  || (ts.isPropertyAssignment(p) && (/\.id$/.test(bare(p.initializer).getText()) || ts.isIdentifier(bare(p.initializer))));

function walkTree(sf, visit) {
  const v = (n) => { visit(n); ts.forEachChild(n, v); };
  v(sf);
}
const parse = (text, name) => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, name.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const oneLine = (n) => n.getText().replace(/\s+/g, ' ');

/** Every object in `text` where an id stands before a spread that can replace it. */
function idBeforeData(text, name) {
  const found = [];
  walkTree(parse(text, name), (n) => {
    let hit = false;
    if (ts.isObjectLiteralExpression(n)) {
      let id = null;   // an id or uid set so far
      let other = false;   // another field that holds a document's id (`chatId: d.id`)
      for (const p of n.properties) {
        if (!ts.isSpreadAssignment(p)) {
          if (isId(nameOf(p))) id = p;
          else if (ts.isPropertyAssignment(p) && /\.id$/.test(bare(p.initializer).getText())) other = true;
        } else if (docOf(p.expression)) {
          hit ||= !!id || other;
        } else if (!harmless(p.expression)) {
          hit ||= !!id && isDocId(id);
        }
      }
    } else if (ts.isCallExpression(n) && n.expression.getText() === 'Object.assign') {
      const at = n.arguments.findIndex((a) => ts.isObjectLiteralExpression(bare(a)) && bare(a).properties.some((p) => isId(nameOf(p))));
      hit = at >= 0 && n.arguments.slice(at + 1).some((a) => !harmless(a));
    }
    if (hit) found.push(n);
  });
  return found;
}

/** Is this object, or a call around it, on the list above? */
function allowed(rel, n) {
  for (let p = n; p; p = p.parent) if (ALLOWED.some((a) => a.file === rel && a.call === oneLine(p))) return true;
  return false;
}

const files = DIRS.flatMap(function walk(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    return e.isDirectory() ? walk(rel) : /\.(tsx?|js)$/.test(e.name) ? [rel] : [];
  });
});

test('the scan tells the two orders apart', () => {
  const bad = [
    'const a = snap.docs.map((d) => ({ id: d.id, ...d.data() }));',
    'const a = snap.docs.map((d) => ({\n  id: d.id,\n  ...(d.data() as any),\n}));',
    'const a = { id: d.id, ...shapeJob(d.data() as Booking) };',
    'const a = { uid: d.id, ...shapeCleaner(d.data()) };',
    'const a = { id: snap.id, ...data };',
    'const a = { id, ...(d as object), notes: "" };',
    "const a = { 'id': d.id, ...data };",
    'const a = { id: d.id, ...d.data()! };',
    'const a = { ...held(b), id: b.id, ...f };',
    'const a = { chatId: d.id, ...d.data() };',
    'const a = { id: String(d.id), ...d.data() };',
    'const a = Object.assign({ id: d.id }, d.data());',
    "const a = rows.map((r) => ({ id: r.document.name.split('/').pop(), ...decodeFields(r.document.fields ?? {}) }));",
  ];
  for (const s of bad) assert.equal(idBeforeData(s, 'a.ts').length, 1, s);
  const good = [
    'const a = snap.docs.map((d) => ({ ...d.data(), id: d.id }));',
    'const a = { ...shapeJob(d.data()), id: d.id };',
    'const a = { ...data, id: snap.id, address: "" };',
    'const a = { id: String(b.id), date, ...(b.seriesId ? { series: true } : {}) };',
    'const a = { id: d.id, name: x.name };',
    'const a = Object.assign({}, d.data(), { id: d.id });',
    "const a = rows.map((r) => ({ ...decodeFields(r.document.fields ?? {}), id: r.document.name.split('/').pop() }));",
  ];
  for (const s of good) assert.equal(idBeforeData(s, 'a.ts').length, 0, s);
});

test('nowhere does a document\'s id stand before its data', () => {
  assert.ok(files.length > 50, `only ${files.length} files found under ${DIRS}`);
  const left = [];
  for (const rel of files) {
    for (const n of idBeforeData(fs.readFileSync(path.join(ROOT, rel), 'utf8'), rel)) {
      if (!allowed(rel, n)) left.push(`${rel}:${n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).line + 1}  ${oneLine(n).slice(0, 120)}`);
    }
  }
  assert.deepEqual(left, [], 'put the id last: { ...d.data(), id: d.id }');
});

test('every place that reads a document gives back its own id, whatever is stored in it', () => {
  // Shaping lets a stored `id` through (it checks types, not names), so the
  // order at the place that reads is the only thing that holds.
  assert.equal(docShape.shapeJob({ id: 'planted', status: 'pending' }).id, 'planted');
  // Then the places themselves: each `{ ...<a document's data>, id }` in the
  // source, run as it is written on a document with an `id` and a `uid` in it.
  const shapes = Object.entries(docShape).filter(([k]) => /^shape[A-Z]/.test(k));
  const planted = { id: 'planted', uid: 'planted', status: 'pending', text: 'x', type: 'bug' };
  let ran = 0;
  for (const rel of files) {
    walkTree(parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'), rel), (n) => {
      if (!ts.isObjectLiteralExpression(n) || n.properties.length !== 2) return;
      const spread = n.properties.find((p) => ts.isSpreadAssignment(p) && docOf(p.expression));
      const id = n.properties.find((p) => isId(nameOf(p)));
      if (!spread || !id || allowed(rel, n)) return;
      const doc = docOf(spread.expression).getText();
      if (!/^[a-z]+$/i.test(doc)) return;
      const js = ts.transpile(`const row = ${n.getText()};`, { target: ts.ScriptTarget.ES2022 });
      const row = new Function(doc, ...shapes.map(([k]) => k), `${js}\nreturn row;`)(
        { id: 'real', data: () => ({ ...planted }) }, ...shapes.map(([, f]) => f));
      assert.equal(row[nameOf(id)], 'real', `${rel}: ${oneLine(n)}`);
      assert.equal(row.status, 'pending', `${rel}: the data itself is lost`);
      ran += 1;
    });
  }
  assert.ok(ran >= 12, `only ${ran} places were run`);
});
