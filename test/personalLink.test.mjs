import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { LANGS, dictionary } from '../scripts/shared-texts.mjs';
import { LINK_HOSTS, LINK_PATH, linkId, personalLink, personalLinkMessage, readPersonalLink } from '../.tsbuild/personalLink.mjs';

// A provider's personal link (1.1.2027, lib/personalLink). The same file in both products.
const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const LIB = [path.join(ROOT, 'src/lib'), path.join(ROOT, 'lib')].find((d) => fs.existsSync(path.join(d, 'personalLink.ts')));
const UID = 'Zk3bT0aQx9cVhYw2LmNp4rSu6dE1';

test('her link is the site, /n/ and her id, and is read back', () => {
  assert.equal(personalLink(UID), `https://smartclean1-db1fb.web.app/n/${UID}`);
  assert.equal(personalLink(UID), `https://${LINK_HOSTS[0]}${LINK_PATH}${UID}`);
  assert.equal(readPersonalLink(personalLink(UID)), UID);
});

test('read from a path, a full address and an app address', () => {
  for (const from of [
    `/n/${UID}`, `n/${UID}`, `/n/${UID}/`, `/n/${UID}?utm=1`, `/n/${UID}#top`, `/n/${UID}/?fbclid=a/b`,
    `https://smartclean1-db1fb.web.app/n/${UID}/?x=1#y`, `http://smartclean1-db1fb.web.app/n/${UID}`,
    `HTTPS://SmartClean1-db1fb.Web.App/n/${UID}`, `https://smartclean1-db1fb.firebaseapp.com/n/${UID}`,
    `cleantouch://n/${UID}`, `cleantouch:///n/${UID}`, `  https://smartclean1-db1fb.web.app/n/${UID}\n`,
  ]) assert.equal(readPersonalLink(from), UID, from);
  // Letters keep their size: an id is not the same one in small letters.
  assert.equal(readPersonalLink('/n/AbC'), 'AbC');
});

test('what is no link of ours is nobody', () => {
  for (const from of [
    '', '/', '/n', '/n/', '/n//', `//n/${UID}`, `/home/n/${UID}`, `/m/${UID}`, `/n/${UID}/book`, UID,
    `https://else.where/n/${UID}`, `https://smartclean1-db1fb.web.app.else.where/n/${UID}`,
    `https://smartclean1-db1fb.web.app@else.where/n/${UID}`, `https://smartclean1-db1fb.web.appn/${UID}`,
    `https://else.where/?to=https://smartclean1-db1fb.web.app/n/${UID}`, `https://else.where/#/n/${UID}`,
    `//smartclean1-db1fb.web.app/n/${UID}`, `javascript://n/${UID}`, `other://n/${UID}`, `cleantouch://home/n/${UID}`,
    null, undefined, 7, {}, [`/n/${UID}`],
  ]) assert.equal(readPersonalLink(from), '', String(from));
});

test('an id is a document id and nothing else, from a link or from a route', () => {
  for (const id of ['a', UID, 'x_-9', 'a'.repeat(128), '__x', 'x__']) {
    assert.equal(linkId(id), id);
    assert.equal(readPersonalLink(`/n/${id}`), id);
  }
  const broken = ['', 'a'.repeat(129), 'a.b', '..', 'a b', 'a%2Fb', '%61', 'מירב', `${UID}.`, '<b>', "a'b", '__x__', '____'];
  for (const id of broken) assert.equal(readPersonalLink(`/n/${id}`), '', id);
  for (const id of [...broken, null, undefined, 7, [UID]]) {
    assert.equal(linkId(id), '', String(id));
    assert.equal(personalLink(id), '', String(id));
    assert.equal(personalLinkMessage('היי:', id), '', String(id)); // no message whose link leads nowhere
  }
});

test('the message is the words, and the link alone on the last line', () => {
  assert.equal(personalLinkMessage('היי:', UID), `היי:\nhttps://smartclean1-db1fb.web.app/n/${UID}`);
});

test('the four texts, in the seven languages', async () => {
  const d = await dictionary(LIB);
  // As the owner approved them.
  assert.equal(d.he.myLinkTitle, 'הקישור האישי שלי');
  assert.equal(d.he.myLinkSub, 'לקוחות שפותחים אותו מזמינים ישר אצלך');
  assert.equal(d.he.myLinkSend, 'שליחה');
  assert.equal(d.he.myLinkMsg, 'היי, מעכשיו אפשר להזמין אצלי ניקיון מהקישור הזה. בוחרים יום ושעה, והבקשה מגיעה ישר אליי:');
  for (const k of ['myLinkTitle', 'myLinkSub', 'myLinkSend', 'myLinkMsg']) {
    assert.equal(new Set(LANGS.map((L) => d[L][k])).size, LANGS.length, `${k}: one language wears another's text`);
    // One form for a man and a woman.
    for (const L of LANGS) assert.doesNotMatch(d[L][k], /\/|\(|undefined/, `${L} ${k}`);
  }
  // The link comes after it, on a line of its own.
  for (const L of LANGS) assert.match(d[L].myLinkMsg, /:$/, L);
});
