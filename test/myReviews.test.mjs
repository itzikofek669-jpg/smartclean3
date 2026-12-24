// A provider sees their own rating and reviews on their profile, and the star on
// a provider's card opens the profile on the reviews (Ofek, 23.12.2026). The
// same two on the website and in the app.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import translations from '../.tsbuild/translations.mjs';
import { cut } from './miniReact.mjs';
import { elements, screenPart, wordsOf } from './drawn.mjs';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');

test('the texts are there in all seven languages', () => {
  const src = read('../lib/translations.ts');
  const block = src.slice(src.indexOf('const REVIEWS_TEXT'), src.indexOf('for (const L of Object.keys(REVIEWS_TEXT))'));
  for (const L of ['he', 'en', 'ru', 'ar', 'fr', 'hi', 'uk']) {
    const row = block.split('\n').find((l) => l.startsWith(`  ${L}: {`)) ?? '';
    for (const re of [/noReviewsYet: '[^']+'/, /reviewsNoText: '[^']+'/, /myReviewsTitle: '[^']+'/, /myReviewsCount: '[^']*\{n\}'/, /myReviewsShow: '[^']+'/, /myReviewsNone: '[^']+'/, /reviewsFailed: '[^']+'/, /a11yOpenReviews: '[^']*\{rating\}[^']*\{n\}[^']*'/]) assert.match(row, re, `${L} ${re}`);
  }
});

test('the provider profile: their own card, only for a provider and only once the profile answered', () => {
  const src = read('../app/profile.tsx');
  assert.match(src, /\{isCleaner && myRating !== null && !!auth\.currentUser\?\.uid && \(\s*<MyReviews uid=\{auth\.currentUser\.uid\} rating=\{myRating\.rating\} count=\{myRating\.count\} \/>/);
  // The count as every other screen reads it.
  assert.match(src, /setMyRating\(\{ rating: Number\(d\.rating\) \|\| 0, count: Number\(d\.reviewCount \?\? d\.reviewsCount \?\? d\.reviews \?\? 0\) \|\| 0 \}\);/);
  const card = read('../lib/MyReviews.tsx');
  // A client wrote these: shaped before they are drawn, newest first, and a failed read is not "none".
  assert.match(card, /shapeReview\(d\.data\(\)\)/);
  assert.match(card, /setReviews\(newestReviews\(/);
  // Offline Firestore answers an empty list from the cache instead of failing: all three readers know it.
  assert.match(card, /if \(snap\.empty && snap\.metadata\.fromCache\) throw/);
  assert.equal(read('../app/home.tsx').split("throw new Error('reviews: no connection')").length - 1, 2);
  assert.match(card, /reviews === 'failed' && \([\s\S]*?t\.reviewsFailed[\s\S]*?t\.tryAgainBtn/);
});

test('one way to all the reviews: under the third, with how many there are, as on the website', () => {
  const src = read('../app/home.tsx');
  assert.doesNotMatch(src, /seeAllBtn/);
  assert.equal(src.split('setShowReviews(true)}').length - 1, 1);
  assert.match(src, /\{reviewsToShow\.length > 3 && \(\s*<TouchableOpacity style=\{s\.allReviewsBtn\} onPress=\{\(\) => setShowReviews\(true\)\}>\s*<T style=\{s\.allReviewsBtnText\}>\{t\.allReviewsPrefix\} \(\{cleaner\.reviews\}\)<\/T>/);
});

test('the star on the card opens the profile on the reviews; a visitor just the profile', () => {
  const src = read('../app/home.tsx');
  assert.match(src, /onPress=\{\(\) => onReviews\?\.\(cleaner\)\}[\s\S]{0,500}a11yOpenReviews/);
  assert.match(src, /onReviews=\{visitor \? \(cl: any\) => \{ setProfileReviews\(false\); setProfile\(cl\); \} : openProfileReviews\}/);
  assert.match(src, /const openProfileReviews = \(c: any\) => \{ setProfileReviews\(true\); setProfile\(c\); \};/);
  assert.match(src, /\[visible, initialShowReviews, cleaner\?\.id, reviewsState\]/);
});

test('under the name on the card, from the reading start: town, level, free place, star — the website\'s row', () => {
  const src = read('../app/home.tsx');
  const Card = screenPart(cut(src, 'function CleanerCardInner(', '\n}\n', 'the card'), 'CleanerCardInner', {
    useLanguage: () => lang, useAppColors: () => ({}), createS: () => new Proxy({}, { get: (_o, k) => ({ name: k }) }), useState: (x) => [x, () => {}], useEffect() {}, useAvatar: () => '',
    NO_TYPES: [], HC: {}, FREE_TEAL: '', FREE_TEAL_BG: '', FREE_TEAL_TEXT: '', LEVEL_COLORS: { gold: { fg: '', bg: '' } },
    T: 'T', View: 'View', TouchableOpacity: 'TouchableOpacity', LinearGradient: 'LinearGradient', Image: 'Image', ServiceInfoBtn: 'ServiceInfoBtn',
    shownPrice: () => 80, trNow: (k) => k, trLang: () => 'he', cityOf: () => 'נתניה', cityNameOf: () => 'נתניה', cleanerLevel: () => 'gold', levelName: () => 'זהב',
    freeDayLabel: () => 'מחר', hhmm: () => '10:00', servicesAsked: () => [],
  });
  let lang;
  const row = (isRTL) => {
    lang = { t: { ...translations.he, freeTag: 'פנוי {when}' }, flipSide: false, highContrast: false, textScale: 1, isRTL };
    const all = [...elements(Card({ cleaner: { id: 'p1', name: 'דנה', rating: 4.9, reviews: 12, available: true, types: [], freeActive: [{ id: 'f', date: '2026-12-28', s: 10, e: 12 }] }, onReviews() {} }))];
    const kids = (e) => [e.props.children].flat(9).filter((k) => k && typeof k === 'object');
    const line = all.find((e) => e.type === 'View' && wordsOf(kids(e)[0]) === 'נתניה');
    return { ...line.props.style, says: kids(line).map((k) => wordsOf(k).replace(/\u200E/g, '')), star: kids(line).at(-1).props };
  };
  const he = row(true);
  assert.deepEqual(he.says, ['נתניה', 'זהב', 'פנוי מחר 10:00', '★ 4.9 (12)']);
  // "No price yet" is as long as a line: two under the price, and the name keeps its room.
  assert.match(src, /pricePillSub: \{[^}\n]*maxWidth: 84, textAlign: 'center' \}/);
  assert.deepEqual([he.flexDirection, he.justifyContent, he.flexWrap, he.gap], ['row-reverse', 'flex-start', 'wrap', 5]);
  // The star is last, so its free side is the end of the row: left in Hebrew, right under the mirrored root.
  assert.deepEqual([he.star.hitSlop, row(false).star.hitSlop], [{ top: 2, bottom: 12, left: 12, right: 4 }, { top: 2, bottom: 12, left: 4, right: 12 }]);
});
